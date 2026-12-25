# Write Amplification Audit (M05)

Static scan found `81` `.upsert(`, `169` `.insert(`, and `358` `.update(` calls in `src/`. Already eliminated in Phase 5.1 (`upsert_workspace_insights_if_changed`) and Phase 5.3 §1 (customer `connected_channels` dual-write).

Remaining high-frequency Phase 5.3 targets:
1. **`conversation_presence`:** Upsert runs every 20s even on hidden tabs and even when updated <15s ago. Fix: visibility-pause + 25s active interval + SQL `WHERE last_seen_at < now - interval '15 seconds'` (or `agent_name IS DISTINCT FROM`) via additive RPC `upsert_conversation_presence_if_stale`.
2. **`scheduler_health_state` + `autopilot_scheduler_state` + `scheduler_dispatch_receipts`:** Unconditional 15m ticks write to all 3 tables + `net._http_response` even with zero active Level-5 orgs / pending work. Fix: predicate-gate `sxieSweep` and `autopilot` in `get_scheduler_due_subsystems`.
3. **`knowledge_documents` + `knowledge_chunks`:** Unchanged re-ingest writes full doc + all chunk rows + embeddings. Fix: tenant-scoped SHA-256 `content_hash` short-circuit.
4. **HOT update check:** Verify heap fillfactor / non-indexed column updates on `scheduler_health_state` and `conversation_presence` in local PG17.12 (`pg_stat_user_tables.n_tup_hot_upd`).

Audit records, billing ledger, approvals, and unresolved outcomes are preserved verbatim.
