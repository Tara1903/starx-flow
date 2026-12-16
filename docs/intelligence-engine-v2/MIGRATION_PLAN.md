# Intelligence Engine 2.0 Migration Plan

## Local Chain (6 Additive SXIE Migrations over 74 Baseline = 80 Total)
1. `20261211010000_sxie_v2_core_foundation.sql`: Provenance columns on `knowledge_documents` + 10 RLS-protected SXIE tables (`workspace_knowledge_conflicts`, `kg_entities`, `kg_edges`, `sxie_memories`, `sxie_execution_plans`, `sxie_action_executions`, `workspace_event_outbox`, `workspace_insights`, `learning_proposals`, `sync_change_log`) with static `ENABLE ROW LEVEL SECURITY` and least-privilege grants referencing `private.auth_user_org_ids()`.
2. `20261211020000_sxie_v2_grounded_workspace_search.sql`: `sxie_search_workspace_knowledge` membership-verified workspace FTS RPC.
3. `20261211030000_sxie_v2_outbox_leases.sql`: Lease tokens, `sxie_enqueue_event`, `sxie_claim_events` (`FOR UPDATE SKIP LOCKED`), and exponential-backoff `sxie_settle_event`.
4. `20261216163020_sxie_workspace_knowledge_publication.sql`: Restrictive personal write policies, `sxie_request_fingerprint`, `publication_audience`, `sxie_store_workspace_knowledge`, and transactional `sxie_publish_workspace_knowledge`.
5. `20261216163152_sxie_knowledge_outbox_projection.sql`: Document-scoped graph FK cleanup, `sxie_drain_knowledge_publications`, `sxie_workspace_knowledge_evidence`, and audited `sxie_replay_knowledge_publication`.
6. `20261217010000_sxie_v2_complete_intelligence.sql`: Conflict lifecycle columns/constraints (`under_review`, `resolved`, `dismissed`, `rolled_back`), `pending_task` + `provenance_actor` memory constraints, `sxie_resolve_knowledge_conflict` (with graph invalidation/rollback + `sync_change_log` write), `sxie_customer_grounded_knowledge`, and `sxie_cancel_outbox_event`.

## Reconciliation & Deployment Prerequisite (Hosted Supabase)
- Hosted project (`iotuxpcqewdzvqzncpad`, PostgreSQL 17.6) remains unmodified (previously reported 34 hosted ledger entries ending at `20261210020000` vs 80 local migrations).
- **Mandatory before production apply:** Take a database snapshot/backup on Supabase, reconcile the hosted `supabase_migrations.schema_migrations` ledger against the 74 baseline + 6 SXIE files on an authorized maintenance window with explicit owner sign-off, then verify post-apply RLS & Security Advisor cleanly.
