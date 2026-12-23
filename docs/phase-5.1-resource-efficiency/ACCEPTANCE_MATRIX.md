# Acceptance Matrix (Updated M03–M15 Local Completion)

| ID | Target | Baseline | Local Result | Hosted Status |
|---|---|---|---|---|
| `T-01` | Avoidable idle DB writes | `workspace_insights` `38,836`, `autopilot` `5,146`, `cron` `7,200/d` | `0` unchanged `insights` updates; `97` vs `1,440` `pg_net` posts/d (`-93.3%`) | Pending M17 |
| `T-02` | Idle scheduler DB/HTTP ops | `1,440/d` + 9 subsystems | `0` HTTP on pure idle; `1/d` daily purges; `15m` Tier B; `1m` SLA kept! | Pending M17 |
| `T-03` | Redundant unchanged updates | `38,836` / `12` rows | **`-100%`** in PGlite (`50` unchanged ticks = `0` updates) | Pending M17 |
| `T-04` | Connect DB round trips | `5–7` sequential hops | **`1` atomic RPC** (`-83%` hops) | Pending M17 |
| `T-05` | App-controlled temp IO | `136.21 GiB` lifetime (`+118 MiB / 17.4m`) | Zero-spill `phase51-db-snapshot.sql` built; **quiet 24h delta still open** | **OPEN** |
| `T-06` | WAL on amplified workloads | `80.21%` cron+invoke+insights | Modeled `> -50%` on insights/invoke; `cron.log_run=on` (`postmaster`) caps min WAL unless cadence widened | Pending M17 |
| `T-07` | Idle dashboard/widget requests | `6s` poll + unguarded `20s` ping | `10s`/`30s` adaptive + `0` hidden presence + `15→60s` widget backoff + debounced Realtime | Pending M17 |
| `T-08` | Hosted MCP p95 (`250–500 ms` stretch) | `3,007–4,304 ms` (`bom1::iad1`) | Modeled `666ms` (`iad1` 1-RPC) / **`163–180ms`** (`hnd1`/`sin1`/`bom1` 1-RPC!) | Owner region gate |
| `T-09` | `net._http_response` size | `99.35 MiB` (`pg_net 0.20.0`) | `0.20.3` **not available** in image; idle growth stopped locally (`-93.3%`) | Owner/Supabase gate |
| `T-10` | Security, RLS, tenant isolation | `100%` | `security-auditor`: `1 HIGH` + `7 MEDIUM` + `5 LOW` fixed; `40/40` + PGlite PASS | Pending M17 |
| `T-11` | Additional spend | `₹0` | **`₹0`** | Enforced |

**Pre-Production Weighted Score:** **`8.5 / 10`** (honest; `>= 9.7/10` requires M17 hosted 24h delta + `pg_net >= 0.20.3` + temp-IO closure!).
