# Query and Index Optimization (M09)

Static schema count: **`198` tables, `329` `CREATE INDEX` statements** across `123` migrations.
Complete runtime index catalog & duplicate/prefix audit executed against local PostgreSQL 17.12 in `evidence/phase53-index-audit.json` (never dropping indexes blindly on short observations; uniqueness and RLS indexes preserved).

Targeted additive indexes added only where PG17.12 `EXPLAIN (ANALYZE, BUFFERS, WAL)` justifies write cost:
1. `idx_scheduler_dispatch_completed_age ON public.scheduler_dispatch_receipts (dispatched_at, id) WHERE outcome = 'completed'` — keeps daily retention strictly bounded without scanning active `accepted`/`dispatched`/`failed` rows.
2. `idx_knowledge_docs_org_title_active ON public.knowledge_documents (organization_id, title) WHERE status = 'indexed' AND source_status = 'active'` — fast lookup for unchanged-document SHA-256 deduplication.
3. `idx_conversation_presence_expires ON public.conversation_presence (conversation_id, expires_at)` — keeps collision-state lookups index-only and cheap. (Checked against existing table DDL before creating!)
4. `idx_autopilot_policies_active_l5 ON public.autopilot_policies (organization_id) WHERE scope_level IN ('organization','workspace') AND status = 'active' AND max_autonomy_level >= 5 AND emergency_paused = false` — makes the 1-minute scheduler idle gate a single tiny index probe.

Any candidate index removals are documented strictly as owner-reviewed recommendations with write-cost vs rare-query tradeoffs — zero destructive drops applied automatically.
