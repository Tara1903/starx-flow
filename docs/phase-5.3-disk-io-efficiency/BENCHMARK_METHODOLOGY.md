# Benchmark Methodology

- **Engine:** Local PostgreSQL 17.12 (`x86_64-windows`, MSVC 64-bit) at `work_mem = 2184 kB` (matching production snapshot) via authenticated loopback TCP (`127.0.0.1:55437` or isolated temp cluster). PGlite used strictly for compatible correctness tests — **never** as sole IO/planner evidence.
- **Fairness:** Identical datasets, identical row counts, identical outputs verified by strict equality assertions, warm + cold observations noted where applicable, baseline vs candidate measured back-to-back in the same DB cluster (different schemas/snapshots or pre- vs post-migration).
- **Scale profiles:** `0`, `1`, `10`, `100`, `1,000` simulated workspaces (explicitly labeled as simulated workspace records, NOT concurrent production users).
- **Rust vs TS vs PG:** Equal bounded inputs, 100–1,000 iterations after warmup, measuring median/p95 wall time, RSS delta, payload bytes, serialization cost, and DB ops/temp/WAL avoided.
- **Caveats:** Local Windows NTFS laptop benchmarks do not establish Supabase Nano EBS throughput or Linux cold-start latency.
