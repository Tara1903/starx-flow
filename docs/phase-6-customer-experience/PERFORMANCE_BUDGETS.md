# Performance & Resource Efficiency Budgets — Phase 6

## 1. Non-Negotiable Phase 5.1 Preservation Rules
- **ZERO** increase in idle database queries, writes, or `pg_cron` dispatches (preserve `0` idle HTTP receipts / 10m window!).
- **ZERO** global PostgreSQL config changes (`work_mem`, `wal_buffers`, etc.).
- **ZERO** unindexed polling loops or unscoped Realtime subscriptions.
- **ZERO** `window.location.reload()` on workspace switch.
- **ZERO** eager internal probes (remove `DashboardSidebar.tsx:46` `GET /api/sales/v1/capabilities?probe=1`).

## 2. Measurable Local & Hosted Budgets
| Metric | Pre-Phase 6 Baseline (Audit) | Phase 6 Target Budget |
|---|---|---|
| Initial `/dashboard` API requests (Overview mount) | ~10+ unbundled requests + Sales probe + duplicate workspace/entitlement reads | **`<= 3` parallel calls** (`workspaces/context`, `overview BFF`, `inbox initial`) |
| Entitlement fetches per shell navigation | Multiple via `useEntitlements` mounts | **`1` per workspace load / explicit refresh** |
| Workspace switch full page reload | `100%` (`window.location.reload()`) | **`0` reloads** (clean React/Zustand transition) |
| Idle Realtime channels per customer tab | `2` (`inbox_changes:${orgId}` + unscoped `public:execution_logs`) | **`1` org-scoped channel** (`inbox_changes:${orgId}`) |
| Idle background writes (unchanged state) | Phase 5.1 = `0` receipts/10m | **`0` additional idle writes** |
| Search debounce & result cap | Check current debounce; `.limit(5)` per entity | **`>= 250ms` debounce, min 2 chars, abort stale, cap `<= 5/type`** |
| Global fonts loaded on `/dashboard` | **9 families** in root `layout.tsx` | **<= 3 families** on operational routes (if marketing fonts scoped in D-601) |
| Client JS initial route chunk | Measure baseline during M22 | **No regression; lazy-load all heavy sections & charts** |
| Dashboard CSS backdrop-blur | Globally clamped `3px–8px` | **Keep clamp; zero blur > 8px in operational chrome** |

## 3. Ongoing Phase 5.1 Incident Honesty
- Quiet 24h DB observation (`T_obs0 = 2026-12-23T12:15:32Z`) MUST complete undisturbed.
- Ongoing `+7.17 GiB/day` temp IO is tracked separately under Phase 5.1; **never** claim hosted performance improvements solely from local PGlite or simulated builds!
- Re-benchmark live `hnd1` endpoints ONLY after M27 owner approval & M28 controlled release.
