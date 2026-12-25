# Performance & Resource Efficiency Budgets — Phase 6 (M26.1 Measured)

## 1. Non-Negotiable Phase 5.1 Preservation Rules
- **ZERO** increase in idle database queries, writes, or `pg_cron` dispatches (preserve `0` idle HTTP receipts / 10m window!).
- **ZERO** global PostgreSQL config changes (`work_mem`, `wal_buffers`, etc.).
- **ZERO** unindexed polling loops or unscoped Realtime subscriptions.
- **ZERO** `window.location.reload()` on workspace switch.
- **ZERO** eager internal probes (`GET /api/sales/v1/capabilities?probe=1` removed).

## 2. Measured Local Runtime vs. Targets (`tests/phase6-m262/run.mjs`)
| Metric | Pre-Phase 6 Baseline | Target Budget | M26.2 Local Measured Result |
|---|---|---|---|
| **5m Visible Idle** (`/dashboard?section=overview`) | Polling risk | **`0` HTTP / `0` DB** | **`0` HTTP API / `0` DB ops / `0` unchanged writes** (`30` WS reconnects to missing local `/realtime/v1/websocket`) |
| **5m Hidden Idle** (`visibilityState='hidden'`) | Polling risk | **`0` HTTP / `0` DB** | **`0` HTTP API / `0` DB ops / `0` unchanged writes** (`30` WS reconnects) |
| **25s Hidden Conversations** | `10s` offline poll | **`0` HTTP / `0` DB** | **`0` HTTP API / `0` DB ops** (`4` WS reconnects) |
| Workspace switch full page reload | `100%` (`reload()`) | **`0` reloads** | **`0` reloads** (`USD`/`INR` `200`/`200`, `4` API reqs, `28` DB ops) |
| Initial `/dashboard` load | `6,040 ms` (M26.1) | Improve / track | **`3,466 ms`**, `20` API reqs (`2×` on 6 hydration endpoints), `125` fixture DB ops |
| Static JS chunks (`.next/static/chunks`) | Unmeasured | Track | **`446` JS files, `5.96 MiB` total**; largest `app/page-*.js` (`782 KB`) |
| Idle Realtime channels per customer tab | `2` (unscoped) | Scoped + guarded | `inbox_changes:${orgId}` + `execution_logs:${userId}` (`realtime-verification.ts` **`10/10 PASS`**) |
| Global fonts loaded on `/dashboard` | **9 families** | `<= 3 families` | **2 dashboard families (`Geist`, `Geist_Mono`)**; `workforceMonoFont = "Geist Mono"` verified |
| Phase 5.1 PGlite 1m/2m/5m scheduler benchmark | — | Maintain 1m gated | **`4/4 PASS`** |

## 3. Ongoing Phase 5.1 Incident Honesty (`t-obs24`, `30.421h`)
- Scheduler gate **verified live** (`-93.2%` idle HTTP dispatches, `-87.5%` heartbeats, `0` rollbacks, `1` disk block read).
- Active **`6.52 GiB/day` temp IO** (`+8.26 GiB`, `99.95%` unattributed) remains **`CONDITIONAL / OPEN`** under Phase 5.1.
