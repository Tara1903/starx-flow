# Performance Test Strategy

**Absolute Rule:** ZERO load testing, ZERO `EXPLAIN ANALYZE`, and ZERO destructive benchmarks against production `iotuxpcqewdzvqzncpad`.

## 1. Local Isolated Benchmarks (M10–M11)

1. **Idle Scheduler Simulation (Local PG17):**
   - Seed 0 due jobs, 0 due events, 0 due CMS items, 0 due catalogs, 0 Level-5 orgs.
   - Invoke `invoke_starx_receptionist_worker()` 60 simulated cycles.
   - Assert: `0` `net.http_post` calls, `0` `scheduler_dispatch_receipts` inserts, `0` Vault decrypts, `< 2 ms` mean execution.
2. **Due-Work Dispatch Proof (Local PG17):**
   - Insert 1 due item into *each* queue type individually (`receptionist_jobs` pending, expired processing lease, `workspace_event_outbox`, `cms_publication_schedules` scheduled & expiring, `meta_catalogs` due, `sxie` 15-min slot, daily maintenance slot).
   - Assert: **100%** of queue types trigger dispatch on the very next gate check.
3. **Write Amplification Proof (Local PG17):**
   - Seed 12 open `workspace_insights` rows and 1 `autopilot_scheduler_state` row.
   - Run 60 unchanged evaluation ticks.
   - Measure `pg_stat_user_tables.n_tup_upd` and `pg_stat_wal.wal_bytes` delta (on local test DB only!).
   - Assert: `workspace_insights` updates reduced `>= 95%`, `autopilot_scheduler_state` updates reduced `>= 90%`.
4. **Connect AuthZ Round-Trip & Security Parity (Local PG17 + Next Test Server):**
   - Compare before (`5–7` sequential PostgREST hops) vs after (`1` atomic RPC) using request spy counters.
   - Re-run full Connect security tests: expired token, revoked token, revoked grant, suspended client, removed member, role downgrade (`owner → viewer`), `workspace_api` vs platform key separation, RFC 8707 audience mismatch, OAuth code/RT race conditions, atomic rate-limit 429 fail-closed.
5. **Client Polling & Realtime (Unit / Headless Browser Local):**
   - Verify `dashboardStore.ts` subscribes with `organization_id=eq.<id>`, ignores other orgs, debounces burst events (`>= 250ms`), and reduces idle fallback polling when Realtime is connected.
   - Verify `ConversationThread.tsx` sends `0` presence pings while `document.visibilityState === 'hidden'`.
   - Verify `WebChatWidget.tsx` / `widget.js` maintain `document.hidden` + closed-panel guards and apply idle backoff.
6. **Temp IO & Query Plans (Local PG17):**
   - Run `EXPLAIN (ANALYZE, BUFFERS)` **only locally** on `select_sxie_background_workspaces`, `get_starx_cron_diagnostics`, `claim_receptionist_jobs`, `sxie_claim_events`, and any large sort/join query under `work_mem = 2184kB`.

## 2. Production Read-Only Verification (M03 & M17 Post-Release)
- **Zero-reset 24-hour deltas:** Capture read-only JSON snapshots at `T0` and `T0 + 24h` comparing `wal_bytes`, `temp_bytes`, `temp_files`, `cron.job_run_details` count/bytes, `scheduler_dispatch_receipts` count/bytes, `net._http_response` bytes, `workspace_insights.n_tup_upd`, `autopilot_scheduler_state.n_tup_upd`, and `pg_stat_statements` delta calls/total_exec_time.
- **Hosted Connect warm perf (`n=10`):** Same low-impact read-only probe methodology as M27 (`mcpInit`, `mcpToolsList`, `mcpReadPlans`, `devApiPlans`) — never load testing!
