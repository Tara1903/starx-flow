-- ==============================================================================
-- STARX INTELLIGENCE ENGINE 2.0 (SXIE 2.0) — ADDITIVE CORE FOUNDATION
-- Backward-compatible, zero-data-loss relational schema extending StarX Flow:
--   1. Knowledge Provenance, Versioning & Conflict Detection
--   2. Tenant-Isolated Relational Knowledge Graph (kg_entities, kg_edges)
--   3. Governed Memory Lifecycle (sxie_memories)
--   4. Multi-Step Plans & Action Execution Ledger (sxie_execution_plans, sxie_action_executions)
--   5. Transactional Event Outbox & Dead-Letter Replay (workspace_event_outbox)
--   6. Proactive Insights, Learning Proposals & Multiplatform Sync Change Log
-- ==============================================================================

-- 1. Extend knowledge_documents with provenance, versioning, and content hashing
ALTER TABLE IF EXISTS public.knowledge_documents
  ADD COLUMN IF NOT EXISTS content_hash TEXT,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS superseded_by UUID,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS source_status TEXT NOT NULL DEFAULT 'active'
    CHECK (source_status IN ('draft', 'active', 'stale', 'archived'));

CREATE INDEX IF NOT EXISTS idx_knowledge_docs_org_hash
  ON public.knowledge_documents (organization_id, content_hash)
  WHERE content_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sxie_documents_scope
  ON public.knowledge_documents (organization_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sxie_agents_scope
  ON public.agents (organization_id, id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.knowledge_documents'::regclass
      AND conname = 'sxie_knowledge_supersession_scope'
  ) THEN
    ALTER TABLE public.knowledge_documents
      ADD CONSTRAINT sxie_knowledge_supersession_scope
      FOREIGN KEY (organization_id, superseded_by)
      REFERENCES public.knowledge_documents (organization_id, id)
      ON DELETE SET NULL (superseded_by),
      ADD CONSTRAINT sxie_knowledge_supersession_workspace
      CHECK (superseded_by IS NULL OR (organization_id IS NOT NULL AND superseded_by <> id));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.workspace_knowledge_conflicts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  fact_key TEXT NOT NULL,
  doc_a_id UUID,
  doc_b_id UUID,
  summary TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (organization_id, doc_a_id)
    REFERENCES public.knowledge_documents (organization_id, id) ON DELETE SET NULL (doc_a_id),
  FOREIGN KEY (organization_id, doc_b_id)
    REFERENCES public.knowledge_documents (organization_id, id) ON DELETE SET NULL (doc_b_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_kb_conflicts_org_fact
  ON public.workspace_knowledge_conflicts (organization_id, fact_key, least(doc_a_id, doc_b_id), greatest(doc_a_id, doc_b_id))
  WHERE doc_a_id IS NOT NULL AND doc_b_id IS NOT NULL;

-- 2. Relational Knowledge Graph
CREATE TABLE IF NOT EXISTS public.kg_entities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  canonical_id TEXT,
  canonical_table TEXT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  provenance JSONB NOT NULL DEFAULT '{}'::jsonb,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  valid_to TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (organization_id, id)
);

CREATE INDEX IF NOT EXISTS idx_kg_entities_org_type_slug
  ON public.kg_entities (organization_id, entity_type, slug);

CREATE UNIQUE INDEX IF NOT EXISTS uq_kg_entities_canonical
  ON public.kg_entities (organization_id, entity_type, canonical_id)
  WHERE canonical_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.kg_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  from_entity_id UUID NOT NULL,
  to_entity_id UUID NOT NULL,
  relation_type TEXT NOT NULL,
  weight NUMERIC(5, 3) NOT NULL DEFAULT 1.0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  provenance JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  valid_to TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (organization_id, from_entity_id)
    REFERENCES public.kg_entities (organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, to_entity_id)
    REFERENCES public.kg_entities (organization_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_kg_edges_org_from_rel
  ON public.kg_edges (organization_id, from_entity_id, relation_type)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_kg_edges_org_to_rel
  ON public.kg_edges (organization_id, to_entity_id, relation_type)
  WHERE is_active = true;

-- 3. Governed Memory Engine 2.0
CREATE TABLE IF NOT EXISTS public.sxie_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK (tier IN ('working', 'semantic', 'episodic', 'customer', 'operational')),
  lead_id UUID,
  conversation_id UUID,
  memory_key TEXT NOT NULL,
  content TEXT NOT NULL,
  confidence NUMERIC(4, 3) NOT NULL DEFAULT 1.0,
  source_ref TEXT,
  consent_required BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ,
  invalidated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_sxie_memories_org_tier
  ON public.sxie_memories (organization_id, tier, updated_at DESC)
  WHERE invalidated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sxie_memories_lead
  ON public.sxie_memories (organization_id, lead_id)
  WHERE lead_id IS NOT NULL AND invalidated_at IS NULL;

-- 4. Execution Plans & Governed Action Execution Ledger
CREATE TABLE IF NOT EXISTS public.sxie_execution_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  correlation_id TEXT NOT NULL,
  agent_id UUID,
  role TEXT NOT NULL DEFAULT 'receptionist',
  conversation_id UUID,
  lead_id UUID,
  objective TEXT NOT NULL,
  steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled')),
  current_step_index INTEGER NOT NULL DEFAULT 0,
  budget_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  checkpoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, agent_id)
    REFERENCES public.agents (organization_id, id) ON DELETE SET NULL (agent_id)
);

CREATE INDEX IF NOT EXISTS idx_sxie_plans_org_status
  ON public.sxie_execution_plans (organization_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.sxie_action_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_id UUID,
  correlation_id TEXT NOT NULL,
  action_name TEXT NOT NULL,
  risk_tier TEXT NOT NULL CHECK (risk_tier IN ('read_only', 'internal_write', 'external_comm', 'booking_mutation', 'financial', 'destructive')),
  idempotency_key TEXT NOT NULL,
  input_digest TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'awaiting_approval', 'approved', 'rejected', 'succeeded', 'failed', 'uncertain')),
  approval_status TEXT NOT NULL DEFAULT 'not_required'
    CHECK (approval_status IN ('not_required', 'pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  result_summary JSONB,
  executed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (organization_id, plan_id)
    REFERENCES public.sxie_execution_plans (organization_id, id) ON DELETE SET NULL (plan_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sxie_action_org_idemp
  ON public.sxie_action_executions (organization_id, idempotency_key);

-- 5. Transactional Event Outbox & Dead-Letter Queue
CREATE TABLE IF NOT EXISTS public.workspace_event_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload_version INTEGER NOT NULL DEFAULT 1,
  correlation_id TEXT NOT NULL,
  idempotency_key TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'dead_letter', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  dead_letter_reason TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_workspace_outbox_org_idemp
  ON public.workspace_event_outbox (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_workspace_outbox_due
  ON public.workspace_event_outbox (status, next_attempt_at)
  WHERE status = 'pending';

-- 6. Proactive Insights, Learning Proposals & Multiplatform Sync Change Log
CREATE TABLE IF NOT EXISTS public.workspace_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  dedupe_key TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  title TEXT NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  metric_value NUMERIC,
  suggested_action TEXT NOT NULL,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'resolved')),
  dismissed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  first_detected_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  last_detected_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_workspace_insights_org_dedupe
  ON public.workspace_insights (organization_id, dedupe_key);

CREATE TABLE IF NOT EXISTS public.learning_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  proposal_type TEXT NOT NULL CHECK (proposal_type IN ('faq_draft', 'knowledge_update', 'prompt_hint', 'workflow_suggestion')),
  title TEXT NOT NULL,
  evidence_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  proposed_patch JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluation_score NUMERIC(4, 3) NOT NULL DEFAULT 0.5,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'rolled_back')),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  applied_version INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.sync_change_log (
  seq BIGSERIAL PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  payload_digest TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_sync_change_log_org_seq
  ON public.sync_change_log (organization_id, seq);

-- 7. SXIE tables are internal. Public clients use workspace-authorized server
-- routes and do not receive direct access to payloads, memory or action ledgers.
ALTER TABLE public.workspace_knowledge_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kg_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kg_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sxie_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sxie_execution_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sxie_action_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_event_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_change_log ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'workspace_knowledge_conflicts',
    'kg_entities',
    'kg_edges',
    'sxie_memories',
    'sxie_execution_plans',
    'sxie_action_executions',
    'workspace_event_outbox',
    'workspace_insights',
    'learning_proposals',
    'sync_change_log'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_org_policy', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      t || '_org_policy',
      t
    );
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role;', t);
  END LOOP;
END $$;

REVOKE ALL ON SEQUENCE public.sync_change_log_seq_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SEQUENCE public.sync_change_log_seq_seq TO service_role;
