-- ==============================================================================
-- STARX AGENTIC WORKFORCE V1 — MIGRATION 1: CORE REGISTRY, VERSIONS & GRANTS
-- Version: 20261222010000 (strictly additive; backward-compatible with Phase 1-3)
-- Preserves all existing public.agents rows, triggers, RLS, and Fleet contracts.
-- Implements D-05 grandfathering ONLY for existing verified core agents.
-- ==============================================================================

-- 1. Additive Workforce columns on canonical public.agents (single agent identity)
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS domain_scope TEXT NOT NULL DEFAULT 'workspace'
    CHECK (domain_scope IN ('workspace', 'platform')),
  ADD COLUMN IF NOT EXISTS department_key TEXT,
  ADD COLUMN IF NOT EXISTS team_key TEXT,
  ADD COLUMN IF NOT EXISTS template_key TEXT,
  ADD COLUMN IF NOT EXISTS lifecycle_state TEXT NOT NULL DEFAULT 'active'
    CHECK (lifecycle_state IN (
      'draft', 'validation', 'testing', 'approval', 'activation',
      'running', 'paused', 'suspended', 'degraded', 'archived', 'version_replacement', 'active'
    )),
  ADD COLUMN IF NOT EXISTS active_version_id UUID,
  ADD COLUMN IF NOT EXISTS autonomy_level SMALLINT NOT NULL DEFAULT 2
    CHECK (autonomy_level BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS communication_style TEXT,
  ADD COLUMN IF NOT EXISTS business_objectives_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS knowledge_sources_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS connected_app_keys TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS allowed_tools TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS prohibited_actions TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS working_hours_json JSONB,
  ADD COLUMN IF NOT EXISTS trigger_conditions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS escalation_user_ids UUID[] NOT NULL DEFAULT ARRAY[]::uuid[],
  ADD COLUMN IF NOT EXISTS memory_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS execution_limits_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS budget_limits_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS quality_criteria_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS completion_criteria TEXT,
  ADD COLUMN IF NOT EXISTS recovery_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_legacy_core_grandfathered BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_custom_billable_slot BOOLEAN NOT NULL DEFAULT true;

-- Grandfather ONLY pre-existing verified core legacy agents (receptionist, appointment, sales, support)
-- Never allow newly created agents to claim legacy core exemption.
UPDATE public.agents
SET
  is_legacy_core_grandfathered = true,
  is_custom_billable_slot = false,
  lifecycle_state = CASE WHEN is_active AND NOT fleet_paused THEN 'active' ELSE 'paused' END
WHERE organization_id IS NOT NULL
  AND role IN ('receptionist', 'appointment', 'sales', 'support')
  AND is_legacy_core_grandfathered = false
  AND active_version_id IS NULL;

-- Ensure any remaining pre-existing non-core agents retain accurate state without inflating new billing
UPDATE public.agents
SET
  lifecycle_state = CASE WHEN is_active AND NOT fleet_paused THEN 'active' ELSE 'paused' END
WHERE lifecycle_state = 'active' AND (NOT is_active OR fleet_paused);

CREATE INDEX IF NOT EXISTS idx_agents_workforce_scope_state
  ON public.agents (domain_scope, organization_id, lifecycle_state);

CREATE INDEX IF NOT EXISTS idx_agents_workforce_slot_count
  ON public.agents (organization_id, is_custom_billable_slot, lifecycle_state)
  WHERE domain_scope = 'workspace' AND lifecycle_state <> 'archived';

-- Protect Workforce governance & billing-slot columns from direct PostgREST client writes
CREATE OR REPLACE FUNCTION public.protect_workforce_config()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.domain_scope <> 'workspace'
        OR NEW.is_legacy_core_grandfathered = true
        OR NEW.is_custom_billable_slot = false
        OR NEW.active_version_id IS NOT NULL
        OR NEW.autonomy_level > 2
        OR NEW.lifecycle_state NOT IN ('draft', 'active') THEN
        RAISE insufficient_privilege USING MESSAGE = 'Workforce governance fields require the server API';
      END IF;
    ELSIF (
      NEW.domain_scope,
      NEW.is_legacy_core_grandfathered,
      NEW.is_custom_billable_slot,
      NEW.active_version_id,
      NEW.autonomy_level,
      NEW.lifecycle_state,
      NEW.prohibited_actions,
      NEW.allowed_tools
    ) IS DISTINCT FROM (
      OLD.domain_scope,
      OLD.is_legacy_core_grandfathered,
      OLD.is_custom_billable_slot,
      OLD.active_version_id,
      OLD.autonomy_level,
      OLD.lifecycle_state,
      OLD.prohibited_actions,
      OLD.allowed_tools
    ) THEN
      RAISE insufficient_privilege USING MESSAGE = 'Workforce governance fields require the server API';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_workforce_config ON public.agents;
CREATE TRIGGER protect_workforce_config
  BEFORE INSERT OR UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.protect_workforce_config();

-- 2. Immutable Agent Version Snapshots (full revision history, diff, rollback & reauth)
CREATE TABLE IF NOT EXISTS public.workforce_agent_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  version_num INT NOT NULL CHECK (version_num >= 1),
  lifecycle_state TEXT NOT NULL DEFAULT 'draft'
    CHECK (lifecycle_state IN (
      'draft', 'validation', 'testing', 'approval', 'activation',
      'running', 'paused', 'suspended', 'degraded', 'archived', 'version_replacement', 'active'
    )),
  snapshot_json JSONB NOT NULL,
  config_digest TEXT NOT NULL,
  diff_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  change_note TEXT,
  requires_reauth BOOLEAN NOT NULL DEFAULT false,
  reauth_reason TEXT,
  validation_result_json JSONB,
  test_result_json JSONB,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (agent_id, version_num),
  CHECK ((domain_scope = 'platform' AND organization_id IS NULL) OR (domain_scope = 'workspace' AND organization_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_wf_agent_versions_agent
  ON public.workforce_agent_versions (agent_id, version_num DESC);

CREATE INDEX IF NOT EXISTS idx_wf_agent_versions_org
  ON public.workforce_agent_versions (organization_id, created_at DESC)
  WHERE organization_id IS NOT NULL;

-- 3. Per-Agent External Connection & Scope Grants (never wildcard; independently enforced)
CREATE TABLE IF NOT EXISTS public.workforce_connection_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  agent_version_id UUID REFERENCES public.workforce_agent_versions(id) ON DELETE SET NULL,
  connection_kind TEXT NOT NULL CHECK (connection_kind IN ('legacy_connected_account', 'workforce_external_connection')),
  connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE CASCADE,
  external_connection_id UUID, -- FK added in 20261222020000_workforce_v1_connections_and_mcp.sql
  allowed_operations TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  denied_operations TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  allowed_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  max_risk_class TEXT NOT NULL DEFAULT 'class_a_read'
    CHECK (max_risk_class IN ('class_a_read', 'class_b_draft', 'class_c_approval')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'revoked')),
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (
    (connection_kind = 'legacy_connected_account' AND connected_account_id IS NOT NULL AND external_connection_id IS NULL)
    OR (connection_kind = 'workforce_external_connection' AND external_connection_id IS NOT NULL AND connected_account_id IS NULL)
  ),
  CHECK ((domain_scope = 'platform' AND organization_id IS NULL) OR (domain_scope = 'workspace' AND organization_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_wf_conn_grants_agent
  ON public.workforce_connection_grants (agent_id, status);

CREATE INDEX IF NOT EXISTS idx_wf_conn_grants_org
  ON public.workforce_connection_grants (organization_id, status)
  WHERE organization_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_wf_conn_grants_legacy
  ON public.workforce_connection_grants (agent_id, connected_account_id)
  WHERE connected_account_id IS NOT NULL;

-- 4. Unified Multi-Level Workforce Pause / Revocation Controls
-- Supplements fleet_emergency_stops & autopilot_policies with team/agent/objective/connection pauses.
CREATE TABLE IF NOT EXISTS public.workforce_paused_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  scope_kind TEXT NOT NULL CHECK (scope_kind IN ('global', 'organization', 'workspace', 'department', 'team', 'agent', 'objective', 'connection')),
  scope_ref TEXT NOT NULL,
  reason TEXT,
  paused_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  paused_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  resumed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resumed_at TIMESTAMPTZ,
  UNIQUE (domain_scope, scope_kind, scope_ref)
);

CREATE INDEX IF NOT EXISTS idx_wf_paused_scopes_active
  ON public.workforce_paused_scopes (domain_scope, organization_id, scope_kind, scope_ref)
  WHERE resumed_at IS NULL;

-- 5. RLS & Strict Privilege Boundaries
ALTER TABLE public.workforce_agent_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_connection_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_paused_scopes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.workforce_agent_versions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_connection_grants FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_paused_scopes FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.workforce_agent_versions TO authenticated;
GRANT SELECT ON public.workforce_connection_grants TO authenticated;
GRANT SELECT ON public.workforce_paused_scopes TO authenticated;

GRANT ALL ON public.workforce_agent_versions TO service_role;
GRANT ALL ON public.workforce_connection_grants TO service_role;
GRANT ALL ON public.workforce_paused_scopes TO service_role;

DROP POLICY IF EXISTS wf_versions_org_read ON public.workforce_agent_versions;
CREATE POLICY wf_versions_org_read ON public.workforce_agent_versions
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS wf_grants_org_read ON public.workforce_connection_grants;
CREATE POLICY wf_grants_org_read ON public.workforce_connection_grants
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS wf_paused_org_read ON public.workforce_paused_scopes;
CREATE POLICY wf_paused_org_read ON public.workforce_paused_scopes
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

-- 6. Atomic D-05 Provisioning RPC (prevents concurrent agent limit bypass & forged legacy flags)
CREATE OR REPLACE FUNCTION public.provision_workforce_agent_atomic(
  p_domain_scope text,
  p_organization_id uuid,
  p_user_id uuid,
  p_expected_plan text,
  p_custom_agent_limit integer,
  p_name text,
  p_role text,
  p_description text,
  p_system_prompt text,
  p_department_key text,
  p_template_key text,
  p_autonomy_level smallint,
  p_lifecycle_state text,
  p_allowed_tools text[],
  p_prohibited_actions text[],
  p_permissions text[],
  p_config_json jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_plan text;
  v_custom_count integer;
  v_core_count integer;
  v_agent_id uuid;
  v_version_id uuid;
  v_digest text;
  v_lock_key text;
  v_safe_state text;
BEGIN
  IF p_domain_scope NOT IN ('workspace', 'platform') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_SCOPE');
  END IF;
  IF p_domain_scope = 'workspace' AND p_organization_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ORG_REQUIRED');
  END IF;
  IF p_domain_scope = 'platform' AND p_organization_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'PLATFORM_SCOPE_MISMATCH');
  END IF;
  IF p_user_id IS NULL OR length(btrim(coalesce(p_name, ''))) NOT BETWEEN 2 AND 80 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  END IF;

  -- Lock per org (or platform global) to serialize concurrent creation / duplication / promotion
  v_lock_key := 'wf_agent_provision:' || coalesce(p_organization_id::text, 'platform');
  PERFORM pg_advisory_xact_lock(hashtextextended(v_lock_key, 0));

  -- Never allow auto-activation above safe draft via provisioning; require explicit lifecycle approval
  v_safe_state := CASE WHEN p_lifecycle_state IN ('draft', 'validation') THEN p_lifecycle_state ELSE 'draft' END;

  IF p_domain_scope = 'workspace' THEN
    SELECT o.plan INTO v_plan FROM public.organizations o WHERE o.id = p_organization_id FOR SHARE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'ORG_NOT_FOUND');
    END IF;
    IF p_expected_plan IS NOT NULL AND coalesce(v_plan, 'free') <> p_expected_plan THEN
      RETURN jsonb_build_object('ok', false, 'code', 'PLAN_CHANGED');
    END IF;

    SELECT
      count(*) FILTER (WHERE NOT a.is_legacy_core_grandfathered AND a.lifecycle_state <> 'archived'),
      count(*) FILTER (WHERE a.is_legacy_core_grandfathered AND a.lifecycle_state <> 'archived')
    INTO v_custom_count, v_core_count
    FROM public.agents a
    WHERE a.organization_id = p_organization_id
      AND a.domain_scope = 'workspace';

    IF p_custom_agent_limit >= 0 AND v_custom_count >= p_custom_agent_limit THEN
      RETURN jsonb_build_object(
        'ok', false,
        'code', 'AGENT_LIMIT_REACHED',
        'customCount', v_custom_count,
        'coreCount', v_core_count,
        'limit', p_custom_agent_limit
      );
    END IF;
  END IF;

  -- Force non-grandfathered, billable custom slot strictly (D-05: clients cannot spoof legacy core)
  INSERT INTO public.agents (
    user_id, organization_id, domain_scope, name, role, description,
    system_prompt, is_active, permissions, department_key, template_key,
    lifecycle_state, autonomy_level, allowed_tools, prohibited_actions,
    communication_style, business_objectives_json, knowledge_sources_json,
    connected_app_keys, working_hours_json, trigger_conditions_json,
    memory_policy_json, execution_limits_json, budget_limits_json,
    quality_criteria_json, completion_criteria, recovery_policy_json,
    is_legacy_core_grandfathered, is_custom_billable_slot,
    require_human_approval, max_execution_steps, metadata, updated_at
  )
  VALUES (
    p_user_id,
    p_organization_id,
    p_domain_scope,
    btrim(p_name),
    p_role,
    coalesce(p_description, ''),
    coalesce(p_system_prompt, ''),
    false, -- Never auto-activate unreviewed generated/new agents!
    coalesce(p_permissions, ARRAY[]::text[]),
    p_department_key,
    p_template_key,
    v_safe_state,
    least(5, greatest(1, coalesce(p_autonomy_level, 2))),
    coalesce(p_allowed_tools, ARRAY[]::text[]),
    coalesce(p_prohibited_actions, ARRAY[]::text[]),
    p_config_json ->> 'communicationStyle',
    coalesce(p_config_json -> 'businessObjectives', '[]'::jsonb),
    coalesce(p_config_json -> 'knowledgeSources', '[]'::jsonb),
    ARRAY(SELECT jsonb_array_elements_text(coalesce(p_config_json -> 'connectedAppKeys', '[]'::jsonb))),
    p_config_json -> 'workingHours',
    coalesce(p_config_json -> 'triggerConditions', '[]'::jsonb),
    coalesce(p_config_json -> 'memoryPolicy', '{}'::jsonb),
    coalesce(p_config_json -> 'executionLimits', '{}'::jsonb),
    coalesce(p_config_json -> 'budgetLimits', '{}'::jsonb),
    coalesce(p_config_json -> 'qualityCriteria', '{}'::jsonb),
    p_config_json ->> 'completionCriteria',
    coalesce(p_config_json -> 'recoveryPolicy', '{}'::jsonb),
    false,
    CASE WHEN p_domain_scope = 'workspace' THEN true ELSE false END,
    coalesce((p_config_json ->> 'requireHumanApproval')::boolean, true),
    least(12, greatest(1, coalesce((p_config_json ->> 'maxExecutionSteps')::int, 4))),
    coalesce(p_config_json -> 'metadata', '{}'::jsonb),
    clock_timestamp()
  )
  RETURNING id INTO v_agent_id;

  v_digest := encode(sha256(convert_to(coalesce(p_config_json::text, '{}'), 'UTF8')), 'hex');

  INSERT INTO public.workforce_agent_versions (
    agent_id, domain_scope, organization_id, version_num, lifecycle_state,
    snapshot_json, config_digest, change_note, requires_reauth, created_by
  )
  VALUES (
    v_agent_id, p_domain_scope, p_organization_id, 1, v_safe_state,
    coalesce(p_config_json, '{}'::jsonb) || jsonb_build_object(
      'name', btrim(p_name),
      'role', p_role,
      'autonomyLevel', least(5, greatest(1, coalesce(p_autonomy_level, 2))),
      'allowedTools', coalesce(p_allowed_tools, ARRAY[]::text[]),
      'prohibitedActions', coalesce(p_prohibited_actions, ARRAY[]::text[]),
      'permissions', coalesce(p_permissions, ARRAY[]::text[])
    ),
    v_digest,
    'Initial version',
    true,
    p_user_id
  )
  RETURNING id INTO v_version_id;

  UPDATE public.agents SET active_version_id = v_version_id WHERE id = v_agent_id;

  RETURN jsonb_build_object(
    'ok', true,
    'agentId', v_agent_id,
    'versionId', v_version_id,
    'versionNum', 1,
    'lifecycleState', v_safe_state,
    'configDigest', v_digest
  );
END;
$$;

REVOKE ALL ON FUNCTION public.provision_workforce_agent_atomic(
  text, uuid, uuid, text, integer, text, text, text, text, text, text, smallint, text, text[], text[], text[], jsonb
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.provision_workforce_agent_atomic(
  text, uuid, uuid, text, integer, text, text, text, text, text, text, smallint, text, text[], text[], text[], jsonb
) TO service_role;
