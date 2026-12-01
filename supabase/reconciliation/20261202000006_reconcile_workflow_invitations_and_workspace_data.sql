-- Private draft. Apply only through the reviewed reconciliation procedure.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
set local search_path = public, extensions, pg_catalog, pg_temp;

do $preflight$
begin
  if to_regclass('public.booking_payment_links') is null then raise exception 'Missing prerequisite public.booking_payment_links'; end if;
  if to_regclass('public.workflows') is null then raise exception 'Missing prerequisite public.workflows'; end if;
  if to_regclass('public.team_invitations') is null then raise exception 'Missing prerequisite public.team_invitations'; end if;
  if to_regclass('public.organization_members') is null then raise exception 'Missing prerequisite public.organization_members'; end if;
  if to_regclass('public.profiles') is null then raise exception 'Missing prerequisite public.profiles'; end if;
  if to_regclass('public.tasks') is null then raise exception 'Missing prerequisite public.tasks'; end if;
  if to_regclass('public.orders') is null then raise exception 'Missing prerequisite public.orders'; end if;
  if to_regclass('auth.users') is null then raise exception 'Missing prerequisite auth.users'; end if;
  if to_regprocedure('public.auth_user_org_ids()') is null then raise exception 'Missing prerequisite auth_user_org_ids()'; end if;
  if to_regprocedure('public.bump_workflow_edit_version()') is not null then raise exception 'Unexpected existing function bump_workflow_edit_version()'; end if;
  if to_regprocedure('public.accept_team_invitation(text,uuid,text)') is not null then raise exception 'Unexpected existing function accept_team_invitation(text,uuid,text)'; end if;
end;
$preflight$;

alter table public.workflows add column edit_version bigint not null default 0;

create function public.bump_workflow_edit_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.edit_version := old.edit_version + 1;
  return new;
end;
$$;

create trigger workflow_edit_version
before update of name, description, trigger, action, is_active, channel, ai_tone, custom_prompt, config
on public.workflows for each row execute function public.bump_workflow_edit_version();

-- Only trusted server code may create or update booking payment records.
DROP POLICY IF EXISTS booking_payment_links_org_policy ON public.booking_payment_links;

CREATE POLICY booking_payment_links_read ON public.booking_payment_links
FOR SELECT TO authenticated
USING (organization_id IN (SELECT public.auth_user_org_ids()));

CREATE POLICY booking_payment_links_service ON public.booking_payment_links
FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.booking_payment_links FROM PUBLIC, anon, authenticated;

ALTER TABLE public.team_invitations
  ADD COLUMN IF NOT EXISTS accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Invite tokens are only accessed through authenticated team handlers.
DROP POLICY IF EXISTS team_invitations_member_read ON public.team_invitations;
DROP POLICY IF EXISTS team_invitations_admin_write ON public.team_invitations;
REVOKE ALL ON public.team_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.team_invitations TO service_role;
CREATE POLICY team_invitations_service_access ON public.team_invitations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION public.accept_team_invitation(p_token text, p_user_id uuid, p_verified_email text)
RETURNS TABLE (result_code text, workspace_id uuid, workspace_role text)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  invitation public.team_invitations%ROWTYPE;
  effective_role text;
BEGIN
  SELECT i.* INTO invitation
    FROM public.team_invitations AS i WHERE i.token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'NOT_FOUND', NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF p_verified_email IS NULL OR lower(p_verified_email) <> lower(invitation.email) THEN
    RETURN QUERY SELECT 'EMAIL_MISMATCH', NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF invitation.status = 'accepted' AND invitation.accepted_by = p_user_id THEN
    SELECT m.role INTO effective_role FROM public.organization_members AS m
      WHERE m.organization_id = invitation.organization_id AND m.user_id = p_user_id;
    IF FOUND THEN
      RETURN QUERY SELECT 'ACCEPTED', invitation.organization_id, effective_role;
      RETURN;
    END IF;
  END IF;
  IF invitation.status <> 'pending' THEN
    RETURN QUERY SELECT 'ALREADY_USED', NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF invitation.expires_at <= clock_timestamp() THEN
    RETURN QUERY SELECT 'EXPIRED', NULL::uuid, NULL::text;
    RETURN;
  END IF;

  INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES (invitation.organization_id, p_user_id, invitation.role)
    ON CONFLICT (organization_id, user_id) DO NOTHING;
  SELECT m.role INTO STRICT effective_role FROM public.organization_members AS m
    WHERE m.organization_id = invitation.organization_id AND m.user_id = p_user_id;
  UPDATE public.team_invitations SET
    status = 'accepted', accepted_at = clock_timestamp(), accepted_by = p_user_id, updated_at = clock_timestamp()
    WHERE id = invitation.id;
  RETURN QUERY SELECT 'ACCEPTED', invitation.organization_id, effective_role;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_team_invitation(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_team_invitation(text, uuid, text) TO service_role;

create function public.reserve_team_invitation_seat(
  p_organization_id uuid, p_actor_id uuid, p_expected_plan text, p_seat_limit integer,
  p_email text, p_full_name text, p_role text, p_token text
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_plan text;
  v_email text := lower(trim(p_email));
  v_used bigint;
  v_invitation public.team_invitations;
begin
  if p_seat_limit is null or p_seat_limit < -1 or
    p_role is null or p_role not in ('admin', 'member') or v_email is null or length(v_email) not between 3 and 180
    or p_token is null or p_token !~ '^[a-f0-9]{48}$' then
    return jsonb_build_object('code', 'INVALID_REQUEST');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('team-seats:' || p_organization_id::text, 0));
  select plan into v_plan from public.organizations where id = p_organization_id for share;
  if not found or not exists (
    select 1 from public.organization_members
    where organization_id = p_organization_id and user_id = p_actor_id and role in ('owner', 'admin')
  ) then
    return jsonb_build_object('code', 'FORBIDDEN');
  end if;
  if v_plan is distinct from p_expected_plan then
    return jsonb_build_object('code', 'PLAN_CHANGED');
  end if;

  if exists (
    select 1 from public.team_invitations
    where organization_id = p_organization_id and lower(email) = v_email
      and status = 'pending' and expires_at > clock_timestamp()
  ) or exists (
    select 1 from public.organization_members member
    join public.profiles profile on profile.id = member.user_id
    where member.organization_id = p_organization_id and lower(profile.email) = v_email
  ) then
    return jsonb_build_object('code', 'ALREADY_MEMBER');
  end if;

  -- Acceptance moves an invitation to membership in one transaction. Count both in one statement snapshot.
  select (
    select count(*) from public.organization_members where organization_id = p_organization_id
  ) + (
    select count(*) from public.team_invitations
    where organization_id = p_organization_id and status = 'pending' and expires_at > clock_timestamp()
  ) into v_used;
  if p_seat_limit >= 0 and v_used >= p_seat_limit then
    return jsonb_build_object('code', 'PLAN_LIMIT_REACHED');
  end if;

  insert into public.team_invitations(organization_id, invited_by, email, full_name, role, token)
  values (p_organization_id, p_actor_id, v_email, p_full_name, p_role, p_token)
  returning * into v_invitation;
  return jsonb_build_object('code', 'CREATED', 'id', v_invitation.id, 'created_at', v_invitation.created_at);
end;
$$;

revoke all on function public.reserve_team_invitation_seat(uuid, uuid, text, integer, text, text, text, text)
from public, anon, authenticated;
grant execute on function public.reserve_team_invitation_seat(uuid, uuid, text, integer, text, text, text, text)
to service_role;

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
revoke all on public.tasks from public, authenticated, anon;
grant select on public.tasks to authenticated;
grant select, insert, update, delete on public.tasks to service_role;

-- Preserve private legacy orders while allowing workspace members to read
-- workspace-owned operational orders. All mutations use server authorization.
drop policy if exists "Users can manage own orders" on public.orders;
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

revoke all on public.orders from public, authenticated, anon;
grant select on public.orders to authenticated;
grant select, insert, update, delete on public.orders to service_role;

create index if not exists idx_orders_workspace_created
  on public.orders (organization_id, created_at desc)
  where organization_id is not null;

commit;
