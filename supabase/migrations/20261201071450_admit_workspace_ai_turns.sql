create function public.admit_workspace_ai_turn(
  p_organization_id uuid, p_owner_id uuid, p_expected_plan text,
  p_requests_limit integer, p_conversations_limit integer
)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_plan text;
  v_now timestamptz;
  v_month timestamp;
  v_requests bigint;
  v_conversations bigint;
begin
  if p_organization_id is null or p_owner_id is null or
     p_requests_limit is null or p_requests_limit < -1 or
     p_conversations_limit is null or p_conversations_limit < -1 then
    raise exception 'Invalid AI admission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-turn-quota:' || p_organization_id::text, 0));
  select plan into v_plan from public.organizations where id = p_organization_id for share;
  if not found or v_plan is distinct from p_expected_plan or not exists (
    select 1 from public.organization_members where organization_id = p_organization_id
      and user_id = p_owner_id and role = 'owner'
  ) then return 'workspace_changed'; end if;
  v_now := clock_timestamp();
  v_month := date_trunc('month', v_now at time zone 'UTC');
  select coalesce(sum(quantity) filter (where metric_type = 'ai_requests'), 0),
         coalesce(sum(quantity) filter (where metric_type = 'ai_conversations'), 0)
  into v_requests, v_conversations from public.usage_records
  where organization_id = p_organization_id
    and metric_type in ('ai_requests', 'ai_conversations')
    and recorded_at >= v_month at time zone 'UTC'
    and recorded_at < (v_month + interval '1 month') at time zone 'UTC';
  if (p_requests_limit >= 0 and v_requests >= p_requests_limit) or
     (p_conversations_limit >= 0 and v_conversations >= p_conversations_limit) then
    return 'limit_reached';
  end if;
  insert into public.usage_records(user_id, organization_id, metric_type, quantity, recorded_at)
  values (p_owner_id, p_organization_id, 'ai_requests', 1, v_now),
         (p_owner_id, p_organization_id, 'ai_conversations', 1, v_now);
  return 'admitted';
end;
$$;
revoke all on function public.admit_workspace_ai_turn(uuid, uuid, text, integer, integer)
from public, anon, authenticated;
grant execute on function public.admit_workspace_ai_turn(uuid, uuid, text, integer, integer)
to service_role;
