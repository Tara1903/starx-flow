-- StarX Command 2.0 — Phase 9: StarX Executive Intelligence (Division 12, ADR-014)
-- Reuses & extends public.sxie_action_executions instead of creating a redundant approval ledger.
-- Category A: service_role only, strict RLS enabled.

CREATE TABLE IF NOT EXISTS public.executive_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.executive_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES public.executive_threads(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  epistemic_json JSONB,
  non_billed BOOLEAN NOT NULL DEFAULT true,
  provider TEXT,
  model TEXT,
  tokens_used INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.executive_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type TEXT NOT NULL CHECK (report_type IN (
    'daily_ops_brief',
    'revenue_and_margin',
    'growth_pipeline',
    'ai_reliability_and_cost',
    'security_and_compliance',
    'customer_health',
    'incident_digest',
    'weekly_executive_summary'
  )),
  title TEXT NOT NULL,
  epistemic_json JSONB NOT NULL,
  generated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  generation_mode TEXT NOT NULL DEFAULT 'deterministic_aggregate',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Extend existing sxie_action_executions additively per ADR-014 (no duplicate approval ledger)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'sxie_action_executions'
  ) THEN
    ALTER TABLE public.sxie_action_executions
      ADD COLUMN IF NOT EXISTS domain_scope TEXT NOT NULL DEFAULT 'workspace',
      ADD COLUMN IF NOT EXISTS executive_class TEXT CHECK (executive_class IN ('class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited')),
      ADD COLUMN IF NOT EXISTS requested_by_actor_type TEXT NOT NULL DEFAULT 'system';
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_exec_messages_thread ON public.executive_messages (thread_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_exec_reports_type ON public.executive_reports (report_type, created_at DESC);

ALTER TABLE public.executive_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.executive_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.executive_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.executive_threads FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.executive_messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.executive_reports FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.executive_threads TO service_role;
GRANT ALL ON TABLE public.executive_messages TO service_role;
GRANT ALL ON TABLE public.executive_reports TO service_role;
