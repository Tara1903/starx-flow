-- StarX Flow Phase 3 — StarX Autopilot & Unified Tool Gateway (Core Schema)
-- Category A: Strictly additive, RLS enabled on every table, service_role only.
-- Reuses canonical existing tables: organizations, profiles, agents, sxie_memories,
-- sxie_action_executions, sxie_execution_plans, workspace_insights, workspace_event_outbox,
-- platform_audit_logs, platform_config_entries, feature_flags, platform_prompt_definitions.

-- 1. Hierarchical Autonomy & Governance Policies (9 Scopes, Levels 1-5)
CREATE TABLE IF NOT EXISTS public.autopilot_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_level TEXT NOT NULL CHECK (scope_level IN (
    'platform', 'organization', 'workspace', 'department',
    'role', 'agent', 'objective', 'capability', 'action'
  )),
  scope_ref TEXT NOT NULL DEFAULT 'global',
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  max_autonomy_level INT NOT NULL DEFAULT 2 CHECK (max_autonomy_level BETWEEN 1 AND 5),
  allowed_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  prohibited_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  approval_thresholds_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  financial_limit_cents BIGINT CHECK (financial_limit_cents IS NULL OR financial_limit_cents >= 0),
  budget_credits_monthly INT CHECK (budget_credits_monthly IS NULL OR budget_credits_monthly >= 0),
  operating_hours_json JSONB,
  communication_restrictions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  retry_limit INT NOT NULL DEFAULT 3 CHECK (retry_limit BETWEEN 0 AND 10),
  emergency_paused BOOLEAN NOT NULL DEFAULT false,
  is_explicit_deny BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'paused', 'revoked', 'expired')),
  version INT NOT NULL DEFAULT 1,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scope_level, scope_ref, name)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_policies_lookup
  ON public.autopilot_policies (organization_id, scope_level, status)
  WHERE status = 'active';

-- 2. Conversations & Messages (Shared Customer & Command Runtime)
CREATE TABLE IF NOT EXISTS public.autopilot_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Autopilot Conversation' CHECK (char_length(title) BETWEEN 1 AND 180),
  context_route TEXT,
  context_resource_type TEXT,
  context_resource_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((domain_scope = 'platform') OR (organization_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_autopilot_convs_owner
  ON public.autopilot_conversations (owner_user_id, domain_scope, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.autopilot_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.autopilot_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL CHECK (char_length(content) <= 24000),
  citations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  cards_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  provider TEXT,
  model TEXT,
  streaming_mode TEXT CHECK (streaming_mode IS NULL OR streaming_mode IN ('live_sse', 'simulated', 'deterministic')),
  correlation_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_autopilot_msgs_conv
  ON public.autopilot_messages (conversation_id, created_at ASC);

-- 3. Persistent Objectives & Observations (Level 5 Goal Tracking)
CREATE TABLE IF NOT EXISTS public.autopilot_objectives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  template_key TEXT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 140),
  natural_goal TEXT NOT NULL CHECK (char_length(natural_goal) <= 2000),
  structured_goal_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  metric_key TEXT NOT NULL,
  baseline_value NUMERIC,
  target_value NUMERIC NOT NULL,
  current_value NUMERIC,
  unit TEXT NOT NULL DEFAULT 'count',
  direction TEXT NOT NULL DEFAULT 'decrease' CHECK (direction IN ('increase', 'decrease', 'maintain')),
  monitoring_interval_minutes INT NOT NULL DEFAULT 60 CHECK (monitoring_interval_minutes BETWEEN 15 AND 10080),
  allowed_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  prohibited_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  autonomy_level INT NOT NULL DEFAULT 2 CHECK (autonomy_level BETWEEN 1 AND 5),
  budget_credits INT NOT NULL DEFAULT 50 CHECK (budget_credits >= 0),
  credits_used INT NOT NULL DEFAULT 0 CHECK (credits_used >= 0),
  execution_limit INT NOT NULL DEFAULT 20 CHECK (execution_limit >= 0),
  executions_used INT NOT NULL DEFAULT 0 CHECK (executions_used >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'active', 'monitoring', 'at_risk', 'corrective_proposed',
    'corrective_running', 'paused', 'achieved', 'failed', 'cancelled', 'expired'
  )),
  escalation_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  completion_condition TEXT,
  deadline_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  last_evaluated_at TIMESTAMPTZ,
  achieved_at TIMESTAMPTZ,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((domain_scope = 'platform') OR (organization_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_autopilot_objectives_active
  ON public.autopilot_objectives (domain_scope, organization_id, status)
  WHERE status IN ('active', 'monitoring', 'at_risk', 'corrective_proposed', 'corrective_running');

CREATE TABLE IF NOT EXISTS public.autopilot_objective_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  objective_id UUID NOT NULL REFERENCES public.autopilot_objectives(id) ON DELETE CASCADE,
  observed_value NUMERIC,
  data_completeness NUMERIC NOT NULL DEFAULT 1 CHECK (data_completeness BETWEEN 0 AND 1),
  status_snapshot TEXT NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_ref TEXT,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_autopilot_obj_obs_time
  ON public.autopilot_objective_observations (objective_id, observed_at DESC);

-- 4. Durable Plans, Executions, Steps & Replayable Events (20-State Machine)
CREATE TABLE IF NOT EXISTS public.autopilot_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.autopilot_conversations(id) ON DELETE SET NULL,
  objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  objective_summary TEXT NOT NULL,
  constraints_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  assumptions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  clarifications_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  risk_class TEXT NOT NULL DEFAULT 'class_a_read' CHECK (risk_class IN ('class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited')),
  estimated_credits INT NOT NULL DEFAULT 0,
  completion_criteria TEXT,
  plan_version INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'validating', 'awaiting_clarification', 'awaiting_approval',
    'approved', 'queued', 'running', 'completed', 'failed', 'cancelled', 'expired'
  )),
  correlation_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.autopilot_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES public.autopilot_plans(id) ON DELETE SET NULL,
  objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL DEFAULT 'human' CHECK (actor_type IN ('human', 'autopilot_role', 'proactive_engine', 'self_healing', 'cron', 'system')),
  capability_id TEXT NOT NULL,
  capability_version TEXT NOT NULL DEFAULT '1.0.0',
  idempotency_key TEXT NOT NULL,
  input_digest TEXT NOT NULL,
  input_redacted_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_redacted_json JSONB,
  verification_json JSONB,
  result_status TEXT,
  state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN (
    'draft', 'validating', 'awaiting_clarification', 'awaiting_approval', 'approved',
    'queued', 'running', 'waiting_dependency', 'waiting_schedule', 'verifying',
    'retry_scheduled', 'paused', 'partially_completed', 'recovery_required',
    'unknown_external_outcome', 'completed', 'failed', 'cancelled', 'expired'
  )),
  risk_class TEXT NOT NULL DEFAULT 'class_a_read' CHECK (risk_class IN ('class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited')),
  policy_version INT NOT NULL DEFAULT 1,
  approval_id UUID,
  lease_owner TEXT,
  lease_token TEXT,
  lease_expires_at TIMESTAMPTZ,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  next_retry_at TIMESTAMPTZ,
  trigger_depth INT NOT NULL DEFAULT 0 CHECK (trigger_depth BETWEEN 0 AND 3),
  correlation_id TEXT NOT NULL,
  error_code TEXT,
  error_message TEXT,
  external_ref TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (domain_scope, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_execs_state
  ON public.autopilot_executions (domain_scope, organization_id, state, created_at DESC);

CREATE TABLE IF NOT EXISTS public.autopilot_execution_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id UUID NOT NULL REFERENCES public.autopilot_executions(id) ON DELETE CASCADE,
  step_id TEXT,
  event_type TEXT NOT NULL,
  from_state TEXT,
  to_state TEXT,
  summary TEXT NOT NULL,
  evidence_redacted_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_autopilot_exec_events
  ON public.autopilot_execution_events (execution_id, created_at ASC);

-- 5. Cryptographically Bound Approvals
CREATE TABLE IF NOT EXISTS public.autopilot_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES public.autopilot_plans(id) ON DELETE SET NULL,
  requested_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  requested_by_actor_type TEXT NOT NULL DEFAULT 'autopilot_role',
  capability_id TEXT NOT NULL,
  resource_scope TEXT NOT NULL,
  input_digest TEXT NOT NULL,
  plan_version INT NOT NULL DEFAULT 1,
  policy_version INT NOT NULL DEFAULT 1,
  estimated_credits INT NOT NULL DEFAULT 0,
  estimated_cost_cents BIGINT NOT NULL DEFAULT 0,
  risk_class TEXT NOT NULL CHECK (risk_class IN ('class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited')),
  requires_independent_approver BOOLEAN NOT NULL DEFAULT false,
  reason TEXT NOT NULL,
  expected_effects_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  reversible BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'changes_requested', 'expired', 'consumed', 'revoked')),
  reviewed_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by_actor_type TEXT,
  review_note TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  reviewed_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_autopilot_approvals_pending
  ON public.autopilot_approvals (domain_scope, organization_id, status, expires_at);

-- 6. Level 5 Proactive Detections & Suppression Policies
CREATE TABLE IF NOT EXISTS public.autopilot_detection_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  detector_key TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  threshold_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cooldown_minutes INT NOT NULL DEFAULT 60 CHECK (cooldown_minutes BETWEEN 5 AND 10080),
  max_investigations_per_day INT NOT NULL DEFAULT 10 CHECK (max_investigations_per_day BETWEEN 1 AND 200),
  max_recovery_attempts INT NOT NULL DEFAULT 2 CHECK (max_recovery_attempts BETWEEN 0 AND 10),
  auto_remediate BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (domain_scope, organization_id, detector_key)
);

CREATE TABLE IF NOT EXISTS public.autopilot_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL,
  detector_key TEXT NOT NULL,
  dedupe_key TEXT NOT NULL,
  source_event TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
  confidence NUMERIC NOT NULL DEFAULT 0.9 CHECK (confidence BETWEEN 0 AND 1),
  urgency TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('low', 'normal', 'high', 'immediate')),
  title TEXT NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  recommended_capability_id TEXT,
  recommended_action_summary TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'action_proposed', 'recovering', 'suppressed', 'resolved', 'dismissed')),
  occurrence_count INT NOT NULL DEFAULT 1,
  recovery_attempts INT NOT NULL DEFAULT 0,
  cooldown_until TIMESTAMPTZ,
  first_observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  UNIQUE (domain_scope, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_detections_open
  ON public.autopilot_detections (domain_scope, organization_id, status, severity);

-- 7. Bounded Self-Healing Recovery Records
CREATE TABLE IF NOT EXISTS public.autopilot_recovery_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  detection_id UUID REFERENCES public.autopilot_detections(id) ON DELETE SET NULL,
  execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE SET NULL,
  recovery_category TEXT NOT NULL,
  trigger_evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  action_taken TEXT NOT NULL,
  attempt_number INT NOT NULL DEFAULT 1,
  outcome TEXT NOT NULL CHECK (outcome IN ('succeeded_verified', 'failed', 'skipped_cooldown', 'skipped_limit', 'escalated_human')),
  verification_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Specialized Internal AI Role Profiles (Extends Fleet — zero competing runtime)
CREATE TABLE IF NOT EXISTS public.autopilot_role_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  description TEXT,
  responsibilities TEXT,
  instructions TEXT,
  communication_style TEXT DEFAULT 'professional',
  industry_template_key TEXT,
  allowed_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  prohibited_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  autonomy_level INT NOT NULL DEFAULT 2 CHECK (autonomy_level BETWEEN 1 AND 5),
  operating_hours_json JSONB,
  budget_credits_monthly INT NOT NULL DEFAULT 100 CHECK (budget_credits_monthly >= 0),
  status TEXT NOT NULL DEFAULT 'paused' CHECK (status IN ('active', 'paused', 'revoked')),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, role_key)
);

-- 9. Atomic Budget Reservations & 9-Category Usage Attribution
-- Strictly separates usage measurement from customer billing (preserves flat 1 credit/turn).
CREATE TABLE IF NOT EXISTS public.autopilot_budget_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL,
  execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  usage_category TEXT NOT NULL CHECK (usage_category IN (
    'interactive_turn', 'planning_inference', 'tool_execution', 'scheduled_inference',
    'proactive_investigation', 'objective_monitoring', 'recovery_execution',
    'evaluation', 'internal_platform'
  )),
  reserved_credits INT NOT NULL DEFAULT 0 CHECK (reserved_credits >= 0),
  settled_credits INT NOT NULL DEFAULT 0 CHECK (settled_credits >= 0),
  reserved_tokens INT NOT NULL DEFAULT 0 CHECK (reserved_tokens >= 0),
  settled_tokens INT NOT NULL DEFAULT 0 CHECK (settled_tokens >= 0),
  billable_to_customer BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'settled', 'released', 'expired', 'unknown_settlement')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.autopilot_usage_attribution (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL,
  execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE SET NULL,
  reservation_id UUID REFERENCES public.autopilot_budget_reservations(id) ON DELETE SET NULL,
  usage_category TEXT NOT NULL,
  capability_id TEXT,
  provider TEXT,
  model TEXT,
  prompt_tokens INT NOT NULL DEFAULT 0,
  completion_tokens INT NOT NULL DEFAULT 0,
  credits_measured NUMERIC(10, 4) NOT NULL DEFAULT 0,
  billable_to_customer BOOLEAN NOT NULL DEFAULT false,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed safe default platform-level policy (Level 2 Copilot default for new workspaces; explicit opt-in for 4/5)
INSERT INTO public.autopilot_policies (scope_level, scope_ref, name, max_autonomy_level, status, approval_thresholds_json)
VALUES
  ('platform', 'global', 'default_platform_ceiling', 5, 'active', '{"require_approval_for_class_c":true,"block_class_d":true}'::jsonb),
  ('platform', 'new_organization_default', 'safe_customer_default', 2, 'active', '{"require_explicit_activation_above_level":2}'::jsonb)
ON CONFLICT (scope_level, scope_ref, name) DO NOTHING;

-- Category A Security: explicit RLS ON + zero PUBLIC/anon/authenticated privileges on all 15 tables
ALTER TABLE public.autopilot_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_policies FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_policies TO service_role;

ALTER TABLE public.autopilot_conversations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_conversations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_conversations TO service_role;

ALTER TABLE public.autopilot_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_messages FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_messages TO service_role;

ALTER TABLE public.autopilot_objectives ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_objectives FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_objectives TO service_role;

ALTER TABLE public.autopilot_objective_observations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_objective_observations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_objective_observations TO service_role;

ALTER TABLE public.autopilot_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_plans FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_plans TO service_role;

ALTER TABLE public.autopilot_executions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_executions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_executions TO service_role;

ALTER TABLE public.autopilot_execution_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_execution_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_execution_events TO service_role;

ALTER TABLE public.autopilot_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_approvals FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_approvals TO service_role;

ALTER TABLE public.autopilot_detection_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_detection_policies FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_detection_policies TO service_role;

ALTER TABLE public.autopilot_detections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_detections FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_detections TO service_role;

ALTER TABLE public.autopilot_recovery_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_recovery_records FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_recovery_records TO service_role;

ALTER TABLE public.autopilot_role_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_role_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_role_profiles TO service_role;

ALTER TABLE public.autopilot_budget_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_budget_reservations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_budget_reservations TO service_role;

ALTER TABLE public.autopilot_usage_attribution ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_usage_attribution FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_usage_attribution TO service_role;
