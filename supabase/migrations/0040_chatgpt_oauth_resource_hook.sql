begin;

create table private.minishop_chatgpt_oauth_clients (
  client_id text primary key check (char_length(client_id) between 1 and 200),
  resource text not null check (resource ~ '^https://[a-z0-9.-]+/api/chatgpt$')
);
alter table private.minishop_chatgpt_oauth_clients enable row level security;
revoke all on table private.minishop_chatgpt_oauth_clients from public, anon, authenticated;

create function public.minishop_chatgpt_token_hook(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, private
as $$
declare
  v_resource text;
begin
  select resource into v_resource from private.minishop_chatgpt_oauth_clients where client_id = event->>'client_id';
  if v_resource is null then return event; end if;
  return jsonb_set(event,'{claims,resource}',to_jsonb(v_resource),true);
end;
$$;

revoke all on function public.minishop_chatgpt_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.minishop_chatgpt_token_hook(jsonb) to supabase_auth_admin;

commit;
