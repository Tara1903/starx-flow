# Draft for owner review

Please investigate the disk IO warning for the Tokyo project. PostgreSQL 17.6 recorded 8,873,634,794 temporary bytes and 3,079 files between 2026-12-23 12:15:22.335863 UTC and 2026-12-24 18:40:37.669663 UTC. The retained statement snapshot changed by 538 written blocks. A second interval from 18:52:26 to 19:02:50 UTC on Dec 24 added 62,689,020 bytes and 22 files. It included one diagnostic inventory and one scheduler dispatch.

Please correlate physical read/write bytes, IOPS, burst balance, CPU, memory and maintenance with these windows. Can existing telemetry identify backend type, application class, PID, query ID, file sizes, cancellations and worker activity? Please check monitoring scrapes, schema introspection and background tasks. If insufficient, propose a time-limited, sanitized capture with overhead estimates and rollback for separate approval. Current settings are log_temp_files=-1, track_io_timing=off, pg_stat_statements.track=top and utility tracking on. Avoid raw SQL and customer data.

The pg_net 0.20.0 response relation is 104,538,112 bytes with unknown tuple estimates and no recorded autovacuum. Is the worker statistics fix from 0.20.3 supported on this image? Please advise on supported monitoring and space reuse. No change is authorized by this request.
