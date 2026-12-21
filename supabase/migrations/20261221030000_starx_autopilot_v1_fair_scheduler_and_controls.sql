-- StarX Flow Phase 3 — Fair Resumable Proactive Scheduler, Notifications & Background Budget Limits
-- Category A: Strictly additive, explicit RLS enabled, zero PUBLIC/anon/authenticated grants, service_role only.

-- 1. Persisted Fair Round-Robin Scheduler State & Overlap Lease
CREATE TABLE IF NOT EXISTS public.autopilot_scheduler_state (
  scheduler_key TEXT PRIMARY KEY,
  last_organization_id UUID,
  last_completed_at TIMESTAMPTZ,
  lease_owner TEXT,
  lease_token TEXT,
  lease_expires_at TIMESTAMPTZ,
  total_runs BIGINT NOT NULL DEFAULT 0,
  total_workspaces_scanned BIGINT NOT NULL DEFAULT 0,
  consecutive_failures INT NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  last_error TEXT,
  last_run_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed canonical proactive scheduler row (safe initial cursor = NULL)
INSERT INTO public.autopilot_scheduler_state (scheduler_key)
VALUES ('proactive_tick')
ON CONFLICT (scheduler_key) DO NOTHING;

-- 2. Durable Autopilot Notifications (Proactive Detections, Human Escalations, Budget Exhaustion, Scheduler Degradation)
CREATE TABLE IF NOT EXISTS public.autopilot_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'high', 'critical')),
  category TEXT NOT NULL DEFAULT 'proactive' CHECK (category IN ('proactive', 'approval', 'budget', 'escalation', 'recovery', 'scheduler')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 180),
  body TEXT NOT NULL CHECK (char_length(body) <= 2000),
  deep_link TEXT,
  dedupe_key TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((domain_scope = 'platform') OR (organization_id IS NOT NULL)),
  UNIQUE (domain_scope, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_notifs_scope_time
  ON public.autopilot_notifications (domain_scope, organization_id, created_at DESC);

-- 3. Interim Safe Commercial Background Budget Limits (Non-billable defaults preserving flat 1 credit/turn)
CREATE TABLE IF NOT EXISTS public.autopilot_budget_limits (
  scope_key TEXT PRIMARY KEY,
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('platform', 'workspace')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  monthly_background_credits INT NOT NULL DEFAULT 500 CHECK (monthly_background_credits >= 0),
  monthly_proactive_investigations INT NOT NULL DEFAULT 100 CHECK (monthly_proactive_investigations >= 0),
  max_concurrent_executions INT NOT NULL DEFAULT 5 CHECK (max_concurrent_executions BETWEEN 1 AND 50),
  billable_proactive_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed safe interim non-billable global + default workspace background ceilings
INSERT INTO public.autopilot_budget_limits (
  scope_key, domain_scope, organization_id, monthly_background_credits,
  monthly_proactive_investigations, max_concurrent_executions, billable_proactive_enabled
)
VALUES
  ('global_background', 'platform', NULL, 10000, 1000, 10, false),
  ('default_workspace_background', 'workspace', NULL, 500, 100, 5, false)
ON CONFLICT (scope_key) DO NOTHING;

-- Category A Security: explicit RLS ON + zero PUBLIC/anon/authenticated privileges on all 3 tables
ALTER TABLE public.autopilot_scheduler_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_scheduler_state FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_scheduler_state TO service_role;

ALTER TABLE public.autopilot_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_notifications FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_notifications TO service_role;

ALTER TABLE public.autopilot_budget_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_budget_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_budget_limits TO service_role;
