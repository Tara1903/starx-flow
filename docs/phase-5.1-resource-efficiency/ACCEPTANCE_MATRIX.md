# Acceptance Matrix (Updated 30.421h `t-obs24` Review — `CONDITIONAL`)

| ID | Target | Baseline | Local Result | Hosted Status (`t-obs24`, `30.421h`) |
|---|---|---|---|---|
| `T-01` | Avoidable idle DB writes | `workspace_insights` `38,836`, `autopilot` `5,146`, `cron` `7,200/d` | `0` unchanged `insights` updates; `97` vs `1,440` `pg_net` posts/d (`-93.3%`) | **PASS** (`+124` `http_request_queue` = `~97.8/d`, `-93.2%`; `autopilot` `+228` = `~7.5/hr`, `-87.5%`; `insights` `+3 ins / +9 upd`) |
| `T-02` | Idle scheduler DB/HTTP ops | `1,440/d` + 9 subsystems | `0` HTTP on pure idle; `1/d` daily purges; `15m` Tier B; `1m` SLA kept! | **PASS** (`124` dispatches, `124` receipts `1:1`, `0` rollbacks) |
| `T-03` | Redundant unchanged updates | `38,836` / `12` rows | **`-100%`** in PGlite (`50` unchanged ticks = `0` updates) | **PASS** (`workspace_insights` `0` byte growth) |
| `T-04` | Connect DB round trips | `5–7` sequential hops | **`1` atomic RPC** (`-83%` hops) | Deployed (`hnd1`); auth multi-query timing pending |
| `T-05` | App-controlled temp IO | `136.21 GiB` lifetime (`+118 MiB / 17.4m`) | Zero-spill `phase51-db-snapshot.sql` verified | **`OPEN / CONDITIONAL`** (`+3,079` files / **`+8.26 GiB` = `6.52 GiB/day`**, `99.95%` unattributed!) |
| `T-06` | WAL on amplified workloads | `80.21%` cron+invoke+insights | Modeled `> -50%` on insights/invoke | **PARTIAL** (`+3.082 MiB` / `2.43 MiB/day`; `wal_buffers_full` `+1.42M` needs read-only check) |
| `T-07` | Idle dashboard/widget requests | `6s` poll + unguarded `20s` ping | `10s`/`30s` adaptive + `0` hidden presence + `15→60s` widget backoff + debounced Realtime | Local Phase 6 M26.2 10m test running; hosted pending M28 |
| `T-08` | Hosted MCP p95 (`250–500 ms` stretch) | `3,007–4,304 ms` (`bom1::iad1`) | Modeled `163–180ms` (`hnd1`) | `hnd1` deployed (`0058e54`); multi-region timing pending |
| `T-09` | `net._http_response` size | `99.35 MiB` (`pg_net 0.20.0`) | `0.20.3` **not available** in image; idle growth stopped locally (`-93.3%`) | **OPEN (Owner/Supabase Gate)** (`99.69 MiB`, `+168 KiB` in `30.421h`) |
| `T-10` | Security, RLS, tenant isolation | `100%` | `security-auditor` fixed; `40/40` + PGlite PASS | **PASS** (Phase 6 M26.2 also closing Low #8 defense-in-depth) |
| `T-11` | Additional spend | `₹0` | **`₹0`** | **PASS (`₹0`)** |

**Post-`t-obs24` Weighted Score:** **`9.0 / 10` (`CONDITIONAL`)** *(do NOT declare Disk IO resolved until `6.52 GiB/day` temp IO root cause + `pg_net >= 0.20.3` close!).*
