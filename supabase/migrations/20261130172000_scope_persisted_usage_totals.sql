create index if not exists idx_usage_records_org_period
on public.usage_records (organization_id, recorded_at)
where organization_id is not null;

create index if not exists idx_usage_records_personal_period
on public.usage_records (user_id, recorded_at)
where organization_id is null;

create function public.get_usage_period_totals(
  p_user_id uuid, p_organization_id uuid, p_start timestamptz, p_end timestamptz
)
returns table(metric_type text, total bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select usage.metric_type, sum(usage.quantity)
  from public.usage_records usage
  where usage.recorded_at >= p_start and usage.recorded_at < p_end
    and (
      (p_organization_id is not null and usage.organization_id = p_organization_id)
      or (p_organization_id is null and usage.organization_id is null and usage.user_id = p_user_id)
    )
  group by usage.metric_type;
$$;

revoke all on function public.get_usage_period_totals(uuid, uuid, timestamptz, timestamptz)
from public, anon, authenticated;
grant execute on function public.get_usage_period_totals(uuid, uuid, timestamptz, timestamptz) to service_role;
