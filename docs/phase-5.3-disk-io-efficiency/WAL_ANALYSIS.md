# WAL Analysis (M06)

Always distinguish:
1. **Per-workload WAL generated** (`EXPLAIN (ANALYZE, WAL)` `WAL Bytes` / `WAL Records` / `WAL FPI`).
2. **Allocated WAL directory size** (~96 MB historical snapshot, governed by `min_wal_size`/`max_wal_size`/checkpoint config).
3. **Provider-retained WAL** (PITR / replication / archive requirements).

Primary application-owned WAL generators targeted in Phase 5.3:
- Unconditional 15-min `sxieSweep` + `autopilot` dispatches (receipts + `scheduler_health_state` + `autopilot_scheduler_state` + `cron.job_run_details` + `net._http_response`).
- 20s `conversation_presence` upserts on hidden & active tabs (unconditional writes even unchanged within 15s).
- Legacy `connected_channels` dual-writes (eliminated for customer workspaces in §1!).
- Unchanged `knowledge_documents` + `knowledge_chunks` re-inserts (content-hash skip in M12).
- `sxieWorker` calling 3 mutating/scanning RPCs across empty/idle orgs.

All durability guarantees remain intact: no `UNLOGGED` authoritative tables, no `synchronous_commit=off`, no `fsync=off`, no global checkpoint edits.
