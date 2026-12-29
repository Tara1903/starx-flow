# Accounting

Keep a separate series for each source and scope. Record start and end UTC, workload, reset epoch, sample count, units, absolute delta, comparable baseline, percentage and limitations. Treat missing as unknown. Reject counter decreases, changed reset epochs and non-positive intervals. Null epochs cannot prove continuity. Calculate reduction as (baseline − candidate) / baseline only for positive comparable baselines.

| Resource | Unit and source |
|---|---|
| Physical disk | Provider bytes/s, IOPS, queue and burst balance |
| Logical database | Statement calls, returned rows, shared hits, reads and writes |
| Temporary files | Database bytes and files separately from retained statement blocks |
| WAL | Cluster bytes and records, statement attribution separately |
| Storage | Database and relation bytes at capture |
| CPU and memory | Process CPU µs, RSS bytes, provider CPU and memory separately |
| Network | HTTP requests and transferred bytes |
| Serverless | Project invocations, duration, cold starts and billed execution |
| Scheduler | Ticks, attempts, receipts, outcomes and recoveries |
| AI | Provider attempts, tokens, admissions, settlements and outcomes |
| Browser | Requests by visibility, channel count, reconnect and teardown |

Normalize cumulative counters only over the actual elapsed interval. Keep SQL materialization cost separate from workload. The normal relation subset of pg_stat_io is cluster-wide and excludes executor spill files. No total disk reduction can be inferred.
