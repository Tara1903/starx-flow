-- ==============================================================================
-- STARX-FLOW — MIGRATION 20261207100000: SALES OPERATIONS & FOUNDING 100 (STAGING)
-- Additive schema supporting:
--   1. Restricted Sales-Agent Capability Profiles & Configurable Governance Authority
--   2. Optimistic Lead Versioning & Suppression Controls
--   3. Sales Snapshots, Proposal Review Batches, Idempotency & Audit Ledger
--   4. Founding 100 Campaign Policies, Transactional Reservations, Approvals,
--      Creem Test/Live Provider Reconciliation, Outbox & Webhook Inbox
--   5. Scoped MCP OAuth Clients & Short-Lived Workspace-Bound Tokens
-- ==============================================================================

SET lock_timeout = '5s';

-- ------------------------------------------------------------------------------
-- 1. EXTEND LEADS & CRM ACTIVITIES ADDITIVELY
-- ------------------------------------------------------------------------------
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS business_id UUID,
  ADD COLUMN IF NOT EXISTS contactability TEXT NOT NULL DEFAULT 'contactable',
  ADD COLUMN IF NOT EXISTS suppressed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suppression_reason TEXT,
  ADD COLUMN IF NOT EXISTS qualification_note TEXT,
  ADD COLUMN IF NOT EXISTS source_ref TEXT;

DO $$
DECLARE
  v_con TEXT;
BEGIN
  SELECT c.conname INTO v_con
  FROM pg_constraint c
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
  WHERE c.conrelid = 'public.leads'::regclass
    AND c.contype = 'c'
    AND a.attname = 'contactability';
  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS %I', v_con);
  END IF;
END $$;

ALTER TABLE public.leads
  ADD CONSTRAINT leads_contactability_check
  CHECK (contactability IN ('contactable', 'replied_stop', 'suppressed', 'bounced', 'unsubscribed'));

CREATE INDEX IF NOT EXISTS idx_leads_org_business ON public.leads(organization_id, business_id)
  WHERE business_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.increment_lead_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.version := COALESCE(OLD.version, 1) + 1;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_leads_increment_version ON public.leads;
CREATE TRIGGER trg_leads_increment_version
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.increment_lead_version();

-- Extend crm_activities safely for normalized provenance & proposal attribution
ALTER TABLE public.crm_activities
  ADD COLUMN IF NOT EXISTS business_id UUID,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'crm',
  ADD COLUMN IF NOT EXISTS provider_account_ref TEXT,
  ADD COLUMN IF NOT EXISTS source_external_id TEXT,
  ADD COLUMN IF NOT EXISTS source_revision TEXT,
  ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  ADD COLUMN IF NOT EXISTS correlation_id TEXT,
  ADD COLUMN IF NOT EXISTS evidence_ref TEXT,
  ADD COLUMN IF NOT EXISTS is_proposal_draft BOOLEAN NOT NULL DEFAULT false;

DO $$
DECLARE
  v_con TEXT;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.crm_activities'::regclass
      AND c.contype = 'c'
      AND a.attname = 'activity_type'
  LOOP
    EXECUTE format('ALTER TABLE public.crm_activities DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;
END $$;

ALTER TABLE public.crm_activities
  ADD CONSTRAINT crm_activities_activity_type_check
  CHECK (activity_type IN (
    'note', 'stage_change', 'call', 'email', 'whatsapp',
    'instagram', 'booking', 'order', 'task', 'enrichment',
    'sequence', 'demo_outcome', 'campaign', 'approval'
  ));

CREATE UNIQUE INDEX IF NOT EXISTS uq_crm_activities_source_provenance
  ON public.crm_activities(organization_id, source, provider_account_ref, source_external_id)
  WHERE source_external_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. SALES GOVERNANCE POLICIES & RESTRICTED AGENT CAPABILITY PROFILES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sales_workspace_policies (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  environment TEXT NOT NULL DEFAULT 'staging' CHECK (environment IN ('staging', 'production')),
  allow_external_actions BOOLEAN NOT NULL DEFAULT false,
  founding100_live BOOLEAN NOT NULL DEFAULT false,
  checkout_live BOOLEAN NOT NULL DEFAULT false,
  emergency_kill_switch BOOLEAN NOT NULL DEFAULT false,
  autonomous_routine_crm BOOLEAN NOT NULL DEFAULT false,
  max_discount_bps INTEGER NOT NULL DEFAULT 2000 CHECK (max_discount_bps >= 0 AND max_discount_bps <= 2000),
  default_daily_action_limit INTEGER NOT NULL DEFAULT 100 CHECK (default_daily_action_limit >= 1),
  policy_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.sales_workspace_policies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_workspace_policies_org_policy ON public.sales_workspace_policies;
CREATE POLICY sales_workspace_policies_org_policy ON public.sales_workspace_policies
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK ((SELECT auth.role()) = 'service_role');

GRANT SELECT ON public.sales_workspace_policies TO authenticated;
GRANT ALL ON public.sales_workspace_policies TO service_role;
REVOKE ALL ON public.sales_workspace_policies FROM PUBLIC, anon;

CREATE TABLE IF NOT EXISTS public.sales_agent_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_role TEXT NOT NULL CHECK (profile_role IN ('sales_reader', 'sales_proposer', 'sales_editor', 'founder_approver')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  allow_crm_read BOOLEAN NOT NULL DEFAULT true,
  allow_proposals BOOLEAN NOT NULL DEFAULT false,
  allow_apply_changes BOOLEAN NOT NULL DEFAULT false,
  allow_routine_crm BOOLEAN NOT NULL DEFAULT false,
  allow_outbound_messaging BOOLEAN NOT NULL DEFAULT false,
  allow_sequence_execution BOOLEAN NOT NULL DEFAULT false,
  allow_calendar_writes BOOLEAN NOT NULL DEFAULT false,
  allow_offer_preview BOOLEAN NOT NULL DEFAULT true,
  allow_offer_approval BOOLEAN NOT NULL DEFAULT false,
  allow_offer_issuance BOOLEAN NOT NULL DEFAULT false,
  allow_billing_checkout BOOLEAN NOT NULL DEFAULT false,
  allow_team_invites BOOLEAN NOT NULL DEFAULT false,
  max_discount_bps INTEGER NOT NULL DEFAULT 0 CHECK (max_discount_bps >= 0 AND max_discount_bps <= 2000),
  daily_action_limit INTEGER NOT NULL DEFAULT 100 CHECK (daily_action_limit >= 1),
  emergency_kill_switch BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (organization_id, user_id)
);

ALTER TABLE public.sales_agent_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_agent_profiles_org_policy ON public.sales_agent_profiles;
CREATE POLICY sales_agent_profiles_org_policy ON public.sales_agent_profiles
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR user_id = (SELECT auth.uid())
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK ((SELECT auth.role()) = 'service_role');

GRANT SELECT ON public.sales_agent_profiles TO authenticated;
GRANT ALL ON public.sales_agent_profiles TO service_role;
REVOKE ALL ON public.sales_agent_profiles FROM PUBLIC, anon;

-- ------------------------------------------------------------------------------
-- 3. IDEMPOTENCY, SNAPSHOTS, REVIEW QUEUE & IMMUTABLE AUDIT LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sales_api_idempotency (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id UUID NOT NULL,
  operation TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (organization_id, actor_user_id, operation, idempotency_key)
);

ALTER TABLE public.sales_api_idempotency ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_api_idempotency_service_only ON public.sales_api_idempotency;
CREATE POLICY sales_api_idempotency_service_only ON public.sales_api_idempotency
  FOR ALL TO service_role
  USING ((SELECT auth.role()) = 'service_role')
  WITH CHECK ((SELECT auth.role()) = 'service_role');
REVOKE ALL ON public.sales_api_idempotency FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.sales_api_idempotency TO service_role;

CREATE TABLE IF NOT EXISTS public.sales_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
  schema_version TEXT NOT NULL DEFAULT 'sales-snapshot.v1',
  snapshot_hash TEXT NOT NULL,
  lead_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_sales_snapshots_org_expires ON public.sales_snapshots(organization_id, expires_at DESC);
ALTER TABLE public.sales_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_snapshots_org_policy ON public.sales_snapshots;
CREATE POLICY sales_snapshots_org_policy ON public.sales_snapshots
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK ((SELECT auth.role()) = 'service_role');
GRANT SELECT ON public.sales_snapshots TO authenticated;
GRANT ALL ON public.sales_snapshots TO service_role;
REVOKE ALL ON public.sales_snapshots FROM PUBLIC, anon;

CREATE TABLE IF NOT EXISTS public.sales_review_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  snapshot_id UUID NOT NULL REFERENCES public.sales_snapshots(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL,
  source_mode TEXT NOT NULL DEFAULT 'manual_import' CHECK (source_mode IN ('browser', 'api', 'manual_import', 'mcp')),
  import_digest TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'partially_applied', 'applied', 'discarded')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_sales_review_batches_org ON public.sales_review_batches(organization_id, created_at DESC);
ALTER TABLE public.sales_review_batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_review_batches_org_policy ON public.sales_review_batches;
CREATE POLICY sales_review_batches_org_policy ON public.sales_review_batches
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK ((SELECT auth.role()) = 'service_role');
GRANT SELECT ON public.sales_review_batches TO authenticated;
GRANT ALL ON public.sales_review_batches TO service_role;
REVOKE ALL ON public.sales_review_batches FROM PUBLIC, anon;

CREATE TABLE IF NOT EXISTS public.sales_proposal_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.sales_review_batches(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_ref UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('draft_lead', 'propose_lead_patch', 'propose_note', 'propose_follow_up', 'offer_preview')),
  target_lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  base_version INTEGER,
  input_payload JSONB NOT NULL,
  diff_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved', 'applied', 'conflict', 'rejected', 'superseded')),
  conflict_reasons TEXT[] NOT NULL DEFAULT '{}',
  resulting_entity_id UUID,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  applied_by UUID,
  applied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (batch_id, client_ref)
);

CREATE INDEX IF NOT EXISTS idx_sales_proposal_items_batch ON public.sales_proposal_items(batch_id, status);
ALTER TABLE public.sales_proposal_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_proposal_items_org_policy ON public.sales_proposal_items;
CREATE POLICY sales_proposal_items_org_policy ON public.sales_proposal_items
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK ((SELECT auth.role()) = 'service_role');
GRANT SELECT ON public.sales_proposal_items TO authenticated;
GRANT ALL ON public.sales_proposal_items TO service_role;
REVOKE ALL ON public.sales_proposal_items FROM PUBLIC, anon;

CREATE TABLE IF NOT EXISTS public.sales_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL,
  actor_profile TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  object_version INTEGER,
  request_id TEXT NOT NULL,
  correlation_id TEXT,
  permission_checked TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed', 'denied', 'conflict', 'error')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_sales_audit_logs_org_created ON public.sales_audit_logs(organization_id, created_at DESC);
ALTER TABLE public.sales_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_audit_logs_org_policy ON public.sales_audit_logs;
CREATE POLICY sales_audit_logs_org_policy ON public.sales_audit_logs
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK ((SELECT auth.role()) = 'service_role');
GRANT SELECT ON public.sales_audit_logs TO authenticated;
GRANT ALL ON public.sales_audit_logs TO service_role;
REVOKE ALL ON public.sales_audit_logs FROM PUBLIC, anon;

-- ------------------------------------------------------------------------------
-- 4. FOUNDING 100 COMMERCIAL CAMPAIGN INFRASTRUCTURE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.founding100_policies (
  policy_version TEXT PRIMARY KEY,
  total_capacity INTEGER NOT NULL DEFAULT 100 CHECK (total_capacity > 0 AND total_capacity <= 100),
  monthly_duration_months INTEGER NOT NULL DEFAULT 6 CHECK (monthly_duration_months = 6),
  monthly_discount_caps_bps JSONB NOT NULL,
  annual_discount_bps JSONB NOT NULL,
  allow_addons BOOLEAN NOT NULL DEFAULT false,
  allow_stacking BOOLEAN NOT NULL DEFAULT false,
  immutable_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO public.founding100_policies (
  policy_version, total_capacity, monthly_duration_months,
  monthly_discount_caps_bps, annual_discount_bps, allow_addons, allow_stacking, immutable_hash
) VALUES (
  'f100-policy-v1',
  100,
  6,
  '{"single_platform":1000,"starter":1000,"growth":1500,"pro":2000}'::jsonb,
  '{"single_platform":500,"starter":500,"growth":750,"pro":1000}'::jsonb,
  false,
  false,
  'sha256:f100-policy-v1-canonical'
) ON CONFLICT (policy_version) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.founding100_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  environment TEXT NOT NULL CHECK (environment IN ('staging', 'production')),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'active', 'paused', 'ended')),
  campaign_zone TEXT NOT NULL DEFAULT 'UTC',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  total_slots INTEGER NOT NULL DEFAULT 100 CHECK (total_slots > 0 AND total_slots <= 100),
  committed_count INTEGER NOT NULL DEFAULT 0 CHECK (committed_count >= 0),
  reserved_count INTEGER NOT NULL DEFAULT 0 CHECK (reserved_count >= 0),
  policy_version TEXT NOT NULL REFERENCES public.founding100_policies(policy_version),
  kill_switch_engaged BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (ends_at > starts_at),
  CHECK (committed_count + reserved_count <= total_slots)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_founding100_campaign_env
  ON public.founding100_campaigns(environment);

CREATE TABLE IF NOT EXISTS public.founding100_offer_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.founding100_campaigns(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  business_id UUID NOT NULL,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  tier TEXT NOT NULL CHECK (tier IN ('single_platform', 'starter', 'growth', 'pro')),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')),
  selected_platform TEXT CHECK (selected_platform IN ('whatsapp', 'instagram', 'messenger', 'email', 'web_chat')),
  discount_bps INTEGER NOT NULL CHECK (discount_bps >= 0 AND discount_bps <= 2000),
  policy_version TEXT NOT NULL REFERENCES public.founding100_policies(policy_version),
  terms_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  approved_by UUID NOT NULL,
  consumed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.founding100_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.founding100_campaigns(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  environment TEXT NOT NULL CHECK (environment IN ('staging', 'production')),
  business_id UUID NOT NULL,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  approval_id UUID NOT NULL REFERENCES public.founding100_offer_approvals(id) ON DELETE RESTRICT,
  terms_hash TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('single_platform', 'starter', 'growth', 'pro')),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')),
  selected_platform TEXT CHECK (selected_platform IN ('whatsapp', 'instagram', 'messenger', 'email', 'web_chat')),
  discount_bps INTEGER NOT NULL CHECK (discount_bps >= 0 AND discount_bps <= 2000),
  duration_type TEXT NOT NULL CHECK (duration_type IN ('repeating', 'once')),
  duration_months INTEGER,
  policy_version TEXT NOT NULL REFERENCES public.founding100_policies(policy_version),
  state TEXT NOT NULL DEFAULT 'reserved' CHECK (
    state IN ('reserved', 'checkout_created', 'redeemed', 'expired', 'revoked', 'failed', 'reconciliation_required')
  ),
  hold_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ NOT NULL,
  creem_discount_code TEXT,
  creem_checkout_id TEXT,
  creem_order_id TEXT,
  creem_subscription_id TEXT,
  paid_amount_minor BIGINT,
  currency TEXT NOT NULL DEFAULT 'USD',
  paid_at TIMESTAMPTZ,
  reconciliation_note TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Strict capacity guarantees: 1 active hold per business per campaign; 1 redemption per business per campaign
CREATE UNIQUE INDEX IF NOT EXISTS uq_f100_active_hold_business
  ON public.founding100_offers(campaign_id, business_id)
  WHERE hold_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_f100_redeemed_business
  ON public.founding100_offers(campaign_id, business_id)
  WHERE state = 'redeemed';

CREATE UNIQUE INDEX IF NOT EXISTS uq_f100_offer_approval
  ON public.founding100_offers(approval_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_f100_order_env
  ON public.founding100_offers(environment, creem_order_id)
  WHERE creem_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.founding100_checkout_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES public.founding100_offers(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  environment TEXT NOT NULL CHECK (environment IN ('staging', 'production')),
  request_id TEXT NOT NULL UNIQUE,
  creem_product_id TEXT NOT NULL,
  creem_discount_code TEXT,
  creem_checkout_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'session_created', 'completed', 'expired', 'failed', 'reconciliation_required')),
  error_message TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.founding100_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  offer_id UUID NOT NULL REFERENCES public.founding100_offers(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL CHECK (job_type IN ('create_creem_discount', 'reconcile_checkout', 'revoke_provider_session')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_error TEXT,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.founding100_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  environment TEXT NOT NULL CHECK (environment IN ('staging', 'production')),
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'processed', 'failed', 'quarantined')),
  payload_digest TEXT NOT NULL,
  provider_event_at TIMESTAMPTZ,
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  processed_at TIMESTAMPTZ,
  UNIQUE (environment, event_id)
);

ALTER TABLE public.founding100_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.founding100_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.founding100_offer_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.founding100_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.founding100_checkout_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.founding100_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.founding100_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS f100_policies_read ON public.founding100_policies;
CREATE POLICY f100_policies_read ON public.founding100_policies FOR SELECT TO authenticated, service_role USING (true);
DROP POLICY IF EXISTS f100_campaigns_read ON public.founding100_campaigns;
CREATE POLICY f100_campaigns_read ON public.founding100_campaigns FOR SELECT TO authenticated, service_role USING (true);
DROP POLICY IF EXISTS f100_approvals_service ON public.founding100_offer_approvals;
CREATE POLICY f100_approvals_service ON public.founding100_offer_approvals FOR ALL TO service_role USING ((SELECT auth.role()) = 'service_role') WITH CHECK ((SELECT auth.role()) = 'service_role');
DROP POLICY IF EXISTS f100_offers_service ON public.founding100_offers;
CREATE POLICY f100_offers_service ON public.founding100_offers FOR ALL TO service_role USING ((SELECT auth.role()) = 'service_role') WITH CHECK ((SELECT auth.role()) = 'service_role');
DROP POLICY IF EXISTS f100_attempts_service ON public.founding100_checkout_attempts;
CREATE POLICY f100_attempts_service ON public.founding100_checkout_attempts FOR ALL TO service_role USING ((SELECT auth.role()) = 'service_role') WITH CHECK ((SELECT auth.role()) = 'service_role');
DROP POLICY IF EXISTS f100_outbox_service ON public.founding100_outbox;
CREATE POLICY f100_outbox_service ON public.founding100_outbox FOR ALL TO service_role USING ((SELECT auth.role()) = 'service_role') WITH CHECK ((SELECT auth.role()) = 'service_role');
DROP POLICY IF EXISTS f100_webhooks_service ON public.founding100_webhook_events;
CREATE POLICY f100_webhooks_service ON public.founding100_webhook_events FOR ALL TO service_role USING ((SELECT auth.role()) = 'service_role') WITH CHECK ((SELECT auth.role()) = 'service_role');

REVOKE ALL ON public.founding100_offer_approvals, public.founding100_offers, public.founding100_checkout_attempts, public.founding100_outbox, public.founding100_webhook_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.founding100_policies, public.founding100_campaigns, public.founding100_offer_approvals, public.founding100_offers, public.founding100_checkout_attempts, public.founding100_outbox, public.founding100_webhook_events TO service_role;

-- ------------------------------------------------------------------------------
-- 5. ATOMIC FOUNDING 100 CAPACITY RESERVATION & REDEMPTION RPCS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reserve_founding100_offer(
  p_campaign_id UUID,
  p_organization_id UUID,
  p_approval_id UUID,
  p_actor_id UUID,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS TABLE(outcome TEXT, offer_id UUID, code TEXT)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign public.founding100_campaigns%ROWTYPE;
  v_approval public.founding100_offer_approvals%ROWTYPE;
  v_offer_id UUID;
BEGIN
  SELECT * INTO v_campaign
  FROM public.founding100_campaigns
  WHERE id = p_campaign_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'error', NULL::UUID, 'CAMPAIGN_NOT_FOUND';
    RETURN;
  END IF;

  IF v_campaign.kill_switch_engaged OR v_campaign.state <> 'active' OR p_now < v_campaign.starts_at OR p_now >= v_campaign.ends_at THEN
    RETURN QUERY SELECT 'error', NULL::UUID, 'PHASE_LOCKED';
    RETURN;
  END IF;

  SELECT * INTO v_approval
  FROM public.founding100_offer_approvals
  WHERE id = p_approval_id
    AND campaign_id = p_campaign_id
    AND organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'error', NULL::UUID, 'APPROVAL_NOT_FOUND';
    RETURN;
  END IF;

  IF v_approval.revoked_at IS NOT NULL OR v_approval.consumed_at IS NOT NULL OR p_now >= v_approval.expires_at THEN
    RETURN QUERY SELECT 'error', NULL::UUID, 'APPROVAL_INVALID_OR_EXPIRED';
    RETURN;
  END IF;

  IF v_approval.policy_version <> v_campaign.policy_version THEN
    RETURN QUERY SELECT 'error', NULL::UUID, 'POLICY_VERSION_MISMATCH';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.founding100_offers o
    WHERE o.campaign_id = p_campaign_id AND o.business_id = v_approval.business_id AND (o.hold_active = true OR o.state = 'redeemed')
  ) THEN
    RETURN QUERY SELECT 'error', NULL::UUID, 'BUSINESS_ALREADY_HAS_CLAIM';
    RETURN;
  END IF;

  IF (v_campaign.committed_count + v_campaign.reserved_count) >= v_campaign.total_slots THEN
    RETURN QUERY SELECT 'error', NULL::UUID, 'CAPACITY_FULL';
    RETURN;
  END IF;

  UPDATE public.founding100_offer_approvals
  SET consumed_at = p_now
  WHERE id = v_approval.id;

  UPDATE public.founding100_campaigns
  SET reserved_count = reserved_count + 1,
      updated_at = p_now
  WHERE id = p_campaign_id;

  INSERT INTO public.founding100_offers (
    campaign_id, organization_id, environment, business_id, lead_id, approval_id,
    terms_hash, tier, billing_cycle, selected_platform, discount_bps,
    duration_type, duration_months, policy_version, state, hold_active,
    expires_at, created_by
  ) VALUES (
    p_campaign_id, p_organization_id, v_campaign.environment, v_approval.business_id,
    v_approval.lead_id, v_approval.id, v_approval.terms_hash, v_approval.tier,
    v_approval.billing_cycle, v_approval.selected_platform, v_approval.discount_bps,
    CASE WHEN v_approval.billing_cycle = 'monthly' THEN 'repeating' ELSE 'once' END,
    CASE WHEN v_approval.billing_cycle = 'monthly' THEN 6 ELSE NULL END,
    v_approval.policy_version, 'reserved', true, v_approval.expires_at, p_actor_id
  )
  RETURNING id INTO v_offer_id;

  INSERT INTO public.founding100_outbox (organization_id, offer_id, job_type, payload)
  VALUES (p_organization_id, v_offer_id, 'create_creem_discount', jsonb_build_object('discount_bps', v_approval.discount_bps));

  RETURN QUERY SELECT 'reserved', v_offer_id, 'RESERVED';
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_founding100_offer(
  p_offer_id UUID,
  p_environment TEXT,
  p_order_id TEXT,
  p_subscription_id TEXT,
  p_paid_amount_minor BIGINT,
  p_currency TEXT,
  p_paid_at TIMESTAMPTZ
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_offer public.founding100_offers%ROWTYPE;
  v_campaign public.founding100_campaigns%ROWTYPE;
BEGIN
  SELECT * INTO v_offer FROM public.founding100_offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'missing';
  END IF;

  IF v_offer.state = 'redeemed' AND v_offer.creem_order_id = p_order_id THEN
    RETURN 'duplicate';
  END IF;

  IF v_offer.environment <> p_environment OR v_offer.currency <> upper(p_currency) THEN
    UPDATE public.founding100_offers
    SET state = 'reconciliation_required',
        reconciliation_note = 'Environment or currency mismatch on webhook redemption',
        updated_at = clock_timestamp()
    WHERE id = p_offer_id;
    RETURN 'reconciliation_required';
  END IF;

  SELECT * INTO v_campaign FROM public.founding100_campaigns WHERE id = v_offer.campaign_id FOR UPDATE;

  IF v_offer.state IN ('revoked', 'expired', 'failed') OR p_paid_at < v_campaign.starts_at OR p_paid_at >= v_campaign.ends_at THEN
    UPDATE public.founding100_offers
    SET state = 'reconciliation_required',
        reconciliation_note = 'Late or revoked offer payment requires founder review',
        creem_order_id = COALESCE(creem_order_id, p_order_id),
        creem_subscription_id = COALESCE(creem_subscription_id, p_subscription_id),
        paid_amount_minor = p_paid_amount_minor,
        paid_at = p_paid_at,
        updated_at = clock_timestamp()
    WHERE id = p_offer_id;
    RETURN 'reconciliation_required';
  END IF;

  IF v_offer.hold_active THEN
    UPDATE public.founding100_campaigns
    SET reserved_count = GREATEST(0, reserved_count - 1),
        committed_count = committed_count + 1,
        updated_at = clock_timestamp()
    WHERE id = v_campaign.id;
  ELSE
    IF (v_campaign.committed_count + v_campaign.reserved_count) >= v_campaign.total_slots THEN
      RETURN 'capacity_full';
    END IF;
    UPDATE public.founding100_campaigns
    SET committed_count = committed_count + 1,
        updated_at = clock_timestamp()
    WHERE id = v_campaign.id;
  END IF;

  UPDATE public.founding100_offers
  SET state = 'redeemed',
      hold_active = false,
      creem_order_id = p_order_id,
      creem_subscription_id = p_subscription_id,
      paid_amount_minor = p_paid_amount_minor,
      paid_at = p_paid_at,
      updated_at = clock_timestamp()
  WHERE id = p_offer_id;

  RETURN 'redeemed';
END;
$$;

CREATE OR REPLACE FUNCTION public.release_founding100_offer(
  p_offer_id UUID,
  p_target_state TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_offer public.founding100_offers%ROWTYPE;
BEGIN
  IF p_target_state NOT IN ('revoked', 'expired', 'failed', 'reconciliation_required') THEN
    RETURN 'invalid_state';
  END IF;

  SELECT * INTO v_offer FROM public.founding100_offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'missing';
  END IF;

  IF v_offer.state = 'redeemed' THEN
    RETURN 'already_redeemed';
  END IF;

  IF p_target_state = 'reconciliation_required' THEN
    UPDATE public.founding100_offers
    SET state = 'reconciliation_required',
        reconciliation_note = COALESCE(p_note, reconciliation_note),
        updated_at = clock_timestamp()
    WHERE id = p_offer_id;
    RETURN 'quarantined';
  END IF;

  IF v_offer.hold_active THEN
    UPDATE public.founding100_campaigns
    SET reserved_count = GREATEST(0, reserved_count - 1),
        updated_at = clock_timestamp()
    WHERE id = v_offer.campaign_id;
  END IF;

  UPDATE public.founding100_offers
  SET state = p_target_state,
      hold_active = false,
      reconciliation_note = COALESCE(p_note, reconciliation_note),
      updated_at = clock_timestamp()
  WHERE id = p_offer_id;

  RETURN 'released';
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_founding100_offer(UUID, UUID, UUID, UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.redeem_founding100_offer(UUID, TEXT, TEXT, TEXT, BIGINT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_founding100_offer(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_founding100_offer(UUID, UUID, UUID, UUID, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_founding100_offer(UUID, TEXT, TEXT, TEXT, BIGINT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_founding100_offer(UUID, TEXT, TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- 6. SCOPED MCP OAUTH CLIENTS & SHORT-LIVED WORKSPACE TOKENS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sales_oauth_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id TEXT NOT NULL UNIQUE,
  client_name TEXT NOT NULL,
  redirect_uris TEXT[] NOT NULL,
  resource_uri TEXT NOT NULL,
  allowed_scopes TEXT[] NOT NULL,
  pkce_required BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.sales_oauth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES public.sales_oauth_clients(client_id) ON DELETE CASCADE,
  resource_uri TEXT NOT NULL,
  scopes TEXT[] NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.sales_oauth_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_oauth_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_oauth_clients_service ON public.sales_oauth_clients;
CREATE POLICY sales_oauth_clients_service ON public.sales_oauth_clients FOR ALL TO service_role USING ((SELECT auth.role()) = 'service_role') WITH CHECK ((SELECT auth.role()) = 'service_role');
DROP POLICY IF EXISTS sales_oauth_tokens_service ON public.sales_oauth_tokens;
CREATE POLICY sales_oauth_tokens_service ON public.sales_oauth_tokens FOR ALL TO service_role USING ((SELECT auth.role()) = 'service_role') WITH CHECK ((SELECT auth.role()) = 'service_role');
REVOKE ALL ON public.sales_oauth_clients, public.sales_oauth_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.sales_oauth_clients, public.sales_oauth_tokens TO service_role;
