# Attribution

**Open incident.** The statement view exposes a small fraction of the observed temporary volume. The recovered window averages 2.88 MB per file. The original diagnostic itself can generate temporary files. On PG17.12 with 4,797 initial statement entries, 2184 kB work_mem and a synthetic workload, a count with showtext=false created a 1,890,018-byte file. Ten old snapshots wrote 2,570 blocks. Ten routine samples wrote zero, while ten separate inventories wrote 2,350. The original no-spill claim fails. A single retained ID changed by 538 blocks during the historical window. The incident's dominant source remains unidentified.

Database temp_bytes counts file writes across the selected database. Statement records track completed executions by database, role, query ID and nesting flag. Failed or cancelled work can leave files without successful execution counts. Top tracking excludes independent nested entries, while an outer statement can include nested work. Utility tracking is on. Background workers, extensions and queries with tracking disabled require separate attribution. Four deallocations since Nov 3 and missing historical epochs limit reconstruction. File bytes and statement blocks have different accounting. No precise residual can be assigned by subtraction. [PG17 cumulative statistics](https://www.postgresql.org/docs/17/monitoring-stats.html) · [PG17 statement tracking](https://www.postgresql.org/docs/17/pgstatstatements.html)

The current inventory contains 4,797 entries, 6,880,364 calls and 65,825 temporary written blocks. The service role had 4,958,052 calls and zero retained temporary blocks. The provider admin role had 831,339 calls and zero retained blocks. A pg-meta signature accumulated 56,312 blocks across 48 calls, with no increase between the recovered historical endpoints. Two new 539-block entries and a 1,318-block pg-meta increase appeared by the new inventory. Exact origin of those two entries is unknown.

**Priority next test.** Compare provider monitoring and worker cadence against file creation/deletion by PID and application. Ask for query IDs and error/cancel counts. Inspect nested sorts, hash batches, materialization, CTEs, windows, JSON, DISTINCT, recursive and set queries, RLS, triggers, temporary tables, vector and full-text retrieval. Examine pg-meta, PostgREST cache refresh, pooler, backup, maintenance, Auth, Storage, Realtime and deployment activity separately. No evidence singles out any of these sources. The local idle gate and rotation queries produced zero temporary blocks. The file increase without queue inserts challenges a one-file-per-dispatch explanation.

## Phase 5.2.1 accounting experiments

PG17.12 loopback, work_mem 2184 kB, 40,000 synthetic rows, 180-character payloads, fresh transactions and explicit local statistics flushes. The test database contained only fixture data. The measured statement counter is the sum of written blocks for this database. The observer ran on a small registry. The full comparison and parallel plan are in evidence/phase521-accounting.json.

| Case | File bytes | Files | Statement blocks | Interpretation |
|---|---:|---:|---:|---|
| External sort | 7,946,240 | 1 | 974 | Ordinary execution tracked |
| PL/pgSQL RPC, top | 7,946,240 | 1 | 974 | Outer executor includes nested work |
| Same RPC, all | 7,946,240 | 1 | 1,948 | Nested entries double count |
| DO, utility on | 7,946,240 | 1 | 974 | Tracked |
| DO, utility off | 7,946,240 | 1 | 0 | Coverage gap |
| Tracking disabled | 7,946,240 | 1 | 0 | Coverage gap |
| Division failure after sort | 7,946,240 | 1 | 0 | Positive reproduction |
| Cancellation before spill | 0 | 0 | 0 | Negative control |
| Cancellation after materialization | 7,913,472 | 1 | 0 | Positive reproduction |
| Held cursor | 8,080,000 | 1 | 1 | Positive reproduction |
| Ordered held cursor | 16,198,272 | 2 | 1 | Positive reproduction |
| Scroll cursor, simple scan | 0 | 0 | 0 | Negative control |
| Partial fetch, ordered | 8,118,272 | 1 | 1,984 | Repeated accounting possible |
| Materialized CTE | 7,920,000 | 1 | 966 | Tracked |
| Parallel sort | 7,569,408 | 2 | 928 | Tracked, worker aggregation |
| Index build | 8,200,192 | 1 | 2,008 | Multiple passes |
| Ordinary VACUUM | 0 | 0 | 0 | Negative control |
| Small catalog projection | 0 | 0 | 0 | Negative control |
| Routine sample | 0 | 0 | 0 | Negative control |

PG17 reports the final file size when closing temporary files. This is distinct from executor block writes and can differ with multiple passes. Statement statistics record successful execution phases. A held cursor can materialize at commit outside the original executor. The outer utility statement and nested calls may overlap. Parallel workers can contribute to the leader's buffer totals. [File accounting](https://github.com/postgres/postgres/blob/REL_17_STABLE/src/backend/storage/file/fd.c) · [Database stats](https://www.postgresql.org/docs/17/monitoring-stats.html) · [Statement tracking](https://www.postgresql.org/docs/17/pgstatstatements.html) · [Held cursors](https://www.postgresql.org/docs/17/sql-declare.html)

The current database, cluster WAL and cluster relation IO have separate scopes. A stable statement reset and four deallocations in the new interval reduce the likelihood of an intervening global reset or eviction. They cannot rule out selective resets or reconstruct missing historical identities. The utility-off and tracking-disabled tests establish mechanisms. Production utility tracking is on, and actual per-session overrides remain unknown. Simulated untracked SPI does not reproduce an extension worker. The small catalog test does not reproduce PostgREST schema reloads. The real provider processes, pg_net worker and managed introspection remain unassigned.

The latest interval had no additional transaction rollbacks. This weighs against a sustained stream of failed client transactions, while internal subtransactions, worker failures and held portals remain possible. The approximately 35-second average file interval across long windows merits timestamp correlation with recurring operational work. Averages alone cannot demonstrate periodicity. The dominant production backend remains unknown.
