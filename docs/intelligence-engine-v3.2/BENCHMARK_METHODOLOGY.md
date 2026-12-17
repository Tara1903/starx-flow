# Benchmark methodology

## Control and reproduce

Use the existing checkout and pinned 3.1 artifact as the control. Capture artifact SHA-256, build profile, tool and runtime versions, CPU topology and OS for every run. Keep Windows and WSL sample populations separate. Run in sequential benchmark windows, record load and power settings before and after, use fixed workload seeds and include data hashes, input sizes and result fingerprints. Use Linux-local storage for packaged app replay. Keep a record of background compilers, scans, temperatures and frequency or explicitly mark unavailable telemetry.

Phase 0 ran two unchanged discovery repetitions. Phase 1 uses at least five independent process repetitions per configuration, rotating TypeScript/current Rust/candidate order after predeclared warm-ups. Start with at least 1,000 warmed kernel operations per representative fixture, 30 independent cold samples and 1,000 warmed SQL requests across query strata when the fixture cost allows. Report the actual denominator and keep cold, common and long-tail samples separate. Use paired differences, median across runs and a run-level bootstrap confidence interval. For low event counts or heterogeneous groups describe the limitation and avoid strong claims about p99 or causality.

Report p50/p90/p95/p99/max, throughput, wall/CPU, CPU-normalized throughput, peak RSS and allocation data where captured. Separate collection overhead and GC logs from normal timing. Exercise concurrency 1, 4 and 16, and bounded overload to 32 offered clients. Run a 15-minute sustained smoke and a 30-minute retention run for an eligible runtime candidate. Report queue depth, aborts, failures and retries. [Node performance measurement API](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html)

## Workload and boundary grid

| Workload | Measurement slices |
|---|---|
| Facts and other pure engines | Small ~0.25 KiB, medium 4 KiB, large 27,894-byte reference, stress 256 KiB internal pure fixture within the existing native limit. Test single and bounded batch, ASCII and multilingual, with exact output fingerprint |
| JS → Rust | First addon load, input tree preparation, UTF conversion and JSON encode, echo crossing, native parse, pure hot kernel, allocations, output serialization and JS decode, wrapper plus comparison separately |
| Database | 100, 1,000, 9,600 and ≥50,000 chunks. Tag broad, selective, mixed query, warm/cold and many tenants. Capture server plans and buffer counters plus fresh connection, pool acquisition, loopback SELECT 1, returned bytes and JS rerank |
| HTTP, context and workflow | Verify built Next.js local/clean Linux plus missing addon. Compare prompt stages, tokens, requested operations, staged authorization/DB/context/provider timings, cold startup and warm TTFT/full latency. Use simulator-only model inference unless separately authorized |
| Failure and soak | Concurrent tenants with different permissions, mixed documents, sustained retrieval and chat, missing addon, cancelled requests, database interruption, process restarts, queue pressure and invalidation |

Use existing Rust stage profiling and Node CPU/heap profiles first. Windows ETW/WPR requires confirmation of capture permission and usable symbolization. Linux WSL counters depend on kernel policy and the installed tooling. If sampling or exact allocation counts are unavailable, take Rust stage timings, Node heap sampling, process high-water counters and PostgreSQL plans. Clearly label proxies. [PostgreSQL EXPLAIN and instrumentation](https://www.postgresql.org/docs/17/using-explain.html)

## Reproduction

Start with the clean fixture environment and the commands in [recovery](RECOVERY_AND_RESUME.md). Extend existing harnesses only after approval. Preserve the current correctness denominators and keep raw JSONL alongside the recorded assumptions.

## Executed denominator

The paired native series uses five independent processes per platform and 1,000 warm observations per path. The SQL matrix uses four 250-sample 9,600-chunk trials and one 1,000-sample diagnostic, plus the 100, 1,000 and 50,000 chunk scale runs. Alternating variant order and full response equality checks run in every paired SQL experiment. The diagnostic now records samples by query shape and measures initial RPCs before optional profiling, on a newly seeded database. That measures the first function call within the session rather than a cold operating-system cache.

The context fixture used 30 timed turns per run in each of three baseline and candidate pairs. This uses delays of 5 ms for lead lookup, 26 ms per dependent CRM read and 36 ms for an independent workflow read. The fixture compares output and checks data flow as well as elapsed time. Host scheduling is variable. Report observed ranges, omit unsupported confidence claims and keep whole-process allocation proxies distinct from retained memory.

The nonparametric descriptive intervals resample paired process-level differences 10,000 times with replacement and take the 2.5th and 97.5th percentiles of the resampled medians. Dense Rust median paired p50 changes were approximately −0.203 ms on Windows and −0.202 ms on Linux. The Windows p99 interval spans a regression. Three context pairs and five native pairs limit what these bootstrap ranges establish about other machines or hosted conditions. [Paired differences](evidence/paired-run-intervals.jsonl)

The HTTP soak uses four clients and a 250 ms batch period. Four inputs rotate between dense pricing, sparse text, multilingual text and forecasting. Each response is compared against the corresponding baseline from the same scoped service. The parallel TCP retrieval run rotates staff, customer and legacy RPCs at a 200 ms batch period across the five query shapes. Report per-path latency and achieved request rate separately. The same host ran the final Linux packaging check and bounded SQL experiments during the Windows soak. Treat the soak as an operational smoke test under concurrent activity.
