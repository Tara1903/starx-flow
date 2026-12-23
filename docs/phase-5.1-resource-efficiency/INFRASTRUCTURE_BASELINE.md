# Infrastructure Baseline

Snapshot verified `2026-12-23T10:13:04Z` (PG) and `2026-12-22` (Phase 5 M27 release receipt).

## 1. Hosting & Compute Topology

| Layer | Verified Value | Notes / Physics Floor |
|---|---|---|
| Frontend / API Hosting | Vercel (Fluid Compute, `git.deploymentEnabled.main: false`; GitHub Actions deploys `main`) | M27 observed execution region `bom1` (Mumbai). Exact plan (Hobby vs Pro) & configured Function region to be confirmed by owner. |
| Official Vercel Hobby Constraint | Single region (default `iad1` unless overridden), max 1 cron/day (`0 8 * * *` in `vercel.json`), 300s Fluid Compute max | Verified via official docs. |
| Database Hosting | Supabase project `iotuxpcqewdzvqzncpad`, region **`ap-northeast-1` (Tokyo)** | Cross-region RTT from India/Mumbai (`bom1`) ↔ Tokyo (`ap-northeast-1`) is ~`100–140 ms` per sequential HTTP/PostgREST hop! |
| PostgreSQL Engine | `PostgreSQL 17.6 on aarch64-unknown-linux-gnu, compiled by gcc 15.2.0, 64-bit` | `block_size = 8192` bytes. |
| Memory & Connection Settings | `shared_buffers = 224MB`, `work_mem = 2184kB`, `maintenance_work_mem = 32MB`, `max_connections = 60` | Consistent with small/constrained tier (Nano/Micro — exact tier pending owner Dashboard confirmation). |
| Active Connections (Snapshot) | `13` idle client, `1` active client, `1` idle in tx, plus `8` system/extension workers (`pg_cron launcher`, `pg_net 0.20.0 worker`, `walwriter`, `autovacuum launcher`, `logical replication launcher`, `background writer`, `archiver`, `checkpointer`) | Total = `23 / 60` slots (`38%`), note `1` `idle in transaction` worth monitoring. |
| Extensions of Interest | `pg_cron` (active jobid `1`), **`pg_net 0.20.0`**, `supabase_vault` | **`pg_net 0.20.0` < `0.20.3`** (affected by known dead-tuple/stats cleanup bug on `net._http_response`!). |
| CI/CD & Scheduled Workflows | `check.yml`, `vercel-deploy.yml`, `cron-process-jobs.yml` (`*/5 * * * *`) | GHA schedule heavily throttled (`4` runs in last 24h vs `288` theoretical). |

## 2. Role Timeouts & Guardrails (`pg_roles.rolconfig`)

| Role | Configured Settings |
|---|---|
| `anon` | `statement_timeout=3s` |
| `authenticated` | `statement_timeout=8s` |
| `authenticator` | `session_preload_libraries=supautils, safeupdate`, `statement_timeout=8s`, `lock_timeout=8s` |
| `postgres` | `search_path="\$user", public, extensions` |
| `supabase_admin` | `search_path="$user", public, auth, extensions`, `log_statement=none`, `statement_timeout=0` |

## 3. Cross-Region Latency Impact on Connect Baseline (M27, `n=10` Warm)

| Endpoint | p50 (ms) | p95 (ms) | Primary Cause |
|---|---|---|---|
| `POST /api/mcp` (`initialize`) | `2,468.05` | `3,007.36` | Gate + cold/warm overhead + cross-region round trips (`bom1` ↔ `ap-northeast-1`) |
| `POST /api/mcp` (`tools/list`) | `2,211.50` | `4,304.44` | 5–7 sequential PostgREST hops × `bom1 ↔ ap-northeast-1` RTT |
| `POST /api/mcp` (`read_plans`) | `2,631.53` | `4,168.09` | Same authZ fan-out + tool handler query |
| `GET /api/developer/v1/plans` | `2,283.64` | `3,828.72` | Same sequential authZ chain |

> **Engineering Reality Check:** Collapsing 5–7 sequential DB hops into 1 atomic SQL RPC cuts app→DB round-trip latency dramatically (projected ~`60–75%` reduction in authZ wall time), while reaching `250–500 ms` p95 from India via `bom1` → Tokyo may still be bounded by client→Vercel→Tokyo TLS/RTT unless Function region matches DB region (a `₹0` config evaluation for M12/owner approval — never change region blindly without checking India dashboard UX!).

## 4. Infrastructure Budget Constraint
`₹0` additional spend. No paid Redis/Upstash, no dedicated queue worker, no Supabase tier upgrade, no Vercel Pro upgrade.
