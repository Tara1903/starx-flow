# Temporary IO Analysis (Updated M03–M15)

## 1. Honest Status: STILL UNRESOLVED (`136.21 GiB` Historical Lifetime)

| Window | `temp_files` | `temp_bytes` | Rate / Notes |
|---|---|---|---|
| Lifetime (`stats_reset = NULL` → `T0 10:13:04Z`) | `49,757` | `146,258,572,297 B` (`136.21 GiB`) | Includes pre-Nov-3 activity |
| `T0 10:13:04Z` → `T1 10:30:28Z` (`1,044.6 s` = `17.4m`) | **`+40`** | **`+123,713,056 B` (`+117.98 MiB`)** | `~9.53 GiB/day` *if sustained* — **active window overlapped our CLI diagnostics!** |
| `T1 10:30:28Z` → `T2 10:31:43Z` (`75 s`) | **`+5`** | **`+18,609,909 B` (`+17.75 MiB`)** | Overlapped `pg-meta` introspection (`+10.28 MiB`) + our `m03` catalog query |

## 2. Newly Discovered Self-Spill Hazard
`pg_stat_statements` queries between `T0` and `T1` **themselves spilled temp files under `work_mem = 2184kB`**:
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
