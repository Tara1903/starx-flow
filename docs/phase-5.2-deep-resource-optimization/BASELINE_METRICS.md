# Reconciliation

The exact scratch files phase51-t-obs0.json and phase51-t-obs24.json were recovered. Their SHA-256 values and sanitized payloads are in evidence/observations.json. The existing comparator rounded elapsed time and keyed by query ID alone. Direct subtraction gives 109,515.333800 seconds (30h 25m 15.3338s).

| Counter | Start | End | Change |
|---|---:|---:|---:|
| Temporary bytes | 146993805054 | 155867439848 | 8873634794 |
| Temporary files | 50000 | 53079 | 3079 |
| Database bytes | 156167315 | 156757139 | 589824 |
| WAL bytes | 190378433 | 193610653 | 3232220 |
| Shared reads | 3699 | 3700 | 1 |
| Shared hits | 352553093 | 359676558 | 7123465 |
| Commits | 6456538 | 6555976 | 99438 |
| Rollbacks | 191408 | 191408 | 0 |
| Tuple inserts / updates / deletes | 122242 / 81669 / 14333 | 122547 / 82784 / 14347 | 305 / 1115 / 14 |
| Receipts inserted | 5512 | 5636 | 124 |
| HTTP queue inserts | 71800 | 71924 | 124 |

Normalized temporary rate 6.5199 GiB/day. WAL 2.43 MiB/day. Database reset timestamps were null and counters monotone. WAL epoch remained Nov 3 13:35:18 UTC. The historical endpoints lack statement epoch and eviction counts. An intervening restart or partial reset cannot be excluded. The single changed retained ID gained one call and 538 read and written blocks (4,407,296 bytes at 8192 B/block). Query ID alone cannot uniquely identify role or nested context.

Receipts added 248 updates and 32,768 bytes. Autopilot added 228 updates, Meta catalogs 20 and workspace insights 3 inserts plus 9 updates. Developer keys showed zero writes. Cron history grew 335,872 bytes and pg_net responses 172,032 bytes. Both report zero relation writes despite growth. The supplied 1,825 successful ticks yield 124/1,825 dispatches or 93.21% below a one-post-per-tick model. The cron count was supplied separately and the queue records attempts, with HTTP outcomes unobserved.

The 18:52:26–19:02:50 window lasted 623.969770 s. It added 62,689,020 bytes, 22 files, 685 commits, one rollback, one queue insert, one receipt and 36,832 WAL bytes. The first 56.423286 s had 10,569,283 bytes and four files with no dispatch. Dealloc stayed at four. The inventory ran inside this shorter interval. These observations cannot isolate quiet customer traffic.
