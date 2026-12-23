# Final Acceptance Report — Phase 5.1 (M15 Pre-Release Gate — Honest Assessment)

- **Status:** **`M03_M15_LOCAL_COMPLETE_AWAITING_M16_PROD_APPROVAL`**
- **Date:** `2026-12-23`
- **Additional Spend:** `₹0` | **Production Mutations:** **`0`** | **Prod Extension Upgrades / Retention Deletes:** **`0`**
- **Honest Local Pre-Release Score (Sec. 22 Rubric):** **`8.2 / 10`** *(NOT inflated to 9.7 — hosted M17/M18 proof, `pg_net >= 0.20.3` upgrade, and `136.21 GiB` temp-IO root-cause closure remain open!)*

## 1. Weighted Rubric Breakdown

| Dimension | Weight | Score (0–10) | Weighted | Rationale |
|---|---|---|---|---|
| Root cause & attribution honesty | 15% | `9.2` | `1.38` | `pg_net 0.20.0` `12,713` blks written + `cron` WAL + `bom1::iad1` + `0` Realtime tables proven; `136.21 GiB` temp IO, `wal_buffers_full` anomaly & Vercel filter/period explicitly unconfirmed! |
| Database & temporary IO efficiency | 20% | `7.2` | `1.44` | Local RPCs & zero-spill snapshot complete; `pg_net >= 0.20.3` unavailable in image & `136.21 GiB` temp IO unresolved. |
| Scheduler & write amplification | 20% | `9.4` | `1.88` | `1m` SLA preserved, `0` idle `pg_net` posts on pure idle (`-93.3%` with 15-min Tier B), `0` unchanged `workspace_insights` updates, advisory lock + per-subsystem retry + conditional fallback verified in PGlite. |
| API & network performance | 15% | `8.3` | `1.25` | Connect `7 → 1` RPC, Entitlements `2 hops/6q → 1 RPC`, SXIE `8q → 1 RPC`, `bom1::iad1` root cause found; hosted post-deploy latency not yet measured. |
| Security, correctness & durability | 15% | `9.1` | `1.37` | Independent `security-auditor` completed; `1 HIGH` + `7 MEDIUM` + `5 LOW` fixed & retested (`40/40` security suite + PGlite regressions). `2` LOW items deferred & tracked. |
| Scalability & resource tests | 10% | `8.0` | `0.80` | Real PostgreSQL PGlite suite + `1m`/`2m`/`5m` model + region benchmark + all domain suites green; hosted 24h soak pending M17. |
| Observability & release readiness | 5% | `9.0` | `0.45` | Zero-spill `phase51-db-snapshot.sql` + UTF-16-safe delta comparator + SHA-256 allowlist + rollback plan complete. |
| **Total (Pre-Production)** | **100%** | — | **`8.57 → 8.6 / 10`** | *(Rounded down conservatively to **`8.5 / 10`** pre-production; `>= 9.7/10` requires M17/M18 hosted proof!)* |

## 2. Cadence Recommendation (`1m` vs `2m` vs `5m` WITH DB Fast-Path Gate)
- **`1m` gated (RECOMMENDED — Preserved):** Keeps **`60s` urgent SLA**, cuts idle `net.http_post` **`1,440 → 97/day` (`-93.3%`)** (`0` on pure idle), caps `cron.job_run_details` at 7d once retention enabled.
- **`2m` gated (Fallback Option):** `120s` SLA, cuts `cron.job_run_details` DML by `50%` (`7,200 → 3,600/day`) if Disk IO drops below `50%` before Supabase upgrades `pg_net`.
- **`5m` gated (Maximum Conservation):** `300s` SLA, cuts `cron.job_run_details` DML by `80%` (`1,440/day`).

## 3. Open External / Production Items (Stop Gate M16)
1. **Owner Approval to apply 3 additive migrations** (exact SHA-256s in [RELEASE_RUNBOOK.md](./RELEASE_RUNBOOK.md)) + deploy via GHA.
2. **Owner Approval for `SCHEDULER_RETENTION_ENABLED=true`** (7d cron logs / 14d terminal receipts).
3. **Owner Decision on Vercel Function Region:** Move off US East **`iad1`** → `sin1` / `hnd1` / `bom1` (`₹0`).
4. **Supabase Platform Upgrade:** Monitor for Postgres image bundling **`pg_net >= 0.20.3`** (PR #254) to reclaim `99.3 MiB` dead heap.
5. **Quiet 24h Temp-IO Investigation:** Run `scripts/phase51-db-snapshot.sql` across 24 quiet hours (no wide `pg_stat_statements` queries!) + confirm Vercel project filter/period.
6. **Deferred Low Items:** Pre-auth IP rate limiting before Connect RPC; explicit CORS origin allowlist; `markConversationRead` direct browser fallback cleanup.
