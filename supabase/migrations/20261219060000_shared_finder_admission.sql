-- Lead Finder retains its separate search allowance. Inherited workspaces
-- compete for the billing account's one monthly allowance.
create or replace function public.admit_lead_finder_search(
  p_organization_id uuid,p_owner_id uuid,p_expected_plan text,p_monthly_limit integer,p_idempotency_key text default null
) returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  v_billing uuid;
  v_plan text;
  v_used bigint;
  v_month_start timestamptz;
  v_now timestamptz;
begin
  if p_organization_id is null or p_owner_id is null or p_monthly_limit is null or p_monthly_limit < -1 then return 'invalid'; end if;
  perform 1 from public.organization_members where organization_id=p_organization_id and user_id=p_owner_id for share;
  if not found then return 'forbidden'; end if;
  perform 1 from public.organizations where id=p_organization_id for share;
  if not found then return 'plan_changed'; end if;
  v_billing:=public.resolve_ai_billing_account(p_organization_id);
  if v_billing is null then return 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lead-finder-quota:'||v_billing::text,0));
  select plan into v_plan from public.organizations where id=v_billing for share;
  if not found or v_plan is distinct from p_expected_plan then return 'plan_changed'; end if;
  if public.resolve_ai_billing_account(p_organization_id) is distinct from v_billing or
    not public.ai_billing_execution_allowed(p_organization_id,v_billing) then return 'forbidden'; end if;
  if p_idempotency_key is not null and exists(select 1 from public.usage_records where organization_id=p_organization_id
    and metric_type='lead_finder_searches' and idempotency_key=p_idempotency_key) then return 'duplicate'; end if;
  v_now:=clock_timestamp();
  v_month_start:=date_trunc('month',v_now at time zone 'UTC') at time zone 'UTC';
  if p_monthly_limit>=0 then
    select coalesce(sum(quantity),0) into v_used from public.usage_records u where metric_type='lead_finder_searches'
      and recorded_at>=v_month_start and recorded_at<v_month_start+interval '1 month'
      and (billing_organization_id=v_billing or (billing_organization_id is null and organization_id in (
        select id from public.organizations where id=v_billing or
          (lower(btrim(settings->>'billingOrganizationId'))=v_billing::text and public.resolve_ai_billing_account(id)=v_billing))));
    if v_used>=p_monthly_limit then return 'limit_reached'; end if;
  end if;
  insert into public.usage_records(user_id,organization_id,billing_organization_id,metric_type,quantity,recorded_at,idempotency_key)
    values(p_owner_id,p_organization_id,v_billing,'lead_finder_searches',1,v_now,p_idempotency_key);
  return 'admitted';
end;
$$;
revoke all on function public.admit_lead_finder_search(uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.admit_lead_finder_search(uuid,uuid,text,integer,text) to service_role;

-- The existing commercial reservation lifecycle also records the outcome of a
-- separately metered search. It has no effect on the AI credit wallet.
alter table public.ai_credit_reservations add column if not exists meter_resource text not null default 'ai_credits'
  check(meter_resource in ('ai_credits','lead_finder_searches'));

create function public.admit_lead_finder_search(p_organization_id uuid,p_owner_id uuid,p_expected_plan text,p_monthly_limit integer,p_idempotency_key text,p_operation_id uuid)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_status text; v_key text; v_billing uuid;
begin
  if p_operation_id is null then return 'invalid'; end if;
  v_key:=coalesce(p_idempotency_key,encode(sha256(p_operation_id::text::bytea),'hex'));
  perform pg_advisory_xact_lock(hashtextextended('ai-operation:'||p_operation_id::text,0));
  if exists(select 1 from public.ai_credit_reservations where id=p_operation_id) then return 'duplicate'; end if;
  v_status:=public.admit_lead_finder_search(p_organization_id,p_owner_id,p_expected_plan,p_monthly_limit,v_key);
  if v_status<>'admitted' then return v_status; end if;
  select billing_organization_id into strict v_billing from public.usage_records where organization_id=p_organization_id
    and user_id=p_owner_id and metric_type='lead_finder_searches' and idempotency_key=v_key;
  insert into public.ai_credit_reservations(id,organization_id,origin_workspace_id,actor_user_id,idempotency_key,model_id,reserved_credits,meter_resource,metadata)
    values(p_operation_id,v_billing,p_organization_id,p_owner_id,encode(sha256(p_operation_id::text::bytea),'hex'),'pending',1,'lead_finder_searches',
      jsonb_build_object('metering','admitted_search','usage_key',v_key));
  -- Searches have historically consumed one unit at admission. Fence execution
  -- atomically with that debit, so a lost acknowledgement cannot replay it.
  if public.begin_billed_ai_execution(p_operation_id,p_organization_id,p_owner_id)<>'started' then raise exception 'Search admission changed'; end if;
  return 'admitted';
end;
$$;
revoke all on function public.admit_lead_finder_search(uuid,uuid,text,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.admit_lead_finder_search(uuid,uuid,text,integer,text,uuid) to service_role;

create or replace function public.get_billed_ai_reservation_totals(p_billing_id uuid,p_start timestamptz,p_end timestamptz)
returns table(reserved_total bigint,reserved_included bigint,legacy_unmetered bigint)
language sql stable security invoker set search_path=public,pg_temp as $$
  select coalesce(sum(reserved_credits),0),
    coalesce(sum(reserved_credits) filter (where metadata->>'admission_source'='included'),0),
    coalesce(sum(reserved_credits) filter (where origin_workspace_id is null),0)
  from public.ai_credit_reservations where organization_id=p_billing_id and status='reserved' and meter_resource='ai_credits'
    and created_at>=p_start and created_at<p_end;
$$;
