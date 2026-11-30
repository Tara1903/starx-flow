create function public.admit_workspace_web_chat(
  p_organization_id uuid, p_owner_id uuid, p_expected_plan text, p_monthly_limit integer
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_plan text;
  v_now timestamptz;
  v_month timestamp;
  v_used bigint;
begin
  if p_organization_id is null or p_owner_id is null or p_monthly_limit is null or p_monthly_limit < 0 then
    raise exception 'Invalid quota admission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('web-chat-quota:' || p_organization_id::text, 0));
  select plan into v_plan from public.organizations where id = p_organization_id for share;
  if not found or not exists (
    select 1 from public.organization_members
    where organization_id = p_organization_id and user_id = p_owner_id and role = 'owner'
  ) or v_plan is distinct from p_expected_plan then
    return 'workspace_changed';
  end if;
  v_now := clock_timestamp();
  v_month := date_trunc('month', v_now at time zone 'UTC');
  select coalesce(sum(quantity), 0) into v_used from public.usage_records
  where organization_id = p_organization_id and metric_type = 'web_chat_messages'
    and recorded_at >= v_month at time zone 'UTC'
    and recorded_at < (v_month + interval '1 month') at time zone 'UTC';
  if v_used >= p_monthly_limit then return 'limit_reached'; end if;
  insert into public.usage_records(user_id, organization_id, metric_type, quantity, recorded_at)
  values (p_owner_id, p_organization_id, 'web_chat_messages', 1, v_now);
  return 'admitted';
end;
$$;

revoke all on function public.admit_workspace_web_chat(uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.admit_workspace_web_chat(uuid, uuid, text, integer) to service_role;
