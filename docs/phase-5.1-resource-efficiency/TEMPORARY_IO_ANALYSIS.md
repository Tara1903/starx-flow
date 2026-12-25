# Temporary IO Analysis (Updated M03–M15)

## 1. Honest Status: STILL UNRESOLVED (`136.21 GiB` Historical Lifetime)

| Window | `temp_files` | `temp_bytes` | Rate / Notes |
|---|---|---|---|
| Lifetime (`stats_reset = NULL` → `T0 10:13:04Z`) | `49,757` | `146,258,572,297 B` (`136.21 GiB`) | Includes pre-Nov-3 activity |
| `T0 10:13:04Z` → `T1 10:30:28Z` (`1,044.6 s` = `17.4m`) | **`+40`** | **`+123,713,056 B` (`+117.98 MiB`)** | `~9.53 GiB/day` *if sustained* — **active window overlapped our CLI diagnostics!** |
| `T1 10:30:28Z` → `T2 10:31:43Z` (`75 s`) | **`+5`** | **`+18,609,909 B` (`+17.75 MiB`)** | Overlapped `pg-meta` introspection (`+10.28 MiB`) + our `m03` catalog query |
| **`t-obs0 2026-12-23T12:15:22Z` → `t-obs24 2026-12-24T18:40:37Z` (`30.421 h`)** | **`+3,079`** | **`+8,873,634,794 B` (`+8,462.56 MiB` = `+8.26 GiB`)** | **`6.52 GiB/day` normalized**, avg `2.88 MiB/file` (`~101.2 files/hr`); `pg_stat_database.stats_reset = NULL` |

## 2. Newly Discovered Self-Spill Hazard & `t-obs24` Unattributed Gap
- `temp_query_deltas` across the `30.421 h` quiet window captured **only `1` entry**: `queryid = 2681866120146732867` (`+1` call, `+538` temp blks written = **`4.2 MiB` = `0.05%`**).
- **`~8,458.36 MiB` (`99.95%`) is NOT retained in `pg_stat_statements`** — likely due to statement eviction (`pg_stat_statements.max`), `track_utility = off`, or background/platform processes.
- See [`FINAL_ACCEPTANCE_REPORT.md`](./FINAL_ACCEPTANCE_REPORT.md) §4 for the 5-step bounded read-only diagnostic plan (check `pg_stat_statements_info.dealloc`, `SHOW log_temp_files/track_utility/max/work_mem/wal_buffers`, Supabase Postgres Logs `temporary file` filter, `pg_stat_activity` count by role).
- Earlier diagnostic queries also spilled temp files under `work_mem = 2184kB`:
- `-6258449340155867597` (`phase51-readonly-baseline.sql`): `1` call, `13.4 s`, **`550` temp blks written (`4.30 MiB`)**
- `-5533627133772859044` (`phase51-readonly-detail.sql`): `1` call, `13.2 s`, **`1,647` temp blks written (`12.87 MiB`)**
- `-3076875962393720596` (`pg-meta` / Studio `functions` CTE): `45 → 46` calls, **`+1,316` temp blks written (`+10.28 MiB` per call!)**
- **Remaining gap:** `~90 MiB` in `T0 → T1` (and `135.8+ GiB` lifetime) remains **UNATTRIBUTED**.

## 3. Clean Non-Resetting Measurement Method (Ready for M17)
- Use **[`scripts/phase51-db-snapshot.sql`](../../scripts/phase51-db-snapshot.sql)** — reads only fixed-size numeric counters (**never** selects/sorts `pg_stat_statements.query` text!), emitting **0 diagnostic temp files**.
- Compare any two snapshots safely on Windows/macOS/Linux (UTF-16LE/BOM aware!) with **`node scripts/phase51-compare-deltas.mjs <t0.json> <t1.json>`**.
- `pg_stat_statements.track = 'top'` verified → **zero double-counting of nested PL/pgSQL statements**.
- Do **NOT** raise `work_mem` above `2184kB` while Supabase Free memory sits at **`69%`** (CPU `15%`).

## 4. Separate Incident Attribution Discipline
Do **not** claim that scheduler remediation resolves the `136.21 GiB` historical temp IO figure. A **quiet 24-hour zero-introspection window** (no Studio browsing, no `supabase db query` text dumps) is required to determine whether temp IO is actively growing from production traffic or driven purely by `pg-meta`/CLI/historical DDL.
