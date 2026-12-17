# StarX Intelligence Engine 3.0 local engineering report

**December 17, 2026 · `integration/sxie-v3-wave1` · baseline `8fd0457`**

The standalone PostgreSQL correctness gate passed, and all five Rust engines reached **46/46 deterministic comparisons on Windows and Linux**. The performance gate remains open. The native computation path was slower on the tested workloads and search exceeded its existing 5 ms p95 budget. The **9.7/10 acceptance target was not met**. TypeScript remains the default.

## Local installation and database verification

The machine had 82 GiB free before installation. PostgreSQL **17.12**, stable **rustc 1.100.1**, **Cargo 1.100.1**, **rustup 1.29.3**, and **Rust Anything 6.1.0** were installed in user-local directories at ₹0 additional spend. Read-only hosted metadata reported PostgreSQL **17.6.1.121**, confirming the shared major version. The isolated local cluster uses SCRAM and listens on `127.0.0.1:55437`. PostgreSQL runs without a Windows service.

The Visual Studio Build Tools installer required administrator permission to install the Microsoft compiler, linker and SDK. Automatic approval review blocked the installer launch. The Windows build used the official MSVC Rust target, Microsoft's CRT and SDK libraries and Rust's bundled LLVM linker. It produced a PE N-API addon that loaded on Node 26.4.0. The Ubuntu 24.04 WSL2 run used GCC 13.3, Node 24.14.0 and an actual GNU ELF N-API addon whose highest observed glibc symbol requirement was 2.34. Verification covered both local native runtimes. [Vendor sources and checksums](TOOLCHAIN_EVIDENCE.md)

The PostgreSQL 17.12 replay ran **82 migrations** against a new synthetic database with local Supabase Auth, cron and extension adaptations. Independent authenticated TCP connections verified disjoint concurrent claims, transaction visibility and rollback, worker crash and lease expiry, stale-fence rejection, duplicate action prevention, racing knowledge publication, audited dead-letter replay and cross-workspace isolation. Two independent Node processes shared one database reservation and produced one synthetic side effect. The action registry now reserves the durable record before dispatch, and an uncertain completion blocks blind redispatch. Hosted migrations and production data remained untouched. [PostgreSQL execution log](evidence/postgres-verification.txt)

The unchanged search correction passed **9/9** cases, including the relevant document beyond the prior 160-candidate ceiling, Devanagari and Unicode retrieval, workspace scoping and conflicting records.

## Rust implementation and application integration

| Engine | Native implementation |
|---|---|
| Fact extraction | `crates/sxie-wave1/src/knowledge.rs` extracts structured facts and entities from text, preserving normalization, ordering and source references |
| Context processing | `context.rs` assembles budgeted context with governing rules, evidence, memory and message priorities |
| Cognitive | `cognitive.rs` assesses intent, missing information, confidence and grounding policy inputs |
| Decision | `decision.rs` applies deterministic abstention, escalation, human takeover and action-risk rules |
| Predictive | `predictive.rs` calculates time-series forecasts and capacity utilization |

The original TypeScript implementations and golden fixtures were preserved. The comparison runner exercised the two native binaries directly and checked default, opt-in, shadow and unavailable-binding paths at the application boundary. The existing orchestrator and knowledge publication call the guarded wrapper. The authenticated compute route exercises every module and verifies membership in the selected workspace before evaluating any input. It has no mutation or tool dispatch path. Context, cognition and decisions remain checked against TypeScript in opt-in Rust mode. Shadow evaluates pure computation and returns the TypeScript result.

## Measured performance

All times are milliseconds. Each kernel row used 250 release-build samples. TypeScript and Rust ran on the same environment and payload for each comparison. Native application path measurements include JSON serialization, the N-API boundary and result decoding.

| Workload | TypeScript p50 / p95 / p99 | Native app path p50 / p95 / p99 |
|---|---:|---:|
| Windows large facts, 27.9 KB | 1.387 / 3.063 / 4.975 | 3.462 / 4.191 / 5.276 |
| Linux large facts, 27.9 KB | 0.977 / 1.560 / 2.133 | 2.795 / 3.395 / 4.178 |
| Windows budgeted context | 0.006 / 0.009 / 0.029 | 0.022 / 0.066 / 0.089 |
| Linux budgeted context | 0.006 / 0.010 / 0.058 | 0.016 / 0.028 / 0.070 |

Large-fact throughput was **614 vs 285 operations/s** on Windows and **964 vs 357 operations/s** on Linux, TypeScript and native respectively. The large-payload crossing-only p50 was 0.0048 ms on Windows and 0.0179 ms on Linux. The corresponding raw native engine plus binding p50 was 3.2015 ms and 2.4855 ms. A typed Rust response serializer improved the Windows fact path during iteration. The measured native processing and serialization cost still exceeded the TypeScript baseline. Initial addon load was 10.754 ms on Windows and 1.428 ms on Linux for the sampled processes.

Large-fact batch RSS deltas were +55.10 MiB for TypeScript and −0.07 MiB for native on Windows, and −0.40 MiB and 0.00 MiB on Linux. These are point-in-time process deltas affected by garbage collection and allocator reuse. They provide neither peak memory nor an isolated native allocator measurement. The 2x throughput and 40% CPU/memory targets were not established. [Windows run](evidence/windows-native-benchmark-final.jsonl) · [Linux run](evidence/linux-native-benchmark.jsonl)

The assembled Windows Next.js HTTP test used 50 warm requests per mode against fresh processes of the same production build. The final TypeScript p50/p95/p99 was **45.869/51.767/52.979 ms**, Rust was **42.864/49.766/52.664 ms**, and shadow was **44.460/50.789/58.808 ms**. A prior repeat returned **33.849/47.521/48.256 ms** for TypeScript and **44.318/48.548/51.447 ms** for Rust. The loopback samples include authorization transport, policy comparisons and HTTP scheduling. Addon-load instrumentation confirmed zero loads in TypeScript and one each in Rust and shadow. The median advantage reversed across runs. [Final Windows HTTP run](evidence/windows-native-http-final.jsonl) · [First Windows HTTP run](evidence/windows-native-http.jsonl) · [Windows HTTP retest](evidence/windows-native-http-retest.jsonl)

The same production artifact started with Linux dependencies on WSL2's Linux filesystem. TypeScript p50/p95/p99 was **5.151/6.841/8.589 ms**, Rust was **5.582/7.933/9.423 ms**, and shadow was **8.227/14.376/16.256 ms**. The runtime loaded the Linux addon exactly once in each of the two enabled modes, with identical deterministic outputs. The verification preload was corrected to preserve the optional POSIX loader arguments. [Linux HTTP replay](evidence/linux-native-http.jsonl)

On the 9,600-chunk fixture, PostgreSQL TCP p95 was **18.879 ms** for staff, **21.627 ms** for customer and **17.396 ms** for legacy retrieval. PGlite measured **20.596/26.965/20.819 ms** on the same three paths. Both runs returned zero query errors. The 5 ms p95 budget remains unmet. Production database latency was outside this local fixture. [PostgreSQL benchmark](evidence/postgres-performance-final.jsonl) · [PGlite benchmark](evidence/pglite-performance-final.jsonl)

## Regression and recovery

The guarded local Next.js production build `yp9Vo7kiWeD-0ntdywpjP` completed with 225 generated entries. Web lint, SEO, integrity, RBAC, database security, privacy, hybrid authentication, billing, Creem, AI admission, usage event, SXIE behavior and migration checks passed. The Android KMP shared Gradle suite was rebuilt and returned **11/11** tests. Chromium exercised the homepage, anonymous dashboard redirect, built compute route and workspace denial. [Verification evidence](VERIFICATION_EVIDENCE.md)

### Open before native release

- The assembled Next.js production artifact passed fixture replay on both Windows and Linux. Hosted function packaging, artifact location and native runtime loading remain unverified. iOS/Xcode execution was unavailable on this Windows host.
- The TypeScript control plane remains responsible for API authorization, retrieval and persistence, provider orchestration, sensitivity and publication policy, governed memory, effects and approval handling. Pending action parameters still live in process memory for approval, and ambiguous external receipts need explicit reconciliation. Context, decision and prediction run in the authenticated compute route without taking over existing production flows.
- Wave 1 provides a native N-API build. A WASM runtime, additional production integration and enabling the native default remain outside the locally verified operation.

The recovery point is the existing checkout at `8fd0457` plus local changes. No merge, push or deploy was performed. [Recovery](RECOVERY_AND_RESUME.md) · [Status](TASK_STATUS.md)
