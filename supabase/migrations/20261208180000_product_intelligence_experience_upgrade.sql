-- ==============================================================================
-- STARX FLOW — PRODUCT INTELLIGENCE, PERSONALIZATION & EXPERIENCE UPGRADE
-- Forward-only additive migration covering:
--   1. AI Personality & Multilingual controls on business_receptionist_profiles & agents
--   2. Workspace Knowledge Gap Detection (workspace_knowledge_gaps + atomic upsert RPC)
--   3. Smart Setup Checklist workspace state (workspace_setup_state + onboarding_progress)
--   4. Conversation Summaries cache metadata on conversations
--   5. Workspace-scoped & template-tracked Workflows (organization_id, template_id, industry_id)
--   6. CRM Stale Lead tracking, Saved Filters (crm_saved_filters), and Hardened merge_customers RPC
--   7. AI Intelligence Traces execution_mode & Multilingual FTS helper RPC
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. AI PERSONALITY & MULTILINGUAL CONTROLS
-- ------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.business_receptionist_profiles
  ADD COLUMN IF NOT EXISTS personality_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS stale_lead_days INTEGER NOT NULL DEFAULT 7;

ALTER TABLE IF EXISTS public.agents
  ADD COLUMN IF NOT EXISTS tone TEXT,
  ADD COLUMN IF NOT EXISTS personality_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS supported_languages TEXT[] NOT NULL DEFAULT ARRAY[]::text[];

-- ------------------------------------------------------------------------------
-- 2. AI KNOWLEDGE GAP DETECTION
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_knowledge_gaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  topic_key TEXT NOT NULL,
  topic_label TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  sample_questions TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  latest_question TEXT NOT NULL,
  latest_ai_reply TEXT,
  channel TEXT NOT NULL DEFAULT 'web',
  last_trace_id UUID REFERENCES public.ai_intelligence_traces(id) ON DELETE SET NULL,
  last_conversation_id UUID,
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  confidence_score NUMERIC(4, 3) NOT NULL DEFAULT 0,
  detection_reason TEXT NOT NULL DEFAULT 'low_kb_match',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_document_id UUID REFERENCES public.knowledge_documents(id) ON DELETE SET NULL,
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  resolution_note TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_workspace_knowledge_gaps_org_topic
  ON public.workspace_knowledge_gaps (organization_id, topic_key);

CREATE INDEX IF NOT EXISTS idx_workspace_knowledge_gaps_org_status
  ON public.workspace_knowledge_gaps (organization_id, status, occurrence_count DESC, last_seen_at DESC);

ALTER TABLE public.workspace_knowledge_gaps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_knowledge_gaps_org_policy ON public.workspace_knowledge_gaps;
CREATE POLICY workspace_knowledge_gaps_org_policy ON public.workspace_knowledge_gaps
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  );

GRANT ALL ON public.workspace_knowledge_gaps TO authenticated, service_role;
REVOKE ALL ON public.workspace_knowledge_gaps FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.record_workspace_knowledge_gap(
  p_organization_id UUID,
  p_topic_key TEXT,
  p_topic_label TEXT,
  p_category TEXT,
  p_question TEXT,
  p_ai_reply TEXT,
  p_channel TEXT,
  p_trace_id UUID,
  p_conversation_id UUID,
  p_confidence_score NUMERIC,
  p_detection_reason TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_clean_q TEXT := left(trim(coalesce(p_question, '')), 280);
  v_clean_reply TEXT := left(trim(coalesce(p_ai_reply, '')), 400);
BEGIN
  IF p_organization_id IS NULL OR length(trim(coalesce(p_topic_key, ''))) = 0 OR length(v_clean_q) = 0 THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.workspace_knowledge_gaps (
    organization_id,
    topic_key,
    topic_label,
    category,
    sample_questions,
    latest_question,
    latest_ai_reply,
    channel,
    last_trace_id,
    last_conversation_id,
    occurrence_count,
    confidence_score,
    detection_reason,
    status,
    first_seen_at,
    last_seen_at,
    created_at,
    updated_at
  ) VALUES (
    p_organization_id,
    left(trim(p_topic_key), 120),
    left(coalesce(nullif(trim(p_topic_label), ''), 'Customer Inquiry'), 160),
    coalesce(nullif(trim(p_category), ''), 'general'),
    ARRAY[v_clean_q],
    v_clean_q,
    nullif(v_clean_reply, ''),
    coalesce(nullif(trim(p_channel), ''), 'web'),
    p_trace_id,
    p_conversation_id,
    1,
    least(1.0, greatest(0.0, coalesce(p_confidence_score, 0))),
    coalesce(nullif(trim(p_detection_reason), ''), 'low_kb_match'),
    'open',
    v_now,
    v_now,
    v_now,
    v_now
  )
  ON CONFLICT (organization_id, topic_key) DO UPDATE SET
    topic_label = EXCLUDED.topic_label,
    category = EXCLUDED.category,
    sample_questions = CASE
      WHEN v_clean_q = ANY(public.workspace_knowledge_gaps.sample_questions)
        THEN public.workspace_knowledge_gaps.sample_questions
      ELSE (
        SELECT coalesce(array_agg(q), ARRAY[v_clean_q])
        FROM (
          SELECT q FROM unnest(array_prepend(v_clean_q, public.workspace_knowledge_gaps.sample_questions)) AS q
          LIMIT 5
        ) capped
      )
    END,
    latest_question = v_clean_q,
    latest_ai_reply = coalesce(nullif(v_clean_reply, ''), public.workspace_knowledge_gaps.latest_ai_reply),
    channel = EXCLUDED.channel,
    last_trace_id = coalesce(p_trace_id, public.workspace_knowledge_gaps.last_trace_id),
    last_conversation_id = coalesce(p_conversation_id, public.workspace_knowledge_gaps.last_conversation_id),
    occurrence_count = public.workspace_knowledge_gaps.occurrence_count + 1,
    confidence_score = least(1.0, greatest(0.0, coalesce(p_confidence_score, public.workspace_knowledge_gaps.confidence_score))),
    detection_reason = EXCLUDED.detection_reason,
    status = CASE
      WHEN public.workspace_knowledge_gaps.status = 'dismissed' THEN 'dismissed'
      ELSE 'open'
    END,
    resolved_document_id = CASE
      WHEN public.workspace_knowledge_gaps.status = 'resolved' THEN NULL
      ELSE public.workspace_knowledge_gaps.resolved_document_id
    END,
    resolved_at = CASE
      WHEN public.workspace_knowledge_gaps.status = 'resolved' THEN NULL
      ELSE public.workspace_knowledge_gaps.resolved_at
    END,
    last_seen_at = v_now,
    updated_at = v_now
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_workspace_knowledge_gap(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_workspace_knowledge_gap(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, TEXT)
  TO service_role;

-- ------------------------------------------------------------------------------
-- 3. SMART SETUP CHECKLIST WORKSPACE STATE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_setup_state (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  dismissed_steps TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  checklist_dismissed BOOLEAN NOT NULL DEFAULT false,
  reopened_at TIMESTAMPTZ,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.workspace_setup_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_setup_state_org_policy ON public.workspace_setup_state;
CREATE POLICY workspace_setup_state_org_policy ON public.workspace_setup_state
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  );

GRANT ALL ON public.workspace_setup_state TO authenticated, service_role;
REVOKE ALL ON public.workspace_setup_state FROM PUBLIC, anon;

ALTER TABLE IF EXISTS public.onboarding_progress
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS dismissed_steps TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS checklist_dismissed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

-- ------------------------------------------------------------------------------
-- 4. CONVERSATION SUMMARIES CACHE ON CONVERSATIONS
-- ------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.conversations
  ADD COLUMN IF NOT EXISTS ai_summary TEXT,
  ADD COLUMN IF NOT EXISTS ai_summary_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS summary_updated_at TIMESTAMPTZ;

-- ------------------------------------------------------------------------------
-- 5. WORKSPACE-SCOPED & INDUSTRY TEMPLATE-LINKED WORKFLOWS
-- ------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.workflows
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS template_id TEXT,
  ADD COLUMN IF NOT EXISTS industry_id TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

CREATE INDEX IF NOT EXISTS idx_workflows_org_active
  ON public.workflows (organization_id, is_active);

CREATE INDEX IF NOT EXISTS idx_workflows_template
  ON public.workflows (organization_id, template_id)
  WHERE template_id IS NOT NULL;

DROP POLICY IF EXISTS "Users can view own workflows" ON public.workflows;
CREATE POLICY "Users can view own workflows" ON public.workflows
  FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  );

DROP POLICY IF EXISTS "Users can insert own workflows" ON public.workflows;
CREATE POLICY "Users can insert own workflows" ON public.workflows
  FOR INSERT TO authenticated
  WITH CHECK (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  );

DROP POLICY IF EXISTS "Users can update own workflows" ON public.workflows;
CREATE POLICY "Users can update own workflows" ON public.workflows
  FOR UPDATE TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  );

DROP POLICY IF EXISTS "Users can delete own workflows" ON public.workflows;
CREATE POLICY "Users can delete own workflows" ON public.workflows
  FOR DELETE TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  );

CREATE OR REPLACE FUNCTION public.increment_workflow_stats(wf_id uuid, hours numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF coalesce(current_setting('request.jwt.claim.role', true), '') != 'service_role' THEN
    IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.workflows w
      WHERE w.id = wf_id
        AND (
          w.user_id = (SELECT auth.uid())
          OR w.organization_id = (SELECT auth.uid())
          OR w.organization_id IN (SELECT public.auth_user_org_ids())
        )
    ) THEN
      RAISE EXCEPTION 'UNAUTHORIZED: You do not have permission to increment stats for this workflow.';
    END IF;
  END IF;

  UPDATE public.workflows
  SET executions_count = coalesce(executions_count, 0) + 1,
      saved_hours = coalesce(saved_hours, 0) + hours,
      updated_at = clock_timestamp()
  WHERE id = wf_id;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_workflow_stats(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_workflow_stats(uuid, numeric) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. CRM STALE LEAD DETECTION, SAVED FILTERS & COMPLETE CUSTOMER MERGE RPC
-- ------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.leads
  ADD COLUMN IF NOT EXISTS last_meaningful_activity_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS stale_snoozed_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS outreach_opt_out BOOLEAN NOT NULL DEFAULT false;

UPDATE public.leads
SET last_meaningful_activity_at = coalesce(last_contact_at, created_at)
WHERE last_meaningful_activity_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_leads_org_stale
  ON public.leads (organization_id, status, last_meaningful_activity_at);

CREATE INDEX IF NOT EXISTS idx_leads_org_phone
  ON public.leads (organization_id, phone)
  WHERE phone IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.crm_saved_filters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal', 'shared')),
  filter_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_crm_saved_filters_org_scope
  ON public.crm_saved_filters (organization_id, scope, created_by);

ALTER TABLE public.crm_saved_filters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_saved_filters_read ON public.crm_saved_filters;
CREATE POLICY crm_saved_filters_read ON public.crm_saved_filters
  FOR SELECT TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR (
      (organization_id = (SELECT auth.uid()) OR organization_id IN (SELECT public.auth_user_org_ids()))
      AND (scope = 'shared' OR created_by = (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS crm_saved_filters_insert ON public.crm_saved_filters;
CREATE POLICY crm_saved_filters_insert ON public.crm_saved_filters
  FOR INSERT TO authenticated, service_role
  WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR (
      created_by = (SELECT auth.uid())
      AND (organization_id = (SELECT auth.uid()) OR organization_id IN (SELECT public.auth_user_org_ids()))
    )
  );

DROP POLICY IF EXISTS crm_saved_filters_update ON public.crm_saved_filters;
CREATE POLICY crm_saved_filters_update ON public.crm_saved_filters
  FOR UPDATE TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR (
      (organization_id = (SELECT auth.uid()) OR organization_id IN (SELECT public.auth_user_org_ids()))
      AND (created_by = (SELECT auth.uid()) OR (SELECT public.is_org_admin(organization_id)))
    )
  )
  WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR (
      (organization_id = (SELECT auth.uid()) OR organization_id IN (SELECT public.auth_user_org_ids()))
      AND (created_by = (SELECT auth.uid()) OR (SELECT public.is_org_admin(organization_id)))
    )
  );

DROP POLICY IF EXISTS crm_saved_filters_delete ON public.crm_saved_filters;
CREATE POLICY crm_saved_filters_delete ON public.crm_saved_filters
  FOR DELETE TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR (
      (organization_id = (SELECT auth.uid()) OR organization_id IN (SELECT public.auth_user_org_ids()))
      AND (created_by = (SELECT auth.uid()) OR (SELECT public.is_org_admin(organization_id)))
    )
  );

GRANT ALL ON public.crm_saved_filters TO authenticated, service_role;
REVOKE ALL ON public.crm_saved_filters FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.merge_customers(
  p_org_id uuid,
  p_target_lead_id uuid,
  p_source_lead_id uuid,
  p_actor_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target_lead leads;
  v_source_lead leads;
  v_effective_org uuid;
  v_reassigned_identities int := 0;
  v_reassigned_convos int := 0;
  v_reassigned_apts int := 0;
  v_reassigned_orders int := 0;
  v_reassigned_deals int := 0;
  v_reassigned_activities int := 0;
  v_reassigned_enrollments int := 0;
  v_reassigned_tasks int := 0;
  v_reassigned_payments int := 0;
  v_reassigned_email_threads int := 0;
  v_reassigned_intake int := 0;
  v_audit_id uuid := gen_random_uuid();
  v_merged_notes text;
  v_latest_activity timestamptz;
begin
  if p_target_lead_id = p_source_lead_id then
    raise exception 'Cannot merge a customer into itself';
  end if;

  if p_org_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('crm-merge:' || p_org_id::text, 0));
  end if;

  -- Lock deterministic order by uuid to prevent AB-BA deadlocks under concurrency
  if p_target_lead_id::text < p_source_lead_id::text then
    select * into v_target_lead from leads where id = p_target_lead_id for update;
    select * into v_source_lead from leads where id = p_source_lead_id for update;
  else
    select * into v_source_lead from leads where id = p_source_lead_id for update;
    select * into v_target_lead from leads where id = p_target_lead_id for update;
  end if;

  if v_target_lead.id is null then
    raise exception 'Target customer % does not exist', p_target_lead_id;
  end if;
  if v_source_lead.id is null then
    raise exception 'Source customer % does not exist', p_source_lead_id;
  end if;

  if 'merged-archive' = any(coalesce(v_target_lead.tags, array[]::text[])) then
    raise exception 'MERGE_ALREADY_ARCHIVED: Target lead is already archived from a prior merge';
  end if;
  if 'merged-archive' = any(coalesce(v_source_lead.tags, array[]::text[])) then
    raise exception 'MERGE_ALREADY_ARCHIVED: Source lead has already been merged';
  end if;

  if (v_target_lead.organization_id is not null and v_source_lead.organization_id is not null and v_target_lead.organization_id <> v_source_lead.organization_id)
     or (v_target_lead.organization_id is null and v_target_lead.user_id <> v_source_lead.user_id)
     or (p_org_id is not null and v_target_lead.organization_id is not null and v_target_lead.organization_id <> p_org_id) then
    raise exception 'Cross-organization merge is prohibited. Target and source belong to different tenants.';
  end if;

  v_effective_org := coalesce(p_org_id, v_target_lead.organization_id, v_target_lead.user_id);

  -- 1. Reassign channel_identities (deduplicating unique constraint)
  with moved as (
    update channel_identities ci
    set lead_id = p_target_lead_id
    where ci.lead_id = p_source_lead_id
      and not exists (
        select 1 from channel_identities existing
        where existing.lead_id = p_target_lead_id
          and existing.channel = ci.channel
          and existing.external_user_id = ci.external_user_id
      )
    returning id
  )
  select count(*) into v_reassigned_identities from moved;
  delete from channel_identities where lead_id = p_source_lead_id;

  -- 2. Reassign conversations, appointments, orders
  with moved_c as (
    update conversations set lead_id = p_target_lead_id where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_convos from moved_c;

  with moved_a as (
    update appointments set lead_id = p_target_lead_id where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_apts from moved_a;

  with moved_o as (
    update orders set lead_id = p_target_lead_id where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_orders from moved_o;

  -- 3. Reassign Flagship CRM relations
  with moved_d as (
    update crm_deals set lead_id = p_target_lead_id, updated_at = clock_timestamp() where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_deals from moved_d;

  with moved_act as (
    update crm_activities set lead_id = p_target_lead_id where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_activities from moved_act;

  -- Handle uq_crm_seq_active_enrollment cleanly before reassigning sequence enrollments
  update crm_sequence_enrollments src
  set status = 'stopped',
      last_error = 'Stopped automatically during contact merge',
      updated_at = clock_timestamp()
  where src.lead_id = p_source_lead_id
    and src.status in ('active', 'paused')
    and exists (
      select 1 from crm_sequence_enrollments tgt
      where tgt.lead_id = p_target_lead_id
        and tgt.sequence_id = src.sequence_id
        and tgt.status in ('active', 'paused')
    );

  with moved_enr as (
    update crm_sequence_enrollments set lead_id = p_target_lead_id, updated_at = clock_timestamp()
    where lead_id = p_source_lead_id
    returning id
  ) select count(*) into v_reassigned_enrollments from moved_enr;

  with moved_t as (
    update tasks set lead_id = p_target_lead_id where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_tasks from moved_t;

  with moved_pay as (
    update booking_payment_links set lead_id = p_target_lead_id, updated_at = clock_timestamp()
    where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_payments from moved_pay;

  with moved_et as (
    update email_threads set lead_id = p_target_lead_id where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_email_threads from moved_et;

  update consent_logs set lead_id = p_target_lead_id where lead_id = p_source_lead_id;

  update campaign_recipients cr
  set lead_id = p_target_lead_id
  where cr.lead_id = p_source_lead_id
    and not exists (
      select 1 from campaign_recipients existing
      where existing.campaign_id = cr.campaign_id
        and existing.lead_id = p_target_lead_id
    );
  delete from campaign_recipients where lead_id = p_source_lead_id;

  with moved_ir as (
    update intake_requests set lead_id = p_target_lead_id where lead_id = p_source_lead_id returning id
  ) select count(*) into v_reassigned_intake from moved_ir;
  update intake_submissions set lead_id = p_target_lead_id where lead_id = p_source_lead_id;

  -- 4. Merge profile attributes safely without injecting blank labels
  v_merged_notes := case
    when nullif(trim(coalesce(v_source_lead.notes, '')), '') is null then v_target_lead.notes
    else trim(concat_ws(E'\n', nullif(trim(coalesce(v_target_lead.notes, '')), ''), concat('[Merged Profile Notes]: ', trim(v_source_lead.notes))))
  end;

  v_latest_activity := null;
  if v_target_lead.last_meaningful_activity_at is not null or v_source_lead.last_meaningful_activity_at is not null then
    v_latest_activity := greatest(
      coalesce(v_target_lead.last_meaningful_activity_at, to_timestamp(0)),
      coalesce(v_source_lead.last_meaningful_activity_at, to_timestamp(0))
    );
  end if;

  update leads set
    phone = coalesce(nullif(trim(v_target_lead.phone), ''), nullif(trim(v_source_lead.phone), '')),
    email = coalesce(nullif(trim(v_target_lead.email), ''), nullif(trim(v_source_lead.email), '')),
    company_name = coalesce(nullif(trim(v_target_lead.company_name), ''), nullif(trim(v_source_lead.company_name), '')),
    job_title = coalesce(nullif(trim(v_target_lead.job_title), ''), nullif(trim(v_source_lead.job_title), '')),
    website = coalesce(nullif(trim(v_target_lead.website), ''), nullif(trim(v_source_lead.website), '')),
    city = coalesce(nullif(trim(v_target_lead.city), ''), nullif(trim(v_source_lead.city), '')),
    country = coalesce(nullif(trim(v_target_lead.country), ''), nullif(trim(v_source_lead.country), '')),
    industry = coalesce(nullif(trim(v_target_lead.industry), ''), nullif(trim(v_source_lead.industry), '')),
    ai_summary = coalesce(nullif(trim(v_target_lead.ai_summary), ''), nullif(trim(v_source_lead.ai_summary), '')),
    deal_value = greatest(coalesce(v_target_lead.deal_value, 0), coalesce(v_source_lead.deal_value, 0)),
    outreach_opt_out = coalesce(v_target_lead.outreach_opt_out, false) or coalesce(v_source_lead.outreach_opt_out, false),
    last_contact_at = greatest(coalesce(v_target_lead.last_contact_at, to_timestamp(0)), coalesce(v_source_lead.last_contact_at, to_timestamp(0))),
    last_meaningful_activity_at = coalesce(v_latest_activity, clock_timestamp()),
    tags = array(select distinct unnest(array_cat(array_cat(coalesce(v_target_lead.tags, array[]::text[]), coalesce(v_source_lead.tags, array[]::text[])), array['merged']))),
    notes = v_merged_notes,
    updated_at = clock_timestamp()
  where id = p_target_lead_id;

  -- 5. Archive source lead cleanly (excluded from active contact counts & future duplicate lists)
  update leads set
    status = 'lost',
    tags = array(select distinct unnest(array_cat(coalesce(tags, array[]::text[]), array['merged-archive']))),
    enrichment_data = coalesce(enrichment_data, '{}'::jsonb) || jsonb_build_object(
      'mergedIntoLeadId', p_target_lead_id,
      'mergedAt', clock_timestamp(),
      'mergedBy', p_actor_id
    ),
    updated_at = clock_timestamp()
  where id = p_source_lead_id;

  -- 6. Record immutable audit log + CRM activity entry
  insert into audit_logs (
    id, organization_id, actor_id, actor_type, action,
    target_type, target_id, changes, created_at
  ) values (
    v_audit_id,
    v_effective_org,
    p_actor_id,
    'user',
    'customer.merge',
    'lead',
    p_target_lead_id::text,
    jsonb_build_object(
      'merged_source_id', p_source_lead_id,
      'identities_reassigned', v_reassigned_identities,
      'conversations_reassigned', v_reassigned_convos,
      'appointments_reassigned', v_reassigned_apts,
      'orders_reassigned', v_reassigned_orders,
      'deals_reassigned', v_reassigned_deals,
      'activities_reassigned', v_reassigned_activities,
      'enrollments_reassigned', v_reassigned_enrollments,
      'tasks_reassigned', v_reassigned_tasks
    ),
    clock_timestamp()
  );

  if v_target_lead.organization_id is not null then
    insert into crm_activities (
      organization_id, lead_id, actor_id, activity_type, title, body, metadata
    ) values (
      v_target_lead.organization_id,
      p_target_lead_id,
      p_actor_id,
      'note',
      'Merged duplicate contact into this profile',
      concat('Merged source profile ', coalesce(v_source_lead.name, p_source_lead_id::text), ' (', p_source_lead_id::text, ').'),
      jsonb_build_object('sourceLeadId', p_source_lead_id, 'auditId', v_audit_id)
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'target_lead_id', p_target_lead_id,
    'source_lead_id', p_source_lead_id,
    'audit_log_id', v_audit_id,
    'reassigned', jsonb_build_object(
      'identities', v_reassigned_identities,
      'conversations', v_reassigned_convos,
      'appointments', v_reassigned_apts,
      'orders', v_reassigned_orders,
      'deals', v_reassigned_deals,
      'activities', v_reassigned_activities,
      'enrollments', v_reassigned_enrollments,
      'tasks', v_reassigned_tasks,
      'payments', v_reassigned_payments,
      'emailThreads', v_reassigned_email_threads,
      'intakeRequests', v_reassigned_intake
    )
  );
end;
$$;

REVOKE ALL ON FUNCTION public.merge_customers(uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_customers(uuid, uuid, uuid, uuid) TO postgres, service_role;

-- ------------------------------------------------------------------------------
-- 7. AI INTELLIGENCE TRACES EXECUTION MODE & MULTILINGUAL FTS HELPER
-- ------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.ai_intelligence_traces
  ADD COLUMN IF NOT EXISTS execution_mode TEXT NOT NULL DEFAULT 'live';

CREATE INDEX IF NOT EXISTS idx_ai_traces_org_mode_created
  ON public.ai_intelligence_traces (organization_id, execution_mode, created_at DESC);

CREATE OR REPLACE FUNCTION public.search_knowledge_chunks_fts(
  p_user_id UUID,
  p_org_id UUID,
  p_query TEXT,
  p_limit INTEGER DEFAULT 24
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  chunk_index INTEGER,
  chunk_content TEXT,
  token_count INTEGER,
  embedding JSONB,
  rank REAL
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH tokens AS (
    SELECT array_agg(DISTINCT tok) AS terms
    FROM regexp_matches(lower(coalesce(p_query, '')), '[[:alnum:]]{3,}', 'g') AS m(tok)
  ),
  q AS (
    SELECT
      CASE
        WHEN t.terms IS NOT NULL AND array_length(t.terms, 1) > 0
          THEN to_tsquery('simple', array_to_string(
            ARRAY(SELECT regexp_replace(x, '[^[:alnum:]]', '', 'g') FROM unnest(t.terms) AS x LIMIT 12),
            ' | '
          ))
        ELSE plainto_tsquery('simple', coalesce(p_query, ''))
      END AS tsq
    FROM tokens t
  )
  SELECT
    kc.id,
    kc.document_id,
    kc.chunk_index,
    kc.chunk_content,
    kc.token_count,
    kc.embedding,
    ts_rank_cd(to_tsvector('simple', coalesce(kc.chunk_content, '')), q.tsq) AS rank
  FROM public.knowledge_chunks kc
  CROSS JOIN q
  WHERE (
    (p_org_id IS NOT NULL AND kc.organization_id = p_org_id)
    OR (p_org_id IS NULL AND p_user_id IS NOT NULL AND kc.user_id = p_user_id)
  )
    AND q.tsq IS NOT NULL
    AND to_tsvector('simple', coalesce(kc.chunk_content, '')) @@ q.tsq
  ORDER BY rank DESC, kc.chunk_index ASC
  LIMIT greatest(1, least(coalesce(p_limit, 24), 60));
$$;

REVOKE ALL ON FUNCTION public.search_knowledge_chunks_fts(UUID, UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_knowledge_chunks_fts(UUID, UUID, TEXT, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
