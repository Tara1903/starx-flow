# Phase 5.2.1 support draft for owner review

Project iotuxpcqewdzvqzncpad in ap-northeast-1. PostgreSQL 17.6, pg_stat_statements 1.11, pg_cron 1.6.4 and pg_net 0.20.0. Please help identify the backend or workload generating temporary files during a disk IO budget warning.

| Observation in UTC | Temporary bytes | Files | Statement written-block change |
|---|---:|---:|---:|
| 2026-12-23 12:15:22.335863 to 2026-12-24 18:40:37.669663 | 8,873,634,794 | 3,079 | 538 retained blocks |
| 2026-12-24 18:52:26.889117 to 19:02:50.858887 | 62,689,020 | 22 | Inventory inside window, no paired delta |
| 2026-12-24 19:02:50.858887 to 2026-12-25 11:59:55.825660 | 5,041,659,860 | 1,740 | No inventory |
| 2026-12-25 11:59:55.825660 to 12:05:39.684821 | 34,811,059 | 12 | No inventory |

The first window had 1,825 successful cron records and 124 completed primary receipts. The third had 1,017 successful cron records and 69 completed receipts. Both new windows had zero additional transaction rollbacks. The recent samples used lightweight counters. Settings include 8192-byte blocks, work_mem 2184 kB, log_temp_files=-1, track_io_timing=off, pg_stat_statements.track=top and track_utility=on. The database reset field is null. Statement reset was 2026-11-03 13:35:17.173952 UTC with four deallocations at both latest samples.

Local PostgreSQL 17.12 at matching work_mem reproduced a failed sort with 7,946,240 temporary bytes and zero recorded blocks, cancellation after materialization with 7,913,472 bytes and zero blocks, and a held cursor with 8,080,000 bytes and one block. The same successful direct and nested sorts both recorded 974 blocks under top tracking. Ten legacy inventory-bearing snapshots consumed 2,570 temporary blocks. Ten routine snapshots consumed zero. This confirms an observer contribution and possible accounting gaps, with production causation still open.

Please correlate per-minute physical reads, writes, IOPS, burst balance and maintenance with the UTC windows. Can you identify temporary file creation and close times, sizes, backend class, role, application class, query ID and cancellation/error counts? Please check managed monitoring scrapes, schema cache refreshes, dashboard introspection, background workers and portal materialization. Is threshold-based temporary file logging or backend-level IO attribution supported on this plan? If a change is required, provide duration, cost, overhead, privacy scope and rollback steps for separate approval. Please omit raw SQL, payloads, customer identifiers and credentials.

The response relation measured 104,636,416 bytes with unknown tuple estimate and no recorded autovacuum. The configured pg_net TTL is six hours with 200-row batches. Is the 0.20.3 worker statistics fix available through a supported upgrade path? Please explain timing and whether historical space can be reused safely. No changes or expenditure are authorized by this draft.
