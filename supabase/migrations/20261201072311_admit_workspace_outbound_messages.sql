create function public.admit_workspace_outbound_message(
  p_organization_id uuid, p_owner_id uuid, p_expected_plan text,
  p_metric_type text, p_monthly_limit integer, p_idempotency_key text
)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_plan text;
  v_month timestamp;
  v_now timestamptz;
  v_used bigint;
begin
  if p_organization_id is null or p_owner_id is null or
     p_metric_type <> 'email_messages' or p_monthly_limit is null or p_monthly_limit < -1 or
     p_idempotency_key is null or p_idempotency_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid outbound admission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('outbound-quota:' || p_organization_id::text || ':' || p_metric_type, 0));
  select plan into v_plan from public.organizations where id = p_organization_id for share;
  if not found or v_plan is distinct from p_expected_plan or not exists (
    select 1 from public.organization_members where organization_id = p_organization_id
      and user_id = p_owner_id and role = 'owner'
  ) then return 'workspace_changed'; end if;
  if exists (select 1 from public.usage_records where organization_id = p_organization_id
    and metric_type = p_metric_type and idempotency_key = p_idempotency_key) then return 'duplicate'; end if;
  v_now := clock_timestamp();
  v_month := date_trunc('month', v_now at time zone 'UTC');
  select coalesce(sum(quantity), 0) into v_used from public.usage_records
  where organization_id = p_organization_id and metric_type = p_metric_type
    and recorded_at >= v_month at time zone 'UTC'
    and recorded_at < (v_month + interval '1 month') at time zone 'UTC';
  if p_monthly_limit >= 0 and v_used >= p_monthly_limit then return 'limit_reached'; end if;
  insert into public.usage_records(user_id, organization_id, metric_type, quantity, recorded_at, idempotency_key)
  values (p_owner_id, p_organization_id, p_metric_type, 1, v_now, p_idempotency_key);
  return 'admitted';
end;
$$;
revoke all on function public.admit_workspace_outbound_message(uuid, uuid, text, text, integer, text)
from public, anon, authenticated;
grant execute on function public.admit_workspace_outbound_message(uuid, uuid, text, text, integer, text)
to service_role;
