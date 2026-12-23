# Resource Consumption Map (Updated M03–M15)

| Layer | Before Phase 5.1 (Measured) | After Phase 5.1 Local Design (Verified / Modeled) |
|---|---|---|
| **Primary `pg_cron` cadence** | `* * * * *` (`1,440/day`) | **`* * * * *` preserved** (`60s` urgent SLA intact!) |
| **Idle `net.http_post` (`pg_net 0.20.0`)** | `1,440/day` (`99.32 MiB` / `12,713` blks written!) | **`97/day`** (`-93.3%`: 15-min Tier B sweeps + 1 daily; `0` on pure idle!) |
| **`pg_net` HTTP response JSON body** | `854 B` avg (`+1,103 B` headers) | **`~75–95 B`** slim JSON (`-89%` body bytes; `?verbose=1` kept for debug) |
| **GHA & Vercel fallback triggers** | Independent full-workload overlaps | **Conditional recovery only** (`fallbackOnly: true` exits `200` when primary healthy!) |
| **`cron.job_run_details` DML** | `7,200/day` (`12.34 MiB` heap, unbounded) | `7,200/day` (`1m`), `3,600` (`2m`), `1,440` (`5m`); capped at **7d** once `SCHEDULER_RETENTION_ENABLED=true` |
| **Retention purges (`intake`/`keys`/`audit`)** | `1,440/day` (`815.5 s` top-13 CPU) | **`1/day`** (`-99.9%` calls) |
| **`workspace_insights` idle updates** | `38,836` upd on `12` rows (`17.29 MiB` WAL) | **`0` unchanged updates** (`IS DISTINCT FROM` + 24h heartbeat, PGlite verified!) |
| **`autopilot_scheduler_state` idle writes** | `5,146` upd on `1` row (`2/min`) | **`1` atomic lease / 15-min tick** (`-93%+` writes; stronger fencing!) |
| **`sxieWorker` anomaly counts/org** | `8` parallel PostgREST `COUNT` HTTP calls | **`1` atomic RPC** (`-87.5%` HTTP hops/org) |
| **Entitlements lookup (22+ callers)** | `2` sequential hops (`6` table queries) | **`1` atomic RPC** (`-50%` hops, `-83%` PostgREST queries) |
| **Connect `/api/mcp` & REST authZ** | `5–7` sequential HTTP hops (`iad1`→Tokyo) | **`1` atomic RPC** (`-83%` hops, debounced API-key `last_used_at` >5m) |
| **Dashboard inbox polling** | `6s` visible poll + unfiltered Realtime + direct browser DB fallback | `10s` visible (`30s` when Realtime `SUBSCRIBED`) + UUID-scoped Realtime + `350ms` debounce + safe API error revert |
| **Admin Realtime bursts** | Immediate un-debounced 7-table refetches | `750ms` coalescing debounce + hidden-tab skip |
| **Conversation presence ping** | `20s` continuous even in hidden tabs | `visibilityState === 'visible'` gated (`0` hidden-tab pings) |
| **Web chat widget (`WebChatWidget` / `widget.js`)** | `15s` visibility-guarded poll | Adaptive backoff **`15s → 30s → 60s`** (resets on open/new message) |
| **Supabase Free RAM / Disk IO Balance** | `69%` RAM, `70%` Disk IO (declining Dec 16–23) | Monitor 24h post-release; `pg_net >= 0.20.3` upgrade needed for permanent heap reclaim |
| **Vercel *(filter/period unverified)*** | `2.5 GB` FDT, `987.42 MB` FOT, `232K` CDN, `75.6K` ISR reads | Confirm project filter + region move off `iad1` |
| **Historical Temp IO** | `136.21 GiB` lifetime (`+117.98 MiB` in `17.4m` T0→T1) | Open — quiet 24h snapshot using zero-spill `scripts/phase51-db-snapshot.sql` |
