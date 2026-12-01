-- Private draft. Apply only through the reviewed reconciliation procedure.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
set local search_path = public, extensions, pg_catalog, pg_temp;

do $preflight$
begin
  if to_regclass('public.usage_records') is null then raise exception 'Missing prerequisite public.usage_records'; end if;
  if to_regclass('public.organizations') is null then raise exception 'Missing prerequisite public.organizations'; end if;
  if to_regclass('public.organization_members') is null then raise exception 'Missing prerequisite public.organization_members'; end if;
  if to_regclass('public.leads') is null then raise exception 'Missing prerequisite public.leads'; end if;
  if to_regclass('public.crm_deals') is null then raise exception 'Missing prerequisite public.crm_deals'; end if;
  if to_regclass('public.crm_stages') is null then raise exception 'Missing prerequisite public.crm_stages'; end if;
  if to_regclass('public.crm_activities') is null then raise exception 'Missing prerequisite public.crm_activities'; end if;
  if to_regclass('public.crm_sequence_enrollments') is null then raise exception 'Missing prerequisite public.crm_sequence_enrollments'; end if;
  if to_regprocedure('public.record_usage_event(uuid,uuid,text,integer,text)') is null then raise exception 'Missing prerequisite record_usage_event(uuid,uuid,text,integer,text)'; end if;
  if to_regprocedure('public.get_usage_period_totals(uuid,uuid,timestamptz,timestamptz)') is not null then raise exception 'Unexpected existing function get_usage_period_totals(uuid,uuid,timestamptz,timestamptz)'; end if;
  if to_regprocedure('public.admit_workspace_outbound_message(uuid,uuid,text,text,integer,text)') is not null then raise exception 'Unexpected existing function admit_workspace_outbound_message(uuid,uuid,text,text,integer,text)'; end if;
end;
$preflight$;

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

-- One service-only transaction for a lead, its optional deal, and audit event.
create or replace function public.create_crm_lead_atomic(
  p_lead jsonb, p_deal jsonb, p_expected_plan text, p_contact_limit integer
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_org uuid := (p_lead->>'organization_id')::uuid;
  v_actor uuid := (p_lead->>'user_id')::uuid;
  v_owner uuid := (p_lead->>'owner_id')::uuid;
  v_pipeline uuid := (p_lead->>'pipeline_id')::uuid;
  v_stage uuid := (p_lead->>'stage_id')::uuid;
  v_lead public.leads%rowtype;
  v_deal public.crm_deals%rowtype;
  v_duplicate boolean := false;
  v_plan text;
  v_count bigint;
begin
  if v_org is null or v_actor is null or v_pipeline is null or v_stage is null then
    raise exception 'CRM_ORGANIZATION_PIPELINE_REQUIRED';
  end if;
  if not exists (select 1 from public.crm_stages s where s.id = v_stage
    and s.pipeline_id = v_pipeline and s.organization_id = v_org) then
    raise exception 'CRM_STAGE_WORKSPACE_MISMATCH';
  end if;
  if v_owner is not null and v_owner <> v_actor and not exists (
    select 1 from public.organization_members m where m.organization_id = v_org and m.user_id = v_owner
  ) then
    raise exception 'CRM_OWNER_WORKSPACE_MISMATCH';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('crm-contact-capacity:' || v_org::text, 0));
  select plan into v_plan from public.organizations where id = v_org for share;
  if not found or v_plan is distinct from p_expected_plan then
    return jsonb_build_object('code', 'PLAN_CHANGED');
  end if;
  if p_contact_limit is null or p_contact_limit < 0 then
    raise exception 'CRM_CONTACT_LIMIT_INVALID';
  end if;
  if p_lead->>'idempotency_key' is not null then
    select * into v_lead from public.leads where organization_id = v_org
      and idempotency_key = p_lead->>'idempotency_key';
    if found then v_duplicate := true; end if;
  end if;
  if not v_duplicate then
    select count(*) into v_count from public.leads where organization_id = v_org;
    if v_count >= p_contact_limit then
      return jsonb_build_object('code', 'PLAN_LIMIT_REACHED');
    end if;
  end if;

  if not v_duplicate then
  insert into public.leads (
    user_id, organization_id, owner_id, name, phone, email, status, source, score,
    tags, notes, company_name, job_title, website, city, country, industry,
    deal_value, currency, pipeline_id, stage_id, idempotency_key, last_contact_at,
    ai_summary, enrichment_data, enriched_at
  ) values (
    v_actor, v_org, v_owner, p_lead->>'name', p_lead->>'phone', p_lead->>'email',
    p_lead->>'status', p_lead->>'source', (p_lead->>'score')::integer,
    coalesce(array(select jsonb_array_elements_text(p_lead->'tags')), array[]::text[]),
    p_lead->>'notes', p_lead->>'company_name', p_lead->>'job_title', p_lead->>'website',
    p_lead->>'city', p_lead->>'country', p_lead->>'industry',
    coalesce((p_lead->>'deal_value')::numeric, 0), coalesce(p_lead->>'currency', 'EUR'),
    v_pipeline, v_stage, p_lead->>'idempotency_key', clock_timestamp(),
    p_lead->>'ai_summary', coalesce(p_lead->'enrichment_data', '{}'::jsonb),
    (p_lead->>'enriched_at')::timestamptz
  ) on conflict (organization_id, idempotency_key) where idempotency_key is not null
    do nothing returning * into v_lead;

  end if;
  if v_lead.id is null then raise exception 'CRM_LEAD_INSERT_FAILED'; end if;

  if p_deal is not null and not v_duplicate then
    insert into public.crm_deals (
      organization_id, user_id, pipeline_id, stage_id, lead_id, owner_id,
      title, value, currency, probability, status
    ) values (
      v_org, v_actor, v_pipeline, v_stage, v_lead.id, v_owner,
      p_deal->>'title', coalesce((p_deal->>'value')::numeric, 0),
      coalesce(p_deal->>'currency', 'EUR'), (p_deal->>'probability')::integer,
      p_deal->>'status'
    ) returning * into v_deal;
  elsif p_deal is not null then
    select * into v_deal from public.crm_deals where organization_id = v_org
      and lead_id = v_lead.id order by created_at limit 1;
  end if;

  if not v_duplicate then
    insert into public.crm_activities (
      organization_id, lead_id, deal_id, actor_id, activity_type, title, body
    ) values (
      v_org, v_lead.id, v_deal.id, v_actor,
      coalesce(p_lead->>'activity_type', 'note'),
      coalesce(p_lead->>'activity_title', 'Created CRM contact (' || replace(v_lead.source, '_', ' ') || ')'),
      coalesce(p_lead->>'activity_body', v_lead.notes)
    );
  end if;
  return jsonb_build_object('code', 'CREATED', 'lead', to_jsonb(v_lead), 'deal', to_jsonb(v_deal), 'deduplicated', v_duplicate);
end;
$$;

revoke all on function public.create_crm_lead_atomic(jsonb, jsonb, text, integer) from public, anon, authenticated;
grant execute on function public.create_crm_lead_atomic(jsonb, jsonb, text, integer) to service_role;

create or replace function public.import_crm_leads_atomic(
  p_organization_id uuid, p_actor_id uuid, p_expected_plan text,
  p_contact_limit integer, p_rows jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_plan text;
  v_count bigint;
  v_row jsonb;
  v_lead public.leads%rowtype;
  v_leads jsonb := '[]'::jsonb;
begin
  if p_organization_id is null or p_actor_id is null or p_contact_limit is null
    or p_contact_limit < 0 or jsonb_typeof(p_rows) <> 'array'
    or jsonb_array_length(p_rows) < 1 or jsonb_array_length(p_rows) > 250 then
    raise exception 'CRM_IMPORT_INVALID';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('crm-contact-capacity:' || p_organization_id::text, 0));
  select plan into v_plan from public.organizations where id = p_organization_id for share;
  if not found or v_plan is distinct from p_expected_plan then
    return jsonb_build_object('code', 'PLAN_CHANGED');
  end if;
  select count(*) into v_count from public.leads where organization_id = p_organization_id;
  if v_count + jsonb_array_length(p_rows) > p_contact_limit then
    return jsonb_build_object('code', 'PLAN_LIMIT_REACHED');
  end if;
  for v_row in select value from jsonb_array_elements(p_rows) loop
    if (v_row->>'organization_id')::uuid is distinct from p_organization_id
      or (v_row->>'user_id')::uuid is distinct from p_actor_id
      or not exists (select 1 from public.crm_stages s
        where s.id = (v_row->>'stage_id')::uuid
          and s.pipeline_id = (v_row->>'pipeline_id')::uuid
          and s.organization_id = p_organization_id)
      or ((v_row->>'owner_id')::uuid is distinct from p_actor_id and not exists (
        select 1 from public.organization_members m
        where m.organization_id = p_organization_id and m.user_id = (v_row->>'owner_id')::uuid
      )) then
      raise exception 'CRM_IMPORT_WORKSPACE_MISMATCH';
    end if;
    insert into public.leads (
      user_id, organization_id, owner_id, name, phone, email, status, source, score,
      tags, notes, company_name, job_title, website, city, country, industry,
      deal_value, currency, pipeline_id, stage_id, last_contact_at
    ) values (
      p_actor_id, p_organization_id, (v_row->>'owner_id')::uuid,
      v_row->>'name', v_row->>'phone', v_row->>'email', v_row->>'status',
      v_row->>'source', (v_row->>'score')::integer,
      coalesce(array(select jsonb_array_elements_text(v_row->'tags')), array[]::text[]),
      v_row->>'notes', v_row->>'company_name', v_row->>'job_title',
      v_row->>'website', v_row->>'city', v_row->>'country', v_row->>'industry',
      coalesce((v_row->>'deal_value')::numeric, 0),
      coalesce(v_row->>'currency', 'EUR'), (v_row->>'pipeline_id')::uuid,
      (v_row->>'stage_id')::uuid, clock_timestamp()
    ) returning * into v_lead;
    insert into public.crm_activities (
      organization_id, lead_id, actor_id, activity_type, title
    ) values (p_organization_id, v_lead.id, p_actor_id, 'note', 'Imported CRM contact');
    v_leads := v_leads || to_jsonb(v_lead);
  end loop;
  return jsonb_build_object('code', 'CREATED', 'leads', v_leads);
end;
$$;

revoke all on function public.import_crm_leads_atomic(uuid, uuid, text, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.import_crm_leads_atomic(uuid, uuid, text, integer, jsonb)
  to service_role;

-- Enforce the same contact cap for all lead producers, including inbound channels
-- and finder imports that do not use the CRM API.
create or replace function public.enforce_crm_contact_capacity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org uuid;
  v_plan text;
  v_limit integer;
  v_count bigint;
begin
  if exists (select 1 from new_contacts where organization_id is null) then
    raise exception 'CRM_WORKSPACE_REQUIRED';
  end if;
  for v_org in select distinct organization_id from new_contacts order by organization_id loop
    perform pg_advisory_xact_lock(hashtextextended('crm-contact-capacity:' || v_org::text, 0));
    select plan into v_plan from public.organizations where id = v_org;
    v_limit := case lower(coalesce(v_plan, 'free'))
      when 'starter' then 1000
      when 'growth' then 5000
      when 'pro' then 25000
      when 'professional' then 25000
      when 'enterprise' then 25000
      else 100
    end;
    select count(*) into v_count from public.leads where organization_id = v_org;
    if v_count > v_limit then raise exception 'CRM_CONTACT_LIMIT_REACHED'; end if;
  end loop;
  return null;
end;
$$;

revoke all on function public.enforce_crm_contact_capacity() from public, anon, authenticated;
drop trigger if exists enforce_crm_contact_capacity on public.leads;
create trigger enforce_crm_contact_capacity
after insert on public.leads
referencing new table as new_contacts
for each statement execute function public.enforce_crm_contact_capacity();

-- Apply deal changes, lead projection, sequence stop and audit event together.
create or replace function public.update_crm_deal_atomic(
  p_organization_id uuid, p_actor_id uuid, p_deal_id uuid, p_patch jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old public.crm_deals%rowtype;
  v_new public.crm_deals%rowtype;
  v_stage public.crm_stages%rowtype;
  v_lead_status text;
  v_now timestamptz := clock_timestamp();
begin
  select * into v_old from public.crm_deals
    where id = p_deal_id and organization_id = p_organization_id for update;
  if not found then return jsonb_build_object('code', 'NOT_FOUND'); end if;

  if p_patch ? 'stage_id' then
    select * into v_stage from public.crm_stages
      where id = (p_patch->>'stage_id')::uuid and organization_id = p_organization_id;
    if not found or (p_patch ? 'pipeline_id' and
      (p_patch->>'pipeline_id')::uuid is distinct from v_stage.pipeline_id) then
      return jsonb_build_object('code', 'INVALID_STAGE');
    end if;
    v_lead_status := case
      when v_stage.is_won then 'converted'
      when v_stage.is_lost then 'lost'
      when v_stage.slug = 'new' then 'new'
      when v_stage.slug = 'contacted' then 'contacted'
      else 'qualified'
    end;
  elsif p_patch ? 'pipeline_id' then
    return jsonb_build_object('code', 'INVALID_STAGE');
  end if;

  if p_patch ? 'owner_id' and p_patch->>'owner_id' is not null
    and (p_patch->>'owner_id')::uuid <> p_actor_id
    and not exists (select 1 from public.organization_members
      where organization_id = p_organization_id
        and user_id = (p_patch->>'owner_id')::uuid) then
    return jsonb_build_object('code', 'INVALID_OWNER');
  end if;

  update public.crm_deals set
    title = case when p_patch ? 'title' then p_patch->>'title' else title end,
    owner_id = case when p_patch ? 'owner_id' then (p_patch->>'owner_id')::uuid else owner_id end,
    value = case when p_patch ? 'value' then (p_patch->>'value')::numeric else value end,
    currency = case when p_patch ? 'currency' then p_patch->>'currency' else currency end,
    expected_close_at = case when p_patch ? 'expected_close_at'
      then (p_patch->>'expected_close_at')::timestamptz else expected_close_at end,
    lost_reason = case when p_patch ? 'lost_reason' then p_patch->>'lost_reason' else lost_reason end,
    stage_id = case when v_stage.id is not null then v_stage.id else stage_id end,
    pipeline_id = case when v_stage.id is not null then v_stage.pipeline_id else pipeline_id end,
    probability = case when p_patch ? 'probability' then (p_patch->>'probability')::integer
      when v_stage.id is not null then v_stage.probability else probability end,
    status = case when p_patch ? 'status' then p_patch->>'status'
      when v_stage.id is not null then case when v_stage.is_won then 'won'
        when v_stage.is_lost then 'lost' else 'open' end else status end,
    updated_at = v_now
  where id = p_deal_id and organization_id = p_organization_id
  returning * into v_new;

  if v_stage.id is not null or p_patch ? 'status' or p_patch ? 'owner_id' or p_patch ? 'value' then
    update public.leads set
      pipeline_id = case when v_stage.id is not null then v_stage.pipeline_id else pipeline_id end,
      stage_id = case when v_stage.id is not null then v_stage.id else stage_id end,
      status = case when v_stage.id is not null then v_lead_status
        when v_new.status = 'won' and p_patch ? 'status' then 'converted'
        when v_new.status = 'lost' and p_patch ? 'status' then 'lost'
        else status end,
      owner_id = case when p_patch ? 'owner_id' then v_new.owner_id else owner_id end,
      deal_value = case when p_patch ? 'value' then v_new.value else deal_value end,
      updated_at = v_now
    where id = v_new.lead_id and organization_id = p_organization_id;
    if not found then raise exception 'CRM_LINKED_LEAD_MISSING'; end if;
  end if;

  if v_new.status in ('won', 'lost') then
    update public.crm_sequence_enrollments set status = 'stopped', next_run_at = null,
      updated_at = v_now
    where organization_id = p_organization_id and lead_id = v_new.lead_id and status = 'active';
  end if;

  if v_new.stage_id is distinct from v_old.stage_id then
    insert into public.crm_activities (
      organization_id, lead_id, deal_id, actor_id, activity_type, title, body, metadata
    ) values (
      p_organization_id, v_new.lead_id, v_new.id, p_actor_id, 'stage_change',
      'Deal "' || v_new.title || '" moved to ' || v_stage.name,
      case when v_new.lost_reason is not null then 'Reason: ' || v_new.lost_reason else null end,
      jsonb_build_object('fromStageId', v_old.stage_id, 'toStageId', v_new.stage_id,
        'stageName', v_stage.name, 'value', v_new.value)
    );
  end if;
  return jsonb_build_object('code', 'UPDATED', 'deal', to_jsonb(v_new));
end;
$$;

revoke all on function public.update_crm_deal_atomic(uuid, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.update_crm_deal_atomic(uuid, uuid, uuid, jsonb)
  to service_role;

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

commit;
