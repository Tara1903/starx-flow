# Data Model — SXIE 2.0 Additive PostgreSQL Schema

All changes MUST be additive, RLS-enabled (`FORCE ROW LEVEL SECURITY` / strict workspace policies), and backward-compatible with `cfac205`.

## Existing Authoritative Tables (Preserved Untouched in Semantics)
- `organizations`, `organization_members`, `profiles`
- `business_receptionist_profiles`, `workspace_custom_industries`
- `knowledge_documents`, `knowledge_chunks`, `workspace_knowledge_gaps`
- `business_memories`, `agent_memories`, `business_goals`, `agents`, `ai_intelligence_traces`
- `leads`, `crm_deals`, `crm_pipelines`, `crm_stages`, `crm_activities`, `crm_saved_filters`
- `conversations`, `messages`, `appointments`, `orders`, `tasks`
- `workflows`, `receptionist_jobs`, `subscriptions`, `usage_events`, `audit_logs`, `pqc_service_keys`

## New Additive SXIE 2.0 Tables (Single Additive Migration)
1. **Knowledge Provenance & Versioning (`knowledge_documents` columns + `knowledge_conflicts` table):**
   - Extend `knowledge_documents` with `content_hash`, `version`, `superseded_by`, `verified_at`, `source_status` (`draft|active|stale|archived`).
   - `workspace_knowledge_conflicts`: `(id, organization_id, fact_key, doc_a_id, doc_b_id, summary, severity, status, resolved_by, resolved_at, created_at)`.
2. **Relational Knowledge Graph (`kg_entities`, `kg_edges`):**
   - `kg_entities`: `(id, organization_id, entity_type, canonical_id, canonical_table, name, slug, attributes JSONB, provenance JSONB, valid_from, valid_to, updated_at)`. Unique `(organization_id, entity_type, canonical_id)` when `canonical_id IS NOT NULL`.
   - `kg_edges`: `(id, organization_id, from_entity_id, to_entity_id, relation_type, weight, metadata JSONB, provenance JSONB, valid_from, valid_to, is_active, created_at)`. Indexed by `(organization_id, from_entity_id, relation_type)` and `(organization_id, to_entity_id, relation_type)`.
3. **Governed Memory Lifecycle (`workspace_memories` unified view/table + extensions):**
   - Add `memory_tier` (`working|semantic|episodic|customer|operational`), `confidence`, `source_ref`, `expires_at`, `invalidated_at`, `consent_required` to structured memory storage (`sxie_memories` table backed with strict RLS + GDPR customer delete helper).
4. **Orchestration Plans, Approvals & Action Ledger (`sxie_execution_plans`, `sxie_action_executions`):**
   - `sxie_execution_plans`: `(id, organization_id, correlation_id, agent_id, conversation_id, lead_id, objective, steps_json JSONB, status, current_step_index, budget_state JSONB, checkpoints JSONB, error_summary, created_at, updated_at)`.
   - `sxie_action_executions`: `(id, organization_id, plan_id, correlation_id, action_name, risk_tier, idempotency_key, input_digest, status, approval_status, approved_by, result_summary, executed_at, created_at)`. Unique `(organization_id, idempotency_key)`.
5. **Event Outbox & Telemetry (`workspace_event_outbox`, `model_gateway_health`, `workspace_insights`, `learning_proposals`):**
   - `workspace_event_outbox`: `(id, organization_id, event_type, payload_version, correlation_id, idempotency_key, payload JSONB, status, attempts, max_attempts, next_attempt_at, dead_letter_reason, processed_at, created_at)`.
   - `workspace_insights`: `(id, organization_id, category, dedupe_key, severity, title, evidence_json JSONB, suggested_action, status, dismissed_by, resolved_at, first_detected_at, last_detected_at)`.
   - `learning_proposals`: `(id, organization_id, proposal_type, evidence_refs JSONB, proposed_patch JSONB, evaluation_score, status, reviewed_by, applied_version, created_at, updated_at)`.
   - `sync_change_log`: `(seq BIGSERIAL, organization_id, entity_type, entity_id, op, payload_digest, changed_at)` for incremental KMP/mobile synchronization.
