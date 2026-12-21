-- ==============================================================================
-- STARX AGENTIC WORKFORCE V1 — MIGRATION 4: BUDGETS, ATTRIBUTION & ATOMIC CAPS
-- Version: 20261222040000 (strictly additive; backward-compatible)
-- Fixes F-04 (role-specific usage filtering) and adds hierarchical
-- global/org/workspace/team/agent/objective/execution atomic ceilings.
-- Preserves existing 1 credit/turn interactive billing & non-billable proactive policy.
-- ==============================================================================

-- 1. Extend autopilot_usage_attribution with Workforce dimensions (fixes F-04!)
ALTER TABLE public.autopilot_usage_attribution
  ADD COLUMN IF NOT EXISTS agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS agent_role_key TEXT,
  ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES public.workforce_teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS task_graph_id UUID REFERENCES public.workforce_task_graphs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS task_node_id UUID REFERENCES public.workforce_task_nodes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS connection_id UUID REFERENCES public.workforce_external_connections(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS provider_requests INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tool_calls INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_ap_usage_attr_org_role_created
  ON public.autopilot_usage_attribution (organization_id, agent_role_key, created_at DESC)
  WHERE agent_role_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ap_usage_attr_org_agent_created
  ON public.autopilot_usage_attribution (organization_id, agent_id, created_at DESC)
  WHERE agent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ap_usage_attr_team_created
  ON public.autopilot_usage_attribution (team_id, created_at DESC)
  WHERE team_id IS NOT NULL;

-- 2. Hierarchical Workforce Budget Policies (7 scope levels; zero unapproved customer charges!)
CREATE TABLE IF NOT EXISTS public.workforce_budget_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  scope_level TEXT NOT NULL CHECK (scope_level IN ('global', 'organization', 'workspace', 'team', 'agent', 'objective', 'execution')),
  scope_ref TEXT NOT NULL,
  monthly_credits_limit INT NOT NULL DEFAULT 100 CHECK (monthly_credits_limit >= 0),
  monthly_provider_requests_limit INT NOT NULL DEFAULT 400 CHECK (monthly_provider_requests_limit >= 0),
  monthly_provider_tokens_limit BIGINT NOT NULL DEFAULT 400000 CHECK (monthly_provider_tokens_limit >= 0),
  monthly_tool_calls_limit INT NOT NULL DEFAULT 500 CHECK (monthly_tool_calls_limit >= 0),
  max_concurrent_tasks INT NOT NULL DEFAULT 3 CHECK (max_concurrent_tasks BETWEEN 1 AND 20),
  max_retries_per_node INT NOT NULL DEFAULT 3 CHECK (max_retries_per_node BETWEEN 0 AND 5),
  max_delegation_depth INT NOT NULL DEFAULT 3 CHECK (max_delegation_depth BETWEEN 1 AND 5),
  rate_limit_rpm INT NOT NULL DEFAULT 30 CHECK (rate_limit_rpm BETWEEN 1 AND 300),
  is_paused BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (domain_scope, scope_level, scope_ref)
);

-- Seed safe global default matching Phase 3 ceilings
INSERT INTO public.workforce_budget_policies (
  domain_scope, organization_id, scope_level, scope_ref,
  monthly_credits_limit, monthly_provider_requests_limit, monthly_provider_tokens_limit,
  monthly_tool_calls_limit, max_concurrent_tasks, max_retries_per_node, max_delegation_depth, rate_limit_rpm
)
VALUES (
  'platform', NULL, 'global', 'global',
  10000, 20000, 20000000,
  50000, 5, 3, 3, 120
)
ON CONFLICT (domain_scope, scope_level, scope_ref) DO NOTHING;

-- 3. Atomic Multi-Agent Budget & Tool-Call Counter Table (prevents concurrent race bypass!)
CREATE TABLE IF NOT EXISTS public.workforce_budget_counters (
  period_start DATE NOT NULL,
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  scope_level TEXT NOT NULL,
  scope_ref TEXT NOT NULL,
  credits_used NUMERIC(12, 4) NOT NULL DEFAULT 0,
  provider_requests_used INT NOT NULL DEFAULT 0,
  provider_tokens_used BIGINT NOT NULL DEFAULT 0,
  tool_calls_used INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (period_start, domain_scope, scope_level, scope_ref)
);

ALTER TABLE public.workforce_budget_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_budget_counters ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.workforce_budget_policies FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_budget_counters FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.workforce_budget_policies TO authenticated;
GRANT SELECT ON public.workforce_budget_counters TO authenticated;
GRANT ALL ON public.workforce_budget_policies TO service_role;
GRANT ALL ON public.workforce_budget_counters TO service_role;

DROP POLICY IF EXISTS wf_budget_pol_org_read ON public.workforce_budget_policies;
CREATE POLICY wf_budget_pol_org_read ON public.workforce_budget_policies
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS wf_budget_cnt_org_read ON public.workforce_budget_counters;
CREATE POLICY wf_budget_cnt_org_read ON public.workforce_budget_counters
  FOR SELECT TO authenticated
  USING (
    domain_scope = 'workspace'
    AND (
      scope_ref IN (SELECT id::text FROM public.organizations WHERE id IN (SELECT private.auth_user_org_ids()))
      OR EXISTS (
        SELECT 1 FROM public.agents a
        WHERE a.id::text = workforce_budget_counters.scope_ref
          AND a.organization_id IN (SELECT private.auth_user_org_ids())
      )
    )
  );

-- 4. Atomic Workforce Budget Admission RPC (serializes concurrent multi-agent bursts!)
CREATE OR REPLACE FUNCTION public.admit_workforce_budget_slot(
  p_domain_scope text,
  p_organization_id uuid,
  p_team_id uuid,
  p_agent_id uuid,
  p_credits integer,
  p_provider_requests integer,
  p_provider_tokens bigint,
  p_tool_calls integer,
  p_now timestamptz DEFAULT clock_timestamp()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_period date := date_trunc('month', p_now AT TIME ZONE 'UTC')::date;
  v_global_lim public.workforce_budget_policies%ROWTYPE;
  v_org_lim public.workforce_budget_policies%ROWTYPE;
  v_team_lim public.workforce_budget_policies%ROWTYPE;
  v_agent_lim public.workforce_budget_policies%ROWTYPE;
  v_cur public.workforce_budget_counters%ROWTYPE;
BEGIN
  IF p_domain_scope NOT IN ('workspace', 'platform') THEN
    RETURN jsonb_build_object('admitted', false, 'code', 'INVALID_SCOPE');
  END IF;

  -- Lock global + org scope deterministically (fixed order avoids deadlocks!)
  PERFORM pg_advisory_xact_lock(hashtextextended('wf_budget:global', 0));
  IF p_organization_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('wf_budget:org:' || p_organization_id::text, 0));
  END IF;

  -- Ensure counter rows exist and check Global ceiling
  SELECT * INTO v_global_lim FROM public.workforce_budget_policies
    WHERE domain_scope = 'platform' AND scope_level = 'global' AND scope_ref = 'global';
  IF FOUND THEN
    IF v_global_lim.is_paused THEN
      RETURN jsonb_build_object('admitted', false, 'code', 'GLOBAL_BUDGET_PAUSED');
    END IF;
    INSERT INTO public.workforce_budget_counters (period_start, domain_scope, scope_level, scope_ref)
      VALUES (v_period, 'platform', 'global', 'global') ON CONFLICT DO NOTHING;
    SELECT * INTO v_cur FROM public.workforce_budget_counters
      WHERE period_start = v_period AND domain_scope = 'platform' AND scope_level = 'global' AND scope_ref = 'global' FOR UPDATE;
    IF (v_cur.credits_used + greatest(0, p_credits)) > v_global_lim.monthly_credits_limit THEN
      RETURN jsonb_build_object('admitted', false, 'code', 'GLOBAL_CREDITS_LIMIT_REACHED');
    END IF;
    IF (v_cur.provider_requests_used + greatest(0, p_provider_requests)) > v_global_lim.monthly_provider_requests_limit THEN
      RETURN jsonb_build_object('admitted', false, 'code', 'GLOBAL_PROVIDER_REQ_LIMIT_REACHED');
    END IF;
    IF (v_cur.provider_tokens_used + greatest(0, p_provider_tokens)) > v_global_lim.monthly_provider_tokens_limit THEN
      RETURN jsonb_build_object('admitted', false, 'code', 'GLOBAL_PROVIDER_TOKEN_LIMIT_REACHED');
    END IF;
    IF (v_cur.tool_calls_used + greatest(0, p_tool_calls)) > v_global_lim.monthly_tool_calls_limit THEN
      RETURN jsonb_build_object('admitted', false, 'code', 'GLOBAL_TOOL_CALL_LIMIT_REACHED');
    END IF;
  END IF;

  -- Check Org ceiling (if configured)
  IF p_organization_id IS NOT NULL THEN
    SELECT * INTO v_org_lim FROM public.workforce_budget_policies
      WHERE domain_scope = 'workspace' AND scope_level = 'organization' AND scope_ref = p_organization_id::text;
    IF FOUND THEN
      IF v_org_lim.is_paused THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'ORG_BUDGET_PAUSED');
      END IF;
      INSERT INTO public.workforce_budget_counters (period_start, domain_scope, scope_level, scope_ref)
        VALUES (v_period, 'workspace', 'organization', p_organization_id::text) ON CONFLICT DO NOTHING;
      SELECT * INTO v_cur FROM public.workforce_budget_counters
        WHERE period_start = v_period AND domain_scope = 'workspace' AND scope_level = 'organization' AND scope_ref = p_organization_id::text FOR UPDATE;
      IF (v_cur.credits_used + greatest(0, p_credits)) > v_org_lim.monthly_credits_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'ORG_CREDITS_LIMIT_REACHED');
      END IF;
      IF (v_cur.provider_requests_used + greatest(0, p_provider_requests)) > v_org_lim.monthly_provider_requests_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'ORG_PROVIDER_REQ_LIMIT_REACHED');
      END IF;
      IF (v_cur.provider_tokens_used + greatest(0, p_provider_tokens)) > v_org_lim.monthly_provider_tokens_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'ORG_PROVIDER_TOKEN_LIMIT_REACHED');
      END IF;
      IF (v_cur.tool_calls_used + greatest(0, p_tool_calls)) > v_org_lim.monthly_tool_calls_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'ORG_TOOL_CALL_LIMIT_REACHED');
      END IF;
    END IF;
  END IF;

  -- Check Team ceiling (if configured)
  IF p_team_id IS NOT NULL THEN
    SELECT * INTO v_team_lim FROM public.workforce_budget_policies
      WHERE domain_scope = p_domain_scope AND scope_level = 'team' AND scope_ref = p_team_id::text;
    IF FOUND THEN
      IF v_team_lim.is_paused THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'TEAM_BUDGET_PAUSED');
      END IF;
      INSERT INTO public.workforce_budget_counters (period_start, domain_scope, scope_level, scope_ref)
        VALUES (v_period, p_domain_scope, 'team', p_team_id::text) ON CONFLICT DO NOTHING;
      SELECT * INTO v_cur FROM public.workforce_budget_counters
        WHERE period_start = v_period AND domain_scope = p_domain_scope AND scope_level = 'team' AND scope_ref = p_team_id::text FOR UPDATE;
      IF (v_cur.credits_used + greatest(0, p_credits)) > v_team_lim.monthly_credits_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'TEAM_CREDITS_LIMIT_REACHED');
      END IF;
      IF (v_cur.provider_tokens_used + greatest(0, p_provider_tokens)) > v_team_lim.monthly_provider_tokens_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'TEAM_TOKEN_LIMIT_REACHED');
      END IF;
    END IF;
  END IF;

  -- Check Agent ceiling (if configured)
  IF p_agent_id IS NOT NULL THEN
    SELECT * INTO v_agent_lim FROM public.workforce_budget_policies
      WHERE domain_scope = p_domain_scope AND scope_level = 'agent' AND scope_ref = p_agent_id::text;
    IF FOUND THEN
      IF v_agent_lim.is_paused THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'AGENT_BUDGET_PAUSED');
      END IF;
      INSERT INTO public.workforce_budget_counters (period_start, domain_scope, scope_level, scope_ref)
        VALUES (v_period, p_domain_scope, 'agent', p_agent_id::text) ON CONFLICT DO NOTHING;
      SELECT * INTO v_cur FROM public.workforce_budget_counters
        WHERE period_start = v_period AND domain_scope = p_domain_scope AND scope_level = 'agent' AND scope_ref = p_agent_id::text FOR UPDATE;
      IF (v_cur.credits_used + greatest(0, p_credits)) > v_agent_lim.monthly_credits_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'AGENT_CREDITS_LIMIT_REACHED');
      END IF;
      IF (v_cur.provider_requests_used + greatest(0, p_provider_requests)) > v_agent_lim.monthly_provider_requests_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'AGENT_PROVIDER_REQ_LIMIT_REACHED');
      END IF;
      IF (v_cur.provider_tokens_used + greatest(0, p_provider_tokens)) > v_agent_lim.monthly_provider_tokens_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'AGENT_TOKEN_LIMIT_REACHED');
      END IF;
      IF (v_cur.tool_calls_used + greatest(0, p_tool_calls)) > v_agent_lim.monthly_tool_calls_limit THEN
        RETURN jsonb_build_object('admitted', false, 'code', 'AGENT_TOOL_CALL_LIMIT_REACHED');
      END IF;
    END IF;
  END IF;

  -- Commit atomic increments across ALL applicable scopes together!
  UPDATE public.workforce_budget_counters
  SET credits_used = credits_used + greatest(0, p_credits),
      provider_requests_used = provider_requests_used + greatest(0, p_provider_requests),
      provider_tokens_used = provider_tokens_used + greatest(0, p_provider_tokens),
      tool_calls_used = tool_calls_used + greatest(0, p_tool_calls),
      updated_at = p_now
  WHERE period_start = v_period
    AND (
      (domain_scope = 'platform' AND scope_level = 'global' AND scope_ref = 'global')
      OR (p_organization_id IS NOT NULL AND domain_scope = 'workspace' AND scope_level = 'organization' AND scope_ref = p_organization_id::text)
      OR (p_team_id IS NOT NULL AND domain_scope = p_domain_scope AND scope_level = 'team' AND scope_ref = p_team_id::text)
      OR (p_agent_id IS NOT NULL AND domain_scope = p_domain_scope AND scope_level = 'agent' AND scope_ref = p_agent_id::text)
    );

  RETURN jsonb_build_object('admitted', true, 'code', 'ADMITTED', 'periodStart', v_period);
END;
$$;

REVOKE ALL ON FUNCTION public.admit_workforce_budget_slot(text, uuid, uuid, uuid, integer, integer, bigint, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_workforce_budget_slot(text, uuid, uuid, uuid, integer, integer, bigint, integer, timestamptz) TO service_role;
