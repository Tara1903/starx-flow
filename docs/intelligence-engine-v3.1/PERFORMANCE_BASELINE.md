# Performance baseline

Wave 1 used a 27.9 KB deterministic knowledge source, 250 warm calls per native case and 100 warm SQL requests per path across five query shapes. Keep the inputs, ordering assertions and release profile fixed for paired comparisons.

| Workload | Wave 1 TypeScript | Wave 1 Rust |
|---|---:|---:|
| Windows large facts p50 | 1.387 ms | 3.462 ms |
| Linux large facts p50 | 0.977 ms | 2.795 ms |
| Windows throughput | 614 ops/s | 285 ops/s |
| Linux throughput | 964 ops/s | 357 ops/s |

PostgreSQL p95 was 18.879 ms staff, 21.627 ms customer and 17.396 ms legacy. Fresh independent repetitions use the existing PE and ELF binaries and standalone PostgreSQL with fixture credentials. The hardware is an Intel Core i7-1355U with 10 cores and 12 logical processors. Windows is on the Balanced scheme. Background applications are present and thermal data is unverified.

Record raw kernel, conversion, binding, HTTP and synthetic workflow measurements. A fully live provider path requires an authorized isolated provider, so inference simulation and transport must be called out separately.
