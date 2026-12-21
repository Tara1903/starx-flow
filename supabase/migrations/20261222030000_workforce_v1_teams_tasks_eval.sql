-- ==============================================================================
-- STARX AGENTIC WORKFORCE V1 — MIGRATION 3: TEAMS, TASK GRAPHS, MESSAGES & EVALS
-- Version: 20261222030000 (strictly additive; backward-compatible)
-- Supports bounded serverless execution, leases, checkpoints, 12 typed messages,
-- unknown-outcome quarantine, scoped memory, and QA evaluations.
-- ==============================================================================

-- 1. Teams & Departments
CREATE TABLE IF NOT EXISTS public.workforce_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  department_key TEXT,
  industry_template_key TEXT,
  supervisor_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL,
  allowed_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  denied_capabilities TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  max_delegation_depth INT NOT NULL DEFAULT 3 CHECK (max_delegation_depth BETWEEN 1 AND 5),
  max_tasks_per_run INT NOT NULL DEFAULT 25 CHECK (max_tasks_per_run BETWEEN 1 AND 100),
  max_wall_clock_seconds INT NOT NULL DEFAULT 3600 CHECK (max_wall_clock_seconds BETWEEN 30 AND 86400),
  budget_credits_monthly INT NOT NULL DEFAULT 250 CHECK (budget_credits_monthly >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'paused', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((domain_scope = 'platform' AND organization_id IS NULL) OR (domain_scope = 'workspace' AND organization_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.workforce_team_members (
  team_id UUID NOT NULL REFERENCES public.workforce_teams(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  team_role TEXT NOT NULL DEFAULT 'specialist' CHECK (team_role IN ('supervisor', 'specialist', 'reviewer')),
  allowed_handoff_agent_ids UUID[] NOT NULL DEFAULT ARRAY[]::uuid[],
  joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (team_id, agent_id)
);

-- 2. Durable Multi-Agent Task Graphs (immutable snapshot at run admission)
CREATE TABLE IF NOT EXISTS public.workforce_task_graphs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  team_id UUID REFERENCES public.workforce_teams(id) ON DELETE SET NULL,
  root_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL,
  plan_id UUID REFERENCES public.autopilot_plans(id) ON DELETE SET NULL,
  parent_graph_id UUID REFERENCES public.workforce_task_graphs(id) ON DELETE SET NULL,
  correlation_id UUID NOT NULL DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  trigger_source TEXT NOT NULL DEFAULT 'manual',
  idempotency_key TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN (
    'draft', 'queued', 'running', 'awaiting_approval', 'paused',
    'partially_completed', 'unknown_external_outcome', 'completed',
    'failed', 'cancelled', 'expired'
  )),
  delegation_depth INT NOT NULL DEFAULT 0 CHECK (delegation_depth BETWEEN 0 AND 5),
  max_delegation_depth INT NOT NULL DEFAULT 3 CHECK (max_delegation_depth BETWEEN 1 AND 5),
  version INT NOT NULL DEFAULT 1,
  budget_credits INT NOT NULL DEFAULT 25 CHECK (budget_credits >= 0),
  credits_used INT NOT NULL DEFAULT 0 CHECK (credits_used >= 0),
  max_messages INT NOT NULL DEFAULT 50 CHECK (max_messages BETWEEN 1 AND 200),
  messages_count INT NOT NULL DEFAULT 0,
  deadline_at TIMESTAMPTZ,
  snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_summary_json JSONB,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (domain_scope, idempotency_key),
  CHECK ((domain_scope = 'platform' AND organization_id IS NULL) OR (domain_scope = 'workspace' AND organization_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_wf_task_graphs_scope_state
  ON public.workforce_task_graphs (domain_scope, organization_id, state, created_at DESC);

-- 3. Task Nodes (leases, heartbeats, checkpoints, dependency tracking, DLQ & quarantine)
CREATE TABLE IF NOT EXISTS public.workforce_task_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  graph_id UUID NOT NULL REFERENCES public.workforce_task_graphs(id) ON DELETE CASCADE,
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  node_key TEXT NOT NULL,
  title TEXT NOT NULL,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  agent_version_id UUID REFERENCES public.workforce_agent_versions(id) ON DELETE SET NULL,
  capability_id TEXT NOT NULL,
  is_external_mutation BOOLEAN NOT NULL DEFAULT false,
  execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE SET NULL,
  depends_on_keys TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  condition_json JSONB,
  input_redacted_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_redacted_json JSONB,
  checkpoint_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN (
    'pending', 'ready', 'awaiting_approval', 'running', 'verifying',
    'retry_scheduled', 'paused', 'unknown_external_outcome',
    'completed', 'failed', 'skipped', 'cancelled', 'dead_letter'
  )),
  approval_id UUID,
  lease_owner TEXT,
  lease_token TEXT,
  lease_expires_at TIMESTAMPTZ,
  heartbeat_at TIMESTAMPTZ,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
  verified BOOLEAN NOT NULL DEFAULT false,
  error_code TEXT,
  error_message_redacted TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (graph_id, node_key)
);

CREATE INDEX IF NOT EXISTS idx_wf_task_nodes_ready
  ON public.workforce_task_nodes (domain_scope, state, next_attempt_at)
  WHERE state IN ('ready', 'retry_scheduled');

CREATE INDEX IF NOT EXISTS idx_wf_task_nodes_lease_expiry
  ON public.workforce_task_nodes (lease_expires_at)
  WHERE state = 'running' AND lease_expires_at IS NOT NULL;

-- 4. Typed Inter-Agent Communication Protocol (12 message types; zero uncontrolled chat!)
CREATE TABLE IF NOT EXISTS public.workforce_agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  graph_id UUID NOT NULL REFERENCES public.workforce_task_graphs(id) ON DELETE CASCADE,
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  correlation_id UUID NOT NULL,
  parent_execution_id UUID,
  from_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  to_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  to_human_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  message_type TEXT NOT NULL CHECK (message_type IN (
    'task_assignment', 'context_reference', 'information_request', 'progress_update',
    'tool_request', 'result_submission', 'verification_request', 'approval_request',
    'failure', 'escalation', 'cancellation', 'completion'
  )),
  payload_redacted_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  provenance_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  delegation_depth INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_wf_agent_msgs_graph
  ON public.workforce_agent_messages (graph_id, created_at ASC);

-- 5. Workforce Quality Evaluations (deterministic + optional model-assisted + human)
CREATE TABLE IF NOT EXISTS public.workforce_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  graph_id UUID REFERENCES public.workforce_task_graphs(id) ON DELETE SET NULL,
  node_id UUID REFERENCES public.workforce_task_nodes(id) ON DELETE SET NULL,
  execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE SET NULL,
  evaluator_kind TEXT NOT NULL CHECK (evaluator_kind IN ('deterministic', 'model_assisted', 'human')),
  passed BOOLEAN NOT NULL,
  score NUMERIC(4, 3) CHECK (score IS NULL OR (score >= 0 AND score <= 1)),
  checks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  findings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_wf_evals_org_created
  ON public.workforce_evaluations (domain_scope, organization_id, created_at DESC);

-- 6. Additive Scoped Memory & Workflow Graph columns (reusing canonical tables!)
ALTER TABLE public.sxie_memories
  ADD COLUMN IF NOT EXISTS agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES public.workforce_teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS objective_id UUID,
  ADD COLUMN IF NOT EXISTS task_graph_id UUID,
  ADD COLUMN IF NOT EXISTS provenance_actor TEXT DEFAULT 'system';

CREATE INDEX IF NOT EXISTS idx_sxie_memories_agent_scope
  ON public.sxie_memories (organization_id, agent_id, updated_at DESC)
  WHERE agent_id IS NOT NULL AND invalidated_at IS NULL;

ALTER TABLE public.workflows
  ADD COLUMN IF NOT EXISTS workforce_graph_template_json JSONB,
  ADD COLUMN IF NOT EXISTS workflow_version INT NOT NULL DEFAULT 1;

-- 7. Explicit RLS & Grants (satisfies both static security scanners and runtime PG checks)
ALTER TABLE public.workforce_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_task_graphs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_task_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_agent_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_evaluations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.workforce_teams FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_team_members FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_task_graphs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_task_nodes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_agent_messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_evaluations FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.workforce_teams TO authenticated;
GRANT SELECT ON public.workforce_team_members TO authenticated;
GRANT SELECT ON public.workforce_task_graphs TO authenticated;
GRANT SELECT ON public.workforce_task_nodes TO authenticated;
GRANT SELECT ON public.workforce_agent_messages TO authenticated;
GRANT SELECT ON public.workforce_evaluations TO authenticated;

GRANT ALL ON public.workforce_teams TO service_role;
GRANT ALL ON public.workforce_team_members TO service_role;
GRANT ALL ON public.workforce_task_graphs TO service_role;
GRANT ALL ON public.workforce_task_nodes TO service_role;
GRANT ALL ON public.workforce_agent_messages TO service_role;
GRANT ALL ON public.workforce_evaluations TO service_role;

DROP POLICY IF EXISTS workforce_teams_org_read ON public.workforce_teams;
CREATE POLICY workforce_teams_org_read ON public.workforce_teams
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS workforce_team_members_org_read ON public.workforce_team_members;
CREATE POLICY workforce_team_members_org_read ON public.workforce_team_members
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS workforce_task_graphs_org_read ON public.workforce_task_graphs;
CREATE POLICY workforce_task_graphs_org_read ON public.workforce_task_graphs
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS workforce_task_nodes_org_read ON public.workforce_task_nodes;
CREATE POLICY workforce_task_nodes_org_read ON public.workforce_task_nodes
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS workforce_agent_messages_org_read ON public.workforce_agent_messages;
CREATE POLICY workforce_agent_messages_org_read ON public.workforce_agent_messages
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS workforce_evaluations_org_read ON public.workforce_evaluations;
CREATE POLICY workforce_evaluations_org_read ON public.workforce_evaluations
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

-- 8. Atomic Worker Claim & Lease-Expiry Quarantine RPCs (service_role only!)
CREATE OR REPLACE FUNCTION public.claim_workforce_task_nodes(
  p_worker_id text,
  p_domain_scope text,
  p_organization_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 5,
  p_lease_seconds integer DEFAULT 60
)
RETURNS SETOF public.workforce_task_nodes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_exp timestamptz := v_now + make_interval(secs => greatest(15, least(300, coalesce(p_lease_seconds, 60))));
BEGIN
  RETURN QUERY
  WITH eligible AS (
    SELECT n.id
    FROM public.workforce_task_nodes n
    JOIN public.workforce_task_graphs g ON g.id = n.graph_id
    WHERE n.domain_scope = p_domain_scope
      AND (p_organization_id IS NULL OR n.organization_id = p_organization_id)
      AND g.state IN ('queued', 'running')
      AND n.state IN ('ready', 'retry_scheduled')
      AND n.next_attempt_at <= v_now
    ORDER BY n.created_at ASC
    LIMIT greatest(1, least(25, coalesce(p_limit, 5)))
    FOR UPDATE OF n SKIP LOCKED
  )
  UPDATE public.workforce_task_nodes n
  SET
    state = 'running',
    lease_owner = p_worker_id,
    lease_token = replace(gen_random_uuid()::text, '-', ''),
    lease_expires_at = v_exp,
    heartbeat_at = v_now,
    started_at = coalesce(n.started_at, v_now),
    attempts = n.attempts + 1,
    updated_at = v_now
  FROM eligible e
  WHERE n.id = e.id
  RETURNING n.*;
END;
$$;

CREATE OR REPLACE FUNCTION public.quarantine_expired_external_leases()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_quarantined integer := 0;
  v_reclaimed integer := 0;
BEGIN
  -- Potentially-executed external mutations MUST NEVER be blindly retried!
  WITH q AS (
    UPDATE public.workforce_task_nodes
    SET
      state = 'unknown_external_outcome',
      lease_owner = NULL,
      lease_token = NULL,
      lease_expires_at = NULL,
      error_code = 'LEASE_EXPIRED_EXTERNAL_WRITE',
      error_message_redacted = 'Worker lease expired during external mutation; quarantined pending reconciliation (no blind retry).',
      updated_at = v_now
    WHERE state = 'running'
      AND lease_expires_at < v_now
      AND is_external_mutation = true
    RETURNING id, graph_id
  )
  SELECT count(*) INTO v_quarantined FROM q;

  -- Mark parent graphs of quarantined nodes
  UPDATE public.workforce_task_graphs g
  SET state = 'unknown_external_outcome', updated_at = v_now
  WHERE EXISTS (
    SELECT 1 FROM public.workforce_task_nodes n
    WHERE n.graph_id = g.id AND n.state = 'unknown_external_outcome'
  )
  AND g.state IN ('queued', 'running');

  -- Non-mutating or internal retryable nodes may safely be reclaimed or dead-lettered
  WITH r AS (
    UPDATE public.workforce_task_nodes
    SET
      state = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'retry_scheduled' END,
      lease_owner = NULL,
      lease_token = NULL,
      lease_expires_at = NULL,
      next_attempt_at = v_now + interval '30 seconds',
      error_code = CASE WHEN attempts >= max_attempts THEN 'MAX_RETRIES_DEAD_LETTER' ELSE 'LEASE_EXPIRED_RECLAIMED' END,
      updated_at = v_now
    WHERE state = 'running'
      AND lease_expires_at < v_now
      AND is_external_mutation = false
    RETURNING id
  )
  SELECT count(*) INTO v_reclaimed FROM r;

  RETURN jsonb_build_object('quarantinedExternal', v_quarantined, 'reclaimedInternal', v_reclaimed);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_workforce_task_nodes(text, text, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.quarantine_expired_external_leases() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_workforce_task_nodes(text, text, uuid, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.quarantine_expired_external_leases() TO service_role;
