# Physical IO Baseline

- **Production physical IO:** Provider-level per-minute read/write/IOPS/burst-balance series are **not available** via SQL introspection (`track_io_timing=off`, Nano plan). Historical disk IO balance ~70% (declining intermittently Dec 16–23).
- **Local PG17.12 proxies:** Track `shared_blks_hit` (logical cache), `shared_blks_read` (PG disk read misses, subject to OS page cache), `shared_blks_dirtied`, `shared_blks_written`, `temp_blks_read`, `temp_blks_written`, `wal_bytes`, and `wal_records` separately using `EXPLAIN (ANALYZE, BUFFERS, WAL, FORMAT JSON)` and `pg_stat_database` deltas.
- **Limitation:** Local Windows NTFS laptop benchmarks **do not** prove Supabase Nano EBS burst capacity or Linux physical disk IO; OS page cache absorbs small reads. Recorded separately in acceptance scoring.
