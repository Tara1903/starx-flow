# Resource Consumption Map

Maps every major StarX Flow resource domain across storage, WAL, DB CPU, HTTP/network, and client polling using strictly verified read-only measurements (`2026-12-23T10:13Z–10:14Z`).

## 1. End-to-End Resource Flow

```text
[pg_cron * * * * *] (1,440/day)
   ├─► 5 DMLs/min on cron.job_run_details ──────────► 99.34 MiB WAL (55.44%) + 12.35 MiB table (8.32% DB)
   └─► invoke_starx_receptionist_worker() ──────────► 27.11 MiB WAL (15.13%) + 1,656.3 s CPU + 43.0M buf hits
         ├─► INSERT scheduler_dispatch_receipts ────► 1.55 MiB table (5,401 rows since Dec 19)
         └─► net.http_post() via pg_net 0.20.0 ─────► net.http_request_queue (71,690 ins)
               │                                      net._http_response: 99.31 MiB (66.86% DB) for 0.29 MiB live!
               ▼
[Vercel /api/cron/process-jobs] (also hit by GHA */5 throttled ~4/day + Vercel 0 8 * * *)
   ├─► accept/complete_scheduler_dispatch ──────────► 1.32 MiB WAL (4,491 calls)
   └─► Promise.allSettled([9 unconditional subsystems]):
         1. processDueJobBatch -> claim_receptionist_jobs (71,748 calls, 542.0 s CPU)
         2. purge_expired_intake_submissions (29,853 calls, 587.7 s CPU)  ← retention running 1/min!
         3. MetaCatalogService.syncDueCatalogs (meta_catalogs 28,559 seq scans on 3 rows)
         4. sxie_drain_knowledge_publications (7,231 calls, 165.2 s CPU)
         5. drainSxieBackgroundWork:
              • select_sxie_background_workspaces (4,493 calls, 166.6 s CPU, 4.01M buf hits!)
              • per org: sweep + 2 reconcile RPCs (468,596 calls, 754.4 s CPU)
              • per org: sxie_claim_events (154,206 calls, 253.2 s CPU)
              • per org: 8 COUNT queries + listOpenConflicts
              • per org: workspace_insights upsert (38,756 upd on 12 rows = 17.29 MiB WAL = 9.65%!)
         6. reconcile_stale_ai_turns
         7. runKeyAndLogMaintenance (37,304 purge RPC calls, 227.7 s CPU) ← retention running 1/min!
         8. executeDueWebsitePublications
         9. runAutopilotProactiveTick (5,112 upd on 1 row = 0.95 MiB WAL + policy scan)
```

## 2. Pareto Share Summary

| Domain | Verified Primary Consumer | Share of Total |
|---|---|---|
| **DB Storage (`148.53 MiB`)** | `net._http_response` (`99.31 MiB`) + `cron.job_run_details` (`12.35 MiB`) + `scheduler_dispatch_receipts` (`1.55 MiB`) | **`76.22%`** |
| **WAL (`179.18 MiB`, 49.86d)** | `cron.job_run_details` (`99.34 MiB`) + `invoke_starx_receptionist_worker` (`27.11 MiB`) + `workspace_insights` (`17.29 MiB`) | **`80.21%`** |
| **WAL (incl. receipts + autopilot)** | Above + `complete_scheduler_dispatch` (`1.32 MiB`) + `autopilot_scheduler_state` (`0.95 MiB`) | **`81.48%`** |
| **DB Exec Time (top 13 cron/RPCs)** | All 13 top entries are background cron/worker/retention RPCs | **`4,353.2 s`** (~`72.6 min`) |
| **Temp IO (`136.21 GiB` lifetime)** | `pg-meta` introspection (`409.08 MiB`) + monitoring (`14.95 MiB`) visible in `pg_stat_statements`; **remainder unattributed** | `0.304%` attributed / **`99.70%` unattributed** |
| **Connect API Latency (`bom1`→Tokyo)** | 5–7 sequential cross-region HTTP DB hops per request (`authContext.ts` + `enforceEntitlement.ts`) | `~2.2–2.6 s` p50 |
| **Client Idle Network** | `dashboardStore.ts` unfiltered Realtime + `6s` visible poll; `ConversationThread.tsx` unguarded `20s` presence ping; `WebChatWidget.tsx` / `widget.js` `15s` visibility-guarded poll | Amplifies linearly with open tabs |

## 3. Non-Issues Verified (Do Not Waste Optimization Effort)
- `KPIGrid.tsx:42` `setInterval`: local UI counter easing only, zero DB/network calls.
- Buffer cache hit ratio: `99.9989%` — working set fits comfortably in `shared_buffers = 224MB`.
- Deadlocks: `0`.
- Missing indexes on tiny tables (`leads`, `conversations`, `meta_catalogs`, `autopilot_scheduler_state`): PG correctly prefers seq scans.
