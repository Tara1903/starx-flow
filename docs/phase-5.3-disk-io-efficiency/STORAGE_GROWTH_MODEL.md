# Storage Growth Model (M08)

Models growth drivers per workspace and globally (populated with exact PG17.12 measured row/index/TOAST bytes in M02 & M16):
- **Fixed operational overhead (independent of customers):** `cron.job_run_details` (~1,440 rows/day × ~144 B logical ≈ 207 KB/day, drained at ≤3,000 rows/day once prod retention authorized), `scheduler_dispatch_receipts` (drops sharply once idle 15m timers are predicate-gated!).
- **Linear per active workspace:** `organizations`, `organization_members`, `subscriptions`, `business_receptionist_profiles`, `connected_accounts` (single row/provider; `connected_channels` customer dual-write eliminated).
- **Linear per business event:** `conversations`, `messages`, `leads`, `appointments`, `orders`, `ai_intelligence_traces`, `execution_logs`, `workspace_event_outbox`.
- **Linear per unique knowledge document:** `knowledge_documents`, `knowledge_chunks` (768-dim JSON embedding vectors preserved untouched; unchanged `(org, title, content)` re-ingest deduplicated in M12!).
- **Ephemeral operational state:** `conversation_presence` (1 row per active `(conversation_id, agent_id)`, throttled writes + eligible for expired-row purge), `net._http_response` (managed by `pg_net` 6h TTL).

Exact measured bytes/workspace at `0 / 1 / 10 / 100 / 1000` simulated workspaces recorded in `evidence/phase53-scale-bench.json`.
