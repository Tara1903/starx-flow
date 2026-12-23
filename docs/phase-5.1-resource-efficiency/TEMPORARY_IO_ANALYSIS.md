# Temporary IO Analysis — Honest Attribution Report

> **CRITICAL ATTRIBUTION RULE:** Do **not** claim that the `136.21 GiB` (`146.26 GB` decimal) lifetime `temp_bytes` figure is proven to be the cause of the `2026-12-23 ~10:00 UTC` Disk IO alert, or blame any single query, user, or deployment.

## 1. Exact Measured Facts

| Source | Window | `temp_files` | `temp_bytes` | Notes |
|---|---|---|---|---|
| `pg_stat_database` | **Lifetime (`stats_reset = NULL`)** | **`49,757`** | **`146,258,572,297 B`** (`136.21 GiB` / `146.26 GB`) | Includes all activity since database creation (pre-Nov-3 included) |
| `pg_stat_statements` | `2026-11-03T13:35:17Z` → `2026-12-23T10:13:04Z` (`49.86d`, `dealloc = 3`) | N/A | `54,276 blks × 8,192 B` = **`444,628,992 B`** (**`424.03 MiB`** / **`0.304%`**) | Only 4 statements with `temp_blks_written > 0` currently remain tracked |
| `pg_stat_io` (`client backend` / `temp relation`) | `2026-11-03T13:35:18Z` → snapshot | N/A | `1` read, `0` writes | Expected: PG 17 counts sort/hash spill *files* in `pg_stat_database`, NOT `temp relation` local buffer ops |

## 2. Visible `pg_stat_statements` Spill Contributors (`0.304%` of Lifetime Total)

1. **`queryid = -3076875962393720596`** — Supabase **`pg-meta` / Studio `functions` introspection CTE**:
   - `45` calls | `52,362` `temp_blks_written` (`409.08 MiB`, **`9.09 MiB/call`**) | `469.64 ms` mean.
   - Cause: complex catalog CTE + sorting/hashing exceeds **`work_mem = 2184kB`** (`~2.13 MiB`).
   - Ownership: **Supabase platform/Studio introspection** (triggered when Studio or `pg-meta` inspects functions — NOT an end-user application query!).
2. **`queryid = 8139502406876928241`** (`2` calls, `818` blks = `6.39 MiB`), **`-838084380549559637`** (`1` call, `548` blks = `4.28 MiB`), **`-5352768272273449560`** (`1` call, `548` blks = `4.28 MiB`):
   - Ad-hoc monitoring / `pg_stat_statements` diagnostic queries reading wide text columns.

## 3. Unattributed Gap: `135.80 GiB` (`99.70%`)

We explicitly mark **`135.80 GiB` (`145.81 GB` decimal)** as **UNATTRIBUTED** with the following testable hypotheses:
1. **Evicted `pg_stat_statements` entries** (`dealloc = 3` proves entries were evicted since Nov 3).
2. **Pre-`2026-11-03` lifetime activity** (`pg_stat_database.stats_reset = NULL`, whereas `pg_stat_statements` reset on `2026-11-03T13:35:17Z`).
3. **Repeated DDL / index builds / `pg-meta` calls during 117 local migrations / 77 hosted ledger migrations & Studio usage** (note: `49,757` files × ~`2.74 MiB` avg file size is consistent with frequent small-to-medium sorts/hashes spilling past `2184kB` `work_mem`, e.g. `~15,000` calls of a `9 MiB` introspection query would yield `~135 GiB` — **hypothesis only, NOT proven!**).
4. **Vector / knowledge queries or PostgREST introspection** not currently retained in `pg_stat_statements`.

## 4. Non-Destructive Next Steps to Resolve Attribution (No `pg_stat_reset`!)
- **Owner Dashboard Check:** Review Supabase hourly Disk IO & Reports → Query Performance charts around `2026-12-23 10:00 UTC`.
- **Delta Tracking (Zero Reset):** Take a **2nd read-only snapshot** of `pg_stat_database.temp_bytes` + `temp_files` 24 hours later (and after M03/M04) to measure the **live delta/day** directly without resetting stats!
- **App Code Audit (M06):** Inspect any large `ORDER BY`, `GROUP BY`, `json_agg`, `vector` similarity queries, or Studio/MCP metadata polling in StarX Flow source code against `work_mem = 2184kB`. Do **NOT** raise global `work_mem` without explicit approval and memory-ceiling analysis (`60 × work_mem × concurrent_sort_nodes` vs RAM).
