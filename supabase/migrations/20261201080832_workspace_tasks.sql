-- Keep legacy personal tasks private while enabling team-visible workspace tasks.
alter table public.tasks
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade,
  add column if not exists assignee_id uuid references auth.users(id) on delete set null;

create index if not exists idx_tasks_workspace_created
  on public.tasks (organization_id, created_at desc)
  where organization_id is not null;
create index if not exists idx_tasks_workspace_assignee
  on public.tasks (organization_id, assignee_id)
  where organization_id is not null;

drop policy if exists "Users can manage own tasks" on public.tasks;
drop policy if exists "Workspace members can read tasks" on public.tasks;
create policy "Workspace members can read tasks" on public.tasks
  for select to authenticated
  using (
    (organization_id is null and user_id = (select auth.uid()))
    or organization_id in (select public.auth_user_org_ids())
  );

-- Writes go through authenticated server routes, where selected workspace,
-- assignee membership and field changes are checked before service-role writes.
revoke insert, update, delete on public.tasks from authenticated, anon;
grant select on public.tasks to authenticated;
grant select, insert, update, delete on public.tasks to service_role;
