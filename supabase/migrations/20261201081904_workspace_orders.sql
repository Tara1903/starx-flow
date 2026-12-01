-- Preserve private legacy orders while allowing workspace members to read
-- workspace-owned operational orders. All mutations use server authorization.
drop policy if exists "Users can view own orders" on public.orders;
drop policy if exists "Users can insert own orders" on public.orders;
drop policy if exists "Users can update own orders" on public.orders;
drop policy if exists "Users can delete own orders" on public.orders;
drop policy if exists "Workspace members can read orders" on public.orders;

create policy "Workspace members can read orders" on public.orders
  for select to authenticated
  using (
    (organization_id is null and user_id = (select auth.uid()))
    or organization_id in (select public.auth_user_org_ids())
  );

revoke insert, update, delete on public.orders from authenticated, anon;
grant select on public.orders to authenticated;
grant select, insert, update, delete on public.orders to service_role;

create index if not exists idx_orders_workspace_created
  on public.orders (organization_id, created_at desc)
  where organization_id is not null;
