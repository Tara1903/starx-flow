alter table public.usage_records add column idempotency_key text;

create unique index usage_records_org_metric_event
on public.usage_records (organization_id, metric_type, idempotency_key)
where organization_id is not null and idempotency_key is not null;

create unique index usage_records_personal_metric_event
on public.usage_records (user_id, metric_type, idempotency_key)
where organization_id is null and idempotency_key is not null;

create function public.record_usage_event(
  p_user_id uuid, p_organization_id uuid, p_metric_type text, p_quantity integer, p_idempotency_key text
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := p_user_id;
begin
  if p_user_id is null or p_quantity is null or p_quantity < 0 or p_metric_type is null
    or length(p_metric_type) not between 1 and 80
    or (p_idempotency_key is not null and p_idempotency_key !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid usage event';
  end if;

  if p_organization_id is not null then
    -- Existing channel and job workers use the workspace id as their actor.
    if p_user_id = p_organization_id then
      select user_id into v_user_id from public.organization_members
      where organization_id = p_organization_id and role = 'owner'
      order by created_at, user_id limit 1;
    end if;
    if v_user_id is null or not exists (
      select 1 from public.organization_members where organization_id = p_organization_id and user_id = v_user_id
    ) then
      raise exception 'Usage actor is outside the workspace';
    end if;
  end if;

  insert into public.usage_records (user_id, organization_id, metric_type, quantity, idempotency_key)
  values (v_user_id, p_organization_id, p_metric_type, p_quantity, p_idempotency_key)
  on conflict do nothing;
  return found;
end;
$$;

revoke insert, update, delete on public.usage_records from public, anon, authenticated;
drop policy if exists "System can insert usage records" on public.usage_records;
grant select, insert, update, delete on public.usage_records to service_role;

revoke all on function public.record_usage_event(uuid, uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.record_usage_event(uuid, uuid, text, integer, text) to service_role;
