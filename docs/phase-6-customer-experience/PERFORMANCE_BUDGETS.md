# Performance & Resource Efficiency Budgets — Phase 6 (M26.1 Measured)

## 1. Non-Negotiable Phase 5.1 Preservation Rules
- **ZERO** increase in idle database queries, writes, or `pg_cron` dispatches (preserve `0` idle HTTP receipts / 10m window!).
- **ZERO** global PostgreSQL config changes (`work_mem`, `wal_buffers`, etc.).
- **ZERO** unindexed polling loops or unscoped Realtime subscriptions.
- **ZERO** `window.location.reload()` on workspace switch.
- **ZERO** eager internal probes (`GET /api/sales/v1/capabilities?probe=1` removed).

## 2. Measured Local Runtime vs. Targets (`tests/phase6-m263/run.mjs` & `m26.2`)
| Metric | M26.2 Baseline | Target Budget | M26.3 Local Measured Result |
|---|---|---|---|
| Initial `/dashboard` API requests | `20` (`2×` on 6 endpoints) | Zero duplicates | **`14` (`-30.0%`, `1×` every endpoint!)** |
| Initial `/dashboard` fixture DB ops | `125` | Reduce fan-out | **`101` (`-19.2%`)** (`organization_members 20→14`, `organizations 13→10`, remaining handed off to Phase 5.2) |
| Realtime WS reconnect backoff (`120s`) | `12` (`10s` flat) | Bounded backoff | **`6` (`-50.0%`, `1→2→5→10→30→60s` cap)**, `0` HTTP / `0` DB ops |
| **5m Visible / 5m Hidden / 25s Hidden Conv.** | — | **`0` HTTP / `0` DB** | **`0` HTTP API / `0` DB ops / `0` unchanged writes** (M26.2 10m baseline) |
| Route-loaded JS (`encodedKiB` / `decodedKiB`) | `446` build files total (`5.96 MiB` all 324 routes) | No WebGL leak | `businessOs` `441.5 / 1,496.4 KiB` (`42` scripts), `autopilot` `428.0 / 1,450.5 KiB` (`40`), `workforce` `501.3 / 1,724.0 KiB` (`45`), `connect` `506.7 / 1,741.8 KiB` (`46`); **`hasThreeOrWebglChunk: false`** on all 4 |
| Light-mode composited AA contrast | `59` failures | **`0` failures** | **`0/186` Business OS light, `0/60` Connect light** |
| Mobile `390×844` topbar/checklist targets | `10` `< 36px` | Comfortable targets | Topbar & checklist bumped to `36×36px` / `32px`; `5` visible inline/checkbox `< 24px` remain documented |
| Phase 5.1/5.2 Coordination | — | Do not duplicate | Handed off in [`PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md`](./PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md) |

## 3. Ongoing Phase 5.1 Incident Honesty (`t-obs24`, `30.421h`)
- Scheduler gate **verified live** (`-93.2%` idle HTTP dispatches, `-87.5%` heartbeats, `0` rollbacks, `1` disk block read).
- Active **`6.52 GiB/day` temp IO** (`+8.26 GiB`, `99.95%` unattributed) remains **`CONDITIONAL / OPEN`** under Phase 5.1.
