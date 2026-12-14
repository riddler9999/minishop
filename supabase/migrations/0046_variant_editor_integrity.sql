-- Preserve variant stock authority and guard integrated seller edits against stale revisions.
-- Existing RPC signature and grants remain unchanged; do not modify historical migrations.
begin;

create or replace function public.save_product_with_variants(
  p_product_id uuid,
  p_product jsonb,
  p_variants jsonb default null
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_shop_id uuid;
  v_product public.products%rowtype;
  v_variants jsonb;
  v_images text[];
  v_has_variants boolean := false;
  v_replacing boolean := p_variants is not null;
begin
  if jsonb_typeof(p_product) is distinct from 'object' then
    raise exception 'invalid_product';
  end if;
  if v_replacing then
    if jsonb_typeof(p_variants) is distinct from 'array' then raise exception 'invalid_variants'; end if;
    if jsonb_array_length(p_variants) > 100 then raise exception 'invalid_variants'; end if;
  end if;
  if p_product ? 'images' then
    if jsonb_typeof(p_product->'images') is distinct from 'array'
       or jsonb_array_length(p_product->'images') > 20 then
      raise exception 'invalid_product_images';
    end if;
    select coalesce(array_agg(value), '{}'::text[]) into v_images
    from jsonb_array_elements_text(p_product->'images');
  end if;

  if p_product_id is null then
    select s.id into v_shop_id from public.shops s
    where s.owner_id = auth.uid();
    if v_shop_id is null then raise exception 'shop_not_found'; end if;
    if coalesce(btrim(p_product->>'name'), '') = '' or not (p_product ? 'price') then
      raise exception 'invalid_product';
    end if;
    insert into public.products (
      shop_id, name, item_code, category, color, size, price, promo_price,
      is_promotion, stock, status, images, description, arrival_date
    ) values (
      v_shop_id, btrim(p_product->>'name'), nullif(btrim(p_product->>'item_code'), ''),
      nullif(btrim(p_product->>'category'), ''), nullif(btrim(p_product->>'color'), ''),
      nullif(btrim(p_product->>'size'), ''), (p_product->>'price')::bigint,
      nullif(p_product->>'promo_price', '')::bigint,
      coalesce((p_product->>'is_promotion')::boolean, false),
      case when v_replacing and jsonb_array_length(p_variants) > 0 then 0 else coalesce((p_product->>'stock')::integer, 0) end,
      coalesce(nullif(p_product->>'status', ''), 'active'),
      coalesce(v_images, '{}'::text[]), coalesce(p_product->>'description', ''),
      nullif(p_product->>'arrival_date', '')::timestamptz
    ) returning * into v_product;
  else
    select p.* into v_product
    from public.products p join public.shops s on s.id = p.shop_id
    where p.id = p_product_id and s.owner_id = auth.uid()
    for update of p;
    if not found then raise exception 'product_not_found'; end if;
    -- Compare against the locked row, never a pre-lock snapshot. Older RPC callers
    -- retain their existing signature; the integrated editor supplies its revision.
    if p_product ? 'expected_updated_at' and v_product.updated_at is distinct from (p_product->>'expected_updated_at')::timestamptz then
      raise exception 'product_revision_conflict';
    end if;
    select exists(select 1 from public.product_variants where product_id = v_product.id) into v_has_variants;
    if v_has_variants and not v_replacing and p_product ? 'stock' then raise exception 'variant_stock_managed'; end if;
    update public.products p set
      name = case when p_product ? 'name' then btrim(p_product->>'name') else p.name end,
      item_code = case when p_product ? 'item_code' then nullif(btrim(p_product->>'item_code'), '') else p.item_code end,
      category = case when p_product ? 'category' then nullif(btrim(p_product->>'category'), '') else p.category end,
      color = case when p_product ? 'color' then nullif(btrim(p_product->>'color'), '') else p.color end,
      size = case when p_product ? 'size' then nullif(btrim(p_product->>'size'), '') else p.size end,
      price = case when p_product ? 'price' then (p_product->>'price')::bigint else p.price end,
      promo_price = case when p_product ? 'promo_price' then nullif(p_product->>'promo_price', '')::bigint else p.promo_price end,
      is_promotion = case when p_product ? 'is_promotion' then (p_product->>'is_promotion')::boolean else p.is_promotion end,
      stock = case when not v_replacing and p_product ? 'stock' then (p_product->>'stock')::integer else p.stock end,
      status = case when p_product ? 'status' then p_product->>'status' else p.status end,
      images = case when p_product ? 'images' then v_images else p.images end,
      description = case when p_product ? 'description' then p_product->>'description' else p.description end,
      arrival_date = case when p_product ? 'arrival_date' then nullif(p_product->>'arrival_date', '')::timestamptz else p.arrival_date end
    where p.id = p_product_id
    returning * into v_product;
  end if;

  if p_variants is not null then
    select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at, v.id), '[]'::jsonb)
    into v_variants from public.replace_product_variants(v_product.id, p_variants) v;
    -- Variant triggers set aggregate stock; an explicit conversion to a simple
    -- product must apply its chosen stock AFTER deleting the final variant.
    if jsonb_array_length(p_variants) = 0 and p_product ? 'stock' then
      update public.products set stock = (p_product->>'stock')::integer
      where id = v_product.id and stock is distinct from (p_product->>'stock')::integer;
    end if;
    select * into v_product from public.products where id = v_product.id;
  else
    select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at, v.id), '[]'::jsonb)
    into v_variants from public.product_variants v where v.product_id = v_product.id;
  end if;
  return to_jsonb(v_product) || jsonb_build_object('variants', v_variants);
end;
$$;

commit;
