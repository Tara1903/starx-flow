begin;

-- Lead Finder jobs use the existing tenant-aware lease and retry workflow.
alter table public.receptionist_jobs drop constraint if exists receptionist_jobs_job_type_check;
alter table public.receptionist_jobs add constraint receptionist_jobs_job_type_check
  check (job_type in ('appointment_reminder','lead_followup','delivery_retry','delayed_notification','review_request','winback_followup','agent_execution','lead_discovery'));

create unique index if not exists receptionist_jobs_one_pending_lead_discovery
  on public.receptionist_jobs (organization_id)
  where job_type = 'lead_discovery' and status in ('pending', 'processing');

CREATE OR REPLACE FUNCTION public.admit_lead_finder_search(
  p_organization_id uuid,
  p_owner_id uuid,
  p_expected_plan text,
  p_monthly_limit integer,
  p_idempotency_key text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan text;
  v_used bigint;
  v_now timestamptz := clock_timestamp();
  v_month_start timestamptz := date_trunc('month', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
BEGIN
  IF p_organization_id IS NULL OR p_owner_id IS NULL OR p_monthly_limit IS NULL OR p_monthly_limit < -1 THEN
    RETURN 'invalid';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('lead-finder-quota:' || p_organization_id::text, 0)
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_owner_id
  ) THEN
    RETURN 'forbidden';
  END IF;

  SELECT plan INTO v_plan FROM public.organizations WHERE id = p_organization_id FOR SHARE;
  IF NOT FOUND OR coalesce(v_plan, 'free') <> coalesce(p_expected_plan, 'free') THEN
    RETURN 'plan_changed';
  END IF;

  IF p_idempotency_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.usage_records
    WHERE organization_id = p_organization_id
      AND metric_type = 'lead_finder_searches'
      AND idempotency_key = p_idempotency_key
  ) THEN
    RETURN 'duplicate';
  END IF;

  IF p_monthly_limit >= 0 THEN
    SELECT coalesce(sum(quantity), 0) INTO v_used
    FROM public.usage_records
    WHERE organization_id = p_organization_id
      AND metric_type = 'lead_finder_searches'
      AND recorded_at >= v_month_start;

    IF v_used >= p_monthly_limit THEN
      RETURN 'limit_reached';
    END IF;
  END IF;

  INSERT INTO public.usage_records(user_id, organization_id, metric_type, quantity, recorded_at, idempotency_key)
  VALUES (p_owner_id, p_organization_id, 'lead_finder_searches', 1, v_now, p_idempotency_key);

  RETURN 'admitted';
END;
$$;

REVOKE ALL ON FUNCTION public.admit_lead_finder_search(uuid, uuid, text, integer, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_lead_finder_search(uuid, uuid, text, integer, text) TO service_role;

-- Match discovered identities inside the existing workspace CRM write lock.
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
  if not v_duplicate and p_lead->>'source' = 'outbound_finder' then
    select * into v_lead from public.leads l
    where l.organization_id = v_org and (
      (nullif(trim(p_lead->>'email'), '') is not null and lower(trim(l.email)) = lower(trim(p_lead->>'email')))
      or (length(regexp_replace(coalesce(p_lead->>'phone', ''), '\D', '', 'g')) >= 7
          and regexp_replace(coalesce(l.phone, ''), '\D', '', 'g') = regexp_replace(p_lead->>'phone', '\D', '', 'g'))
    )
    order by l.created_at asc, l.id asc
    limit 1;
    v_duplicate := found;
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

-- Keep the result and completion in the same lease-fenced update.
create or replace function public.complete_lead_discovery_job(
  p_job_id uuid, p_workspace_id uuid, p_worker_id text, p_result jsonb
)
returns boolean
language sql
security invoker
set search_path = public, pg_temp
as $$
  with completed as (
    update public.receptionist_jobs
    set status = 'completed', completed_at = clock_timestamp(),
        updated_at = clock_timestamp(), claim_expires_at = null, worker_id = null,
        last_error = null, payload = jsonb_build_object('result', p_result)
    where id = p_job_id and organization_id = p_workspace_id
      and job_type = 'lead_discovery' and status = 'processing'
      and worker_id = p_worker_id and claim_expires_at > clock_timestamp()
      and exists (select 1 from public.organization_members
         where organization_id = p_workspace_id and user_id::text = receptionist_jobs.target_id::text)
    returning id
  )
  select exists (select 1 from completed);
$$;
revoke all on function public.complete_lead_discovery_job(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.complete_lead_discovery_job(uuid, uuid, text, jsonb) to service_role;

commit;
