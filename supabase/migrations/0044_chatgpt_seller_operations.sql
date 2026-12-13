-- Seller mutations run with the original tenant RLS and audit in the same transaction.
begin;

create function public.mcp_create_shop(
  p_name text, p_slug text, p_phone text, p_region text, p_township text,
  p_delivery_service text, p_delivery_fee bigint, p_request_id text
) returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := auth.uid();
  v_shop public.shops%rowtype;
  v_status text;
  v_changed boolean := false;
begin
  if v_actor is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended('minishop:onboard:' || v_actor::text, 0));
  select * into v_shop from public.shops where owner_id = v_actor;
  if not found then
    insert into public.shop_applications (owner_id, plan, payment_method, amount, status)
      values (v_actor, 'free_trial', 'kpay', 0, 'pending')
      on conflict (owner_id) do nothing;
    select status into v_status from public.shop_applications where owner_id = v_actor for update;
    if v_status is distinct from 'approved' then raise exception 'minishop_application_review_required'; end if;
    insert into public.shops (owner_id, name, slug, phone, origin_region, origin_township, delivery_service, default_delivery_fee)
      values (v_actor, p_name, p_slug, p_phone, p_region, p_township, p_delivery_service, p_delivery_fee)
      on conflict (owner_id) do nothing returning * into v_shop;
    v_changed := found;
    if v_changed then
      insert into public.mcp_audit_log (actor_user_id, shop_id, mcp_tool, action, request_id)
        values (v_actor, v_shop.id, 'create_shop', 'create_shop', p_request_id);
    else
      select * into strict v_shop from public.shops where owner_id = v_actor;
    end if;
  end if;
  return jsonb_build_object('changed', v_changed, 'shop', jsonb_build_object('id',v_shop.id,'name',v_shop.name,'slug',v_shop.slug));
end;
$$;

create function public.mcp_create_product_draft(
  p_id uuid, p_shop_id uuid, p_name text, p_price bigint, p_stock integer, p_category text,
  p_item_code text, p_description text, p_request_id text
) returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := auth.uid();
  v_product public.products%rowtype;
  v_changed boolean := false;
begin
  if v_actor is null or not exists (select 1 from public.shops where id = p_shop_id and owner_id = v_actor) then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('minishop:product:' || p_id::text, 0));
  select * into v_product from public.products where id = p_id and shop_id = p_shop_id;
  if found then
    if (v_product.name, v_product.price, v_product.stock, v_product.category, v_product.item_code, v_product.description)
        is distinct from (p_name,p_price,p_stock,p_category,p_item_code,p_description) then
      raise exception 'minishop_mcp_conflict';
    end if;
  else
    insert into public.products (id,shop_id,name,price,stock,category,item_code,description,status)
      values (p_id,p_shop_id,p_name,p_price,p_stock,p_category,p_item_code,p_description,'hidden') returning * into v_product;
    v_changed := true;
    insert into public.mcp_audit_log (actor_user_id,shop_id,mcp_tool,action,request_id)
      values (v_actor,p_shop_id,'create_product_draft','create_product_draft',p_request_id);
  end if;
  return jsonb_build_object('changed',v_changed,'id',v_product.id,'name',v_product.name,'status',v_product.status);
end;
$$;

create function public.mcp_set_product_visibility(p_shop_id uuid,p_id uuid,p_status text,p_request_id text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := auth.uid();
  v_product public.products%rowtype;
  v_changed boolean;
begin
  if v_actor is null or not exists (select 1 from public.shops where id = p_shop_id and owner_id = v_actor) then
    raise insufficient_privilege;
  end if;
  select * into v_product from public.products where id = p_id and shop_id = p_shop_id for update;
  if not found then raise exception 'minishop_mcp_not_found'; end if;
  v_changed := v_product.status is distinct from p_status;
  if v_changed then
    update public.products set status = p_status where id = p_id and shop_id = p_shop_id;
    insert into public.mcp_audit_log (actor_user_id,shop_id,mcp_tool,action,request_id)
      values (v_actor,p_shop_id,'set_product_visibility','set_product_visibility',p_request_id);
  end if;
  return jsonb_build_object('changed',v_changed,'id',p_id,'name',v_product.name,'status',p_status);
end;
$$;

create function public.mcp_update_order_status(
  p_shop_id uuid, p_order_no text, p_expected_updated_at timestamptz, p_status text,
  p_verified_payment boolean, p_request_id text
) returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := auth.uid();
  v_order public.orders%rowtype;
  v_changed boolean;
begin
  if v_actor is null or not exists (select 1 from public.shops where id = p_shop_id and owner_id = v_actor) then
    raise insufficient_privilege;
  end if;
  select * into v_order from public.orders where shop_id = p_shop_id and order_no = p_order_no for update;
  if not found then raise exception 'minishop_mcp_not_found'; end if;
  v_changed := v_order.status is distinct from p_status;
  if v_changed then
    if v_order.updated_at is distinct from p_expected_updated_at then raise exception 'minishop_mcp_conflict'; end if;
    if not coalesce(case v_order.status
      when 'cod_pending' then p_status in ('checked','cancelled')
      when 'pending_payment' then p_status in ('checked','partial_checked','cancelled')
      when 'partial_checked' then p_status in ('checked','cancelled')
      when 'checked' then p_status in ('shipped','completed','cancelled')
      when 'shipped' then p_status in ('completed','cancelled')
      else false end, false) then raise exception 'minishop_mcp_conflict'; end if;
    if v_order.payment_method <> 'cod' and v_order.status in ('pending_payment','partial_checked')
        and p_status in ('checked','partial_checked') and p_verified_payment is not true then
      raise exception 'minishop_mcp_conflict';
    end if;
    perform public.update_order_status_and_notify(p_order_no,p_shop_id,p_status);
    insert into public.mcp_audit_log (actor_user_id,shop_id,mcp_tool,action,request_id)
      values (v_actor,p_shop_id,'update_order_status','update_order_status',p_request_id);
  end if;
  return jsonb_build_object('changed',v_changed,'orderNo',p_order_no,'status',p_status);
end;
$$;

create function public.mcp_attach_product_photo(p_shop_id uuid,p_id uuid,p_url text,p_fingerprint text,p_request_id text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := auth.uid();
  v_product public.products%rowtype;
  v_prefix text := '/storage/v1/object/public/product-images/' || p_shop_id::text || '/' || p_id::text || '/chatgpt-';
begin
  if v_actor is null or not exists (select 1 from public.shops where id = p_shop_id and owner_id = v_actor) then
    raise insufficient_privilege;
  end if;
  if p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}\.(png|webp)$'
      or p_url is null or p_url !~ '^https://[a-z0-9.-]+/' or position(v_prefix in p_url) = 0
      or right(p_url, length(p_fingerprint) + 1) <> '-' || p_fingerprint then
    raise exception 'minishop_mcp_invalid_photo';
  end if;
  select * into v_product from public.products where id = p_id and shop_id = p_shop_id for update;
  if not found then raise exception 'minishop_mcp_not_found'; end if;
  if exists (select 1 from unnest(v_product.images) as img where right(img,length(p_fingerprint)+1) = '-' || p_fingerprint) then
    return jsonb_build_object('changed',false);
  end if;
  if cardinality(v_product.images) >= 12 then raise exception 'minishop_mcp_photo_limit'; end if;
  update public.products set images = array_append(images,p_url) where id = p_id and shop_id = p_shop_id;
  insert into public.mcp_audit_log (actor_user_id,shop_id,mcp_tool,action,request_id)
    values (v_actor,p_shop_id,'attach_product_photo','attach_product_photo',p_request_id);
  return jsonb_build_object('changed',true);
end;
$$;

revoke all on function public.mcp_create_shop(text,text,text,text,text,text,bigint,text),
  public.mcp_create_product_draft(uuid,uuid,text,bigint,integer,text,text,text,text),
  public.mcp_set_product_visibility(uuid,uuid,text,text),
  public.mcp_update_order_status(uuid,text,timestamptz,text,boolean,text),
  public.mcp_attach_product_photo(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.mcp_create_shop(text,text,text,text,text,text,bigint,text),
  public.mcp_create_product_draft(uuid,uuid,text,bigint,integer,text,text,text,text),
  public.mcp_set_product_visibility(uuid,uuid,text,text),
  public.mcp_update_order_status(uuid,text,timestamptz,text,boolean,text),
  public.mcp_attach_product_photo(uuid,uuid,text,text,text) to authenticated;

commit;
