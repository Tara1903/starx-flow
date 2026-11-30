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
