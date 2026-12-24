# Performance & Resource Efficiency Budgets — Phase 6 (M26.1 Measured)

## 1. Non-Negotiable Phase 5.1 Preservation Rules
- **ZERO** increase in idle database queries, writes, or `pg_cron` dispatches (preserve `0` idle HTTP receipts / 10m window!).
- **ZERO** global PostgreSQL config changes (`work_mem`, `wal_buffers`, etc.).
- **ZERO** unindexed polling loops or unscoped Realtime subscriptions.
- **ZERO** `window.location.reload()` on workspace switch.
- **ZERO** eager internal probes (`GET /api/sales/v1/capabilities?probe=1` removed).

## 2. Measured Local Runtime vs. Targets (`tests/phase6-m261/run.mjs`)
| Metric | Pre-Phase 6 Baseline | Target Budget | M26.1 Local Measured Result |
|---|---|---|---|
| Idle 5s background API requests | Polling risk | **`0`** | **`0` API requests** (PASS) |
| Idle 5s background DB operations | Polling risk | **`0`** | **`0` DB ops** (PASS) |
| Workspace switch full page reload | `100%` (`reload()`) | **`0` reloads** | **`0` reloads** (`INR`/`USD` switch verified `200`/`200`, PASS) |
| Entitlement broadcast on switch | Double fetch via `broadcastEntitlementsRefresh()` | **`1` fetch per load** | **Redundant broadcast removed** in `WorkspaceContextProvider` |
| Initial `/dashboard` API calls (Overview mount) | Unbundled + Sales probe + duplicate hydration | `<= 3` (stretch) | **20** pre-dedupe (`workflows`/`agents`/`memories`/`goals` hit 2x) → `lastHydratedUserId` dedupe added in `authStore.ts` to eliminate double hydration |
| Initial `/dashboard` DB ops (fixture HTTP calls) | Unmeasured | Track baseline | `125` local fixture ops pre-dedupe (`rpc/get_organization_entitlements_snapshot` returned `404` in fixture causing fallback table reads — lower on hosted PG) |
| Idle Realtime channels per customer tab | `2` (`inbox` + unscoped `public:execution_logs`) | **`1` org-scoped** | `inbox_changes:${orgId}` + `user_id`-scoped `execution_logs` (deferred Medium #5) |
| Global fonts loaded on `/dashboard` | **9 families** | `<= 3 families` | **2 dashboard families (`Geist`, `Geist_Mono`)**; 6 editorial fonts `preload: false` |
| Phase 5.1 PGlite 1m/2m/5m scheduler benchmark | — | Maintain 1m gated | **`4/4 PASS`** (`idleHeartbeatWritesPerDay: 96`, `pgNetHttpPostsPerDayIdle: 97`) |
| Production build size/routes | `322` static | No regression | **`324/324` static/SSG + dynamic + Proxy** |

## 3. Ongoing Phase 5.1 Incident Honesty
- Quiet 24h DB observation (`T_obs0 = 2026-12-23T12:15:32Z`, reviewable `>= 2026-12-24T17:45:32+05:30`) was **never disturbed** by M26.1.
- Ongoing `+7.17 GiB/day` active temp IO is tracked separately under Phase 5.1.
- **Never** claim hosted latency or Disk IO improvements solely from local PGlite measurements; re-benchmark live `hnd1` only after M27 owner approval & M28 release.
