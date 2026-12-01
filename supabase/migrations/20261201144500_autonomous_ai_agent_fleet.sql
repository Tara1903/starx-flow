-- ==============================================================================
-- STARX-FLOW — AUTONOMOUS AI AGENT FLEET & LEAD FINDER QUOTA (ADDITIVE MIGRATION)
-- 1. Workspace-scopes `public.agents` with knowledge scope, handoff coordination,
--    bounded execution limits, and human supervision controls.
-- 2. Extends `public.ai_intelligence_traces` with agent attribution, hop count,
--    micro-cost metering, execution status, and error recovery telemetry.
-- 3. Adds atomic `admit_lead_finder_search` RPC for Lead Finder quota/cost control.
-- ==============================================================================

ALTER TABLE IF EXISTS public.agents
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS knowledge_categories TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS allowed_handoff_roles TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS max_execution_steps INTEGER NOT NULL DEFAULT 4,
  ADD COLUMN IF NOT EXISTS require_human_approval BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

CREATE INDEX IF NOT EXISTS idx_agents_org_role_active
  ON public.agents(organization_id, role, is_active);

DROP POLICY IF EXISTS "Users can view own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can insert own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can update own agents" ON public.agents;
DROP POLICY IF EXISTS "Org members manage agents" ON public.agents;

CREATE POLICY "Org members manage agents" ON public.agents
  FOR ALL TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (organization_id IS NOT NULL AND organization_id IN (SELECT public.auth_user_org_ids()))
  )
  WITH CHECK (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (organization_id IS NOT NULL AND organization_id IN (SELECT public.auth_user_org_ids()))
  );

DROP POLICY IF EXISTS "Service role manages agents" ON public.agents;
CREATE POLICY "Service role manages agents" ON public.agents
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agents TO authenticated, service_role;

ALTER TABLE IF EXISTS public.ai_intelligence_traces
  ADD COLUMN IF NOT EXISTS agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS agent_name TEXT,
  ADD COLUMN IF NOT EXISTS delegated_from_role TEXT,
  ADD COLUMN IF NOT EXISTS hop_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS error_message TEXT;

CREATE INDEX IF NOT EXISTS idx_ai_traces_org_agent_created
  ON public.ai_intelligence_traces(organization_id, agent_id, created_at DESC);

-- Atomic workspace quota admission for Automated Lead Finder searches
CREATE OR REPLACE FUNCTION public.admit_lead_finder_search(
  p_organization_id uuid,
  p_owner_id uuid,
  p_expected_plan text,
  p_monthly_limit integer,
  p_idempotency_key text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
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

  SELECT plan INTO v_plan FROM public.organizations WHERE id = p_organization_id;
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
