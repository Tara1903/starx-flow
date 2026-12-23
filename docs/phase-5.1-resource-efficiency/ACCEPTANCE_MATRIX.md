# Acceptance Matrix — Phase 5.1 (`M17` Targets & Weighted Rubric)

## 1. Initial Quantitative Targets

| Target ID | Metric | M02 Baseline (`2026-12-23T10:13Z`) | Target | Status |
|---|---|---|---|---|
| `T-01` | Avoidable idle DB writes | `workspace_insights`: `38,756` upd/12 rows; `autopilot`: `5,112` upd/1 row; `cron.job_run_details`: `7,200` DML/day | **`-90%`** | `PLANNED (M00 GATE)` |
| `T-02` | Idle scheduler DB operations | `1,440` `invoke` calls/day + 9 unconditional subsystems (`4,353.2 s` top-13 CPU) | **`-70%`** | `PLANNED (M00 GATE)` |
| `T-03` | Redundant unchanged-value updates | `workspace_insights` & `autopilot_scheduler_state` unconditional bumps | **`-95%`** | `PLANNED (M00 GATE)` |
| `T-04` | Connect DB round trips (authZ hot path) | `5–7` sequential HTTP PostgREST round trips | **`-60%`** | `PLANNED (M00 GATE)` |
| `T-05` | App-controlled temporary IO | `424.03 MiB` visible (`0.304%` of `136.21 GiB` lifetime; `99.70%` unattributed) | **`-90%`** app-controlled | `PARTIAL BASELINE (NEED 24H DELTA)` |
| `T-06` | WAL on amplified workloads | `143.73 MiB` / `179.18 MiB` (`80.21%`) from cron + invoke + insights | **`-50%`** | `PLANNED (M00 GATE)` |
| `T-07` | Idle dashboard / widget requests | Unfiltered Realtime + `6s` fallback poll + unguarded `20s` presence ping | **`-70%`** | `PLANNED (M00 GATE)` |
| `T-08` | Lightweight hosted MCP p95 (stretch) | `3,007–4,304 ms` (`bom1` ↔ `ap-northeast-1`) | **`250–500 ms`** stretch | `PLANNED (M08/M12)` |
| `T-09` | `net._http_response` relation size | **`99.31 MiB`** (`66.86%` of DB, `339.6×` bloat on `pg_net 0.20.0`) | `< 5 MiB` post-patch | `OWNER_GATE (M18)` |
| `T-10` | Security, RLS, tenant isolation, fencing | Phase 5 verified (`100%`) | **`100%`** zero regression | `PROTECTED` |
| `T-11` | Additional expenditure | `₹0` | **`₹0`** | `ENFORCED` |

## 2. Weighted Scoring Rubric (Sec. 22 — Target `>= 9.7/10`)

| Dimension | Weight | Current M00–M02 Planning Status | Final Score |
|---|---|---|---|
| Root cause & attribution honesty | 15% | Baseline + honest attribution gap documented | *Pending M19* |
| Database & temporary IO efficiency | 20% | Not yet implemented (M00 gate) | *Pending M19* |
| Scheduler & write amplification | 20% | Not yet implemented (M00 gate) | *Pending M19* |
| API & network performance | 15% | Not yet implemented (M00 gate) | *Pending M19* |
| Security, correctness & durability | 15% | Baseline protected; zero edits made | *Pending M19* |
| Scalability & resource tests | 10% | Strategy defined | *Pending M19* |
| Observability & release readiness | 5% | Runbook & baseline query ready | *Pending M19* |

## 3. Owner Decisions Required for M00 Approval
1. **Approve `pg_cron` cadence:** `*/5 * * * *` (recommended, cuts `cron.job_run_details` WAL by `80%`, `≤5 min` SLA) vs `*/2 * * * *` vs `*/1 * * * *` (only if Supabase permits `cron.log_run = off`).
2. **Approve scheduler consolidation:** Keep `pg_cron` as sole operational trigger; convert GHA `cron-process-jobs.yml` to manual/`1×/day` PQC `?dry_run=1` canary; confirm disposition of `vercel.json` daily `0 8 * * *` cron (remove vs heartbeat).
3. **Approve retention windows:** `cron.job_run_details` = `7 days`, `scheduler_dispatch_receipts` = `14 days` (operational telemetry only, zero customer/audit deletion).
4. **Provide Dashboard evidence (read-only):** Hourly Disk IO Budget / IOPS graph around `2026-12-23 10:00 UTC`, compute tier (Nano/Micro), `pg_net >= 0.20.3` availability, and Vercel Function region/usage summary.
5. **Confirm whether to benchmark `bom1` → `hnd1` region alignment in M12** (optional `₹0` latency improvement for Connect, subject to India SSR TTFB check).
6. **Confirm approval to begin M03–M15 local engineering** (production migrations & deployment still require separate M16 authorization!).
