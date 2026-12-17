# StarX Intelligence Engine 3.2 engineering report

**Local stabilization on integration/sxie-v3-wave1. Release acceptance remains open.**

The outbox now surfaces unconfirmed durable writes. Scoped CRM context assembly starts dependent reads as soon as the authorized lead is available. The optional Rust fact engine uses typed attributes and cheaper UTF-safe short prefixes. The TypeScript fact extractor uses the frozen implementation. Two candidate pricing guards improved sparse inputs and regressed the Windows dense-document tail. Exact PostgreSQL ranking remains on its existing released path.

## Durability and correctness

The original producer returned an event ID when the configured database transport failed. The ID referred to a process-local event, which vanished on restart. The revised producer returns a typed storage error and leaves no process-local event. Across authenticated PostgreSQL TCP sessions, a backend terminated before commit left zero events. When commit succeeded but the response was lost, fresh processes returned the same committed event ID on retry. PostgreSQL rejected the same key with different content, and one worker claimed and settled the event. The workflow test verified failed and successful audit outcomes.

Worker completion counts require a confirmed settlement. A manual worker request operates on its authenticated selected workspace. The TCP suite also verified publication races, workspace isolation, transaction rollback, stale lease fencing, dead-letter recovery, durable approval recovery, action reservation and receipt reconciliation. Tests used synthetic actions and the local database. Transaction evidence covers the tested enqueue and settlement boundaries. Separate actions in a workflow can finish independently of a failed enqueue, and a database interruption can prevent an audit record from being persisted. [Outbox evidence](evidence/outbox-durability.txt) · [TCP and release regression retest](evidence/regression-retests.txt)

## Before and after

| Workload | Reference | Candidate or delivered | Result |
|---|---:|---:|---|
| CRM context assembly, three paired fixture runs | p50 77.26–77.79 ms, p95 79.12–84.41 ms | p50 46.37–47.09 ms, p95 50.48–62.30 ms | Retained. The scoped lead and matching output were checked in every run |
| Dense Rust facts on Windows, median of five runs | p50 2.197 ms, p95 2.701 ms | p50 2.029 ms, p95 2.459 ms | Improved relative to Rust 3.1. Above 1.5 ms p50 |
| Dense Rust facts on Linux under WSL2, median of five runs | p50 2.169 ms, p95 2.765 ms | p50 1.920 ms, p95 2.336 ms | Improved relative to Rust 3.1. Above 1.2 ms p50 |
| Staff SQL at 9,600 chunks, 1,000 paired calls | p95 20.83 ms | p95 17.46 ms experimental | 5 ms gate open |
| Customer-grounded SQL at 9,600 chunks, 1,000 paired calls | p95 23.07 ms | p95 18.65 ms experimental | 5 ms gate open |
| Legacy SQL at 9,600 chunks, 1,000 paired calls | p95 20.88 ms | p95 17.67 ms experimental | 5 ms gate open |
| Full simulated inbound Web turn, TypeScript with synthetic generation | p50 31.18 ms, p95 35.88 ms | p50 31.45 ms, p95 35.58 ms | No practical overall latency gain demonstrated on this workload |

The SQL comparison includes TCP and decoded response time. Overlapping broad queries still rank almost the entire eligible corpus. Customer broad-query p95 dropped from 30.33 to 21.19 ms in this diagnostic. The projection also increased some small-corpus latencies. The 5 ms and 3 ms targets remain open. The reference and trial returned the same complete ordered fields, with 218 additional comparisons across languages, query shapes, limits, organizations and personal ownership. RPC execute grants were identical. All 9 retained retrieval scenarios passed. No 3.2 SQL migration was added. [SQL diagnostic](evidence/retrieval-rank-projection-diagnostics.jsonl) · [Regression evidence](evidence/regression-detail.txt)

The context fixture preserved the expected dossier, workflow and customer preference. It also verified no dependent CRM reads for public context or a foreign lead. The synthetic inbound provider delayed each response and made one simulated model call per turn. It cannot establish live inference latency or token savings. The eight-industry synthetic quality suite passed all eight checks in each industry and averaged 269 approximate budgeted tokens. Production prompt and provider behavior remain on the existing contract. [Baseline context](evidence/context-before-1.jsonl) · [Scoped context](evidence/context-after-1.jsonl) · [Simulated workflow](evidence/workflow-simulated-windows.jsonl)

## Release fixture and promotion

The isolated Next.js 16.4.6 build ID is 9rbhQMTK5wUOGUnUTyBKY. npm ci completed with zero reported npm advisories. The build generated 226 pages and traced the Linux addon across seven routes. Chromium exercised the built homepage, dashboard redirect, administrator compute boundary and sibling workspace denial. The same artifact started in a Linux-local WSL2 fixture. It loaded the native addon once in each enabled mode, and the missing-addon case returned equivalent output with no loads. The ELF imports require glibc 2.34. Windows uses x86-64 MSVC Rust 1.100.1 and Node 26.4.0. Linux execution used GNU x86-64 and Node 24.14.0.

- 316/316 deterministic fixtures passed on both platforms, preserving all 304 cases. The release test exercised native, shadow, workspace authorization and TypeScript fallback. Rust formatting, all-target Clippy and two unit tests passed.
- Lint, SEO and built-output audit, integrity, 40 security/RBAC checks, 10 API and mobile contract checks, synthetic workflow, crash recovery, fleet and privacy export passed. The independent database replay covered 85 migrations over authenticated PostgreSQL 17.12. A regression command wrapper initially mispassed three one-argument invocations. The corrected commands passed, with tsx required for the privacy fixture's Next.js imports.
- Hosted runtime, live provider behavior and macOS/Xcode iOS verification remain independent gates. A live external calendar reschedule result still requires trustworthy operation correlation. No native production activation is authorized.

[Build](evidence/final-build.txt) · [Traced addon](evidence/final-native-artifact.txt) · [Windows HTTP](evidence/final-http-windows.jsonl) · [Linux packaging](evidence/final-linux-packaging.txt) · [Rust](evidence/rust-verification.txt) · [Privacy retest](evidence/privacy-retest.txt)

## Engineering decisions

The exact SQL projection remains a benchmark fixture. Forced custom plans reduced throughput, and the narrow ranking approach fell short of the acceptance budget. Native scheduling, protocol replacement, cross-turn caching and an adaptive router had insufficient measured benefit for adoption. End-to-end token reduction still needs comparable final prompt inputs and provider-side measurements. TypeScript remains the production default. [Experiment register](EXPERIMENT_RESULTS.md) · [Architecture](ARCHITECTURE_DECISIONS.md)

## Concurrency and resource observations

The pre-final 16-client trial coincided with host build activity. Its TypeScript, Rust and shadow p95 values were 808, 802 and 971 ms. Final production artifact 9rbhQMTK5wUOGUnUTyBKY passed all 192 responses per mode at 16 clients and all 384 per mode at 32 clients. Each response matched the corresponding reference. Final p95 values show how mode ordering changes with load.

| Final Windows test | TypeScript p95 / peak RSS | Rust p95 / peak RSS | Shadow p95 / peak RSS |
|---|---:|---:|---:|
| 16 clients | 105.84 ms / 186 MiB | 96.79 ms / 193 MiB | 134.19 ms / 208 MiB |
| 32 clients | 300.96 ms / 217 MiB | 330.41 ms / 221 MiB | 178.97 ms / 231 MiB |

At 32 clients, TypeScript throughput was 224.9 requests per second, Rust 157.9, and shadow 266.1. Rust event-loop p99 reached 84.21 ms. These bounded single-run measurements verify behavior and process memory under the tested load, with the 15-minute result recorded separately. They leave the native promotion gate open. [16 clients](evidence/final-http-windows-16.jsonl) · [32 clients](evidence/final-http-windows-32.jsonl)

The Android Debug APK assembled in an isolated tracked-source fixture with no release signing or Firebase configuration. Its 11 shared tests passed. An earlier checkout-based debug invocation was excluded from the evidence because its Gradle configuration could read owner signing metadata. The native boundary test on each OS rejected 257 malformed inputs, an unknown engine and an oversized UTF-8 payload. Each process then returned the exact expected extraction for a valid payload. [Android](evidence/android-isolated.txt) · [Windows native boundaries](evidence/native-boundaries-windows.jsonl) · [Linux native boundaries](evidence/native-boundaries-linux.jsonl)

## Built compute comparisons

These are separate artifact runs. They used equivalent local inputs but different cache, background load and power conditions. The figures document observed changes and do not establish a repeatable native or end-to-end improvement.

| Platform and mode | 3.1 p50 / p95 / p99 | 3.2 p50 / p95 / p99 | Four-client 3.1 to 3.2 p95 |
|---|---:|---:|---:|
| Windows TypeScript | 37.79 / 49.53 / 50.13 ms | 45.24 / 51.28 / 51.76 ms | 60.94 to 35.14 ms |
| Windows Rust | 45.47 / 58.78 / 151.40 ms | 45.57 / 50.47 / 57.67 ms | 220.09 to 38.80 ms |
| Windows shadow | 41.27 / 53.37 / 60.45 ms | 43.79 / 49.80 / 53.51 ms | 93.15 to 33.77 ms |
| Linux WSL2 TypeScript | 18.03 / 23.76 / 25.00 ms | 6.67 / 9.73 / 10.42 ms | 67.17 to 28.95 ms |
| Linux WSL2 Rust | 14.64 / 18.30 / 23.14 ms | 6.60 / 10.17 / 12.02 ms | 45.30 to 26.68 ms |
| Linux WSL2 shadow | 13.58 / 17.05 / 17.33 ms | 7.71 / 10.88 / 13.09 ms | 43.96 to 24.77 ms |

All final built modes matched the reference response. One native load per enabled mode was observed for both targets. The missing-addon build produced equivalent results with zero native loads. The final four-client peak RSS ranged from approximately 169 to 178 MiB on Windows and 194 to 199 MiB under WSL2. These measurements do not isolate native allocation. [3.1 Windows](../intelligence-engine-v3.1/evidence/http-windows-final.jsonl) · [3.1 Linux](../intelligence-engine-v3.1/evidence/http-linux-final.jsonl) · [Final Windows](evidence/final-http-windows.jsonl) · [Final Linux](evidence/final-http-linux.jsonl) · [Linux fallback](evidence/final-http-linux-fallback.jsonl)

## Remaining limits

A producer retry with the same key safely recovers a committed follow-up after acknowledgement loss. The application reports a confirmed noncommit as a failure. The checkout does not introduce durable recovery for an inbound request that cannot persist any event, and automatic retry of the entire inbound turn would also need to account for independent side effects. Existing delay values are carried in the follow-up payload. Timing accuracy for those delays was outside the tested durability scenarios. Learning proposal persistence and optional diagnostic scans still use best-effort paths. These have no broader durable-delivery certification in this report.

No repeatable native crossover justifies adaptive routing. No cache, pool or queue candidate qualified for a rollout or its corresponding long-duration validation. The existing seven-layer prompt passed the available synthetic quality tests. Equivalent live responses, live token consumption and time to first token remain unverified. Hosted runtime and iOS require their own environments and authorization. No provider was called outside the synthetic fixtures and no production, deployment, branch merge or remote push occurred.

## Commercial and operational impact

The repaired outbox removes the false-success acknowledgement in the tested outage path. Operators can reconcile a committed follow-up by its idempotency key. The scoped CRM path reduces waiting behind unrelated workflow reads and avoids dependent loads for contacts outside the selected context. Hosted latency savings and inference cost reductions remain unmeasured. Existing API and mobile client contracts passed the relevant fixtures.

## Sustained retrieval on the existing exact SQL

On PostgreSQL 17.12 over authenticated TCP, the 180-second run checked all 3,500 complete ordered results across four clients and three RPCs. It completed with zero errors at 19.44 requests per second. Mixed-query p95 was 13.72 ms for staff, 14.20 ms for customer grounding and 13.66 ms for legacy. This overlapped the Windows HTTP soak. The results verify sustained correctness with concurrent activity, while the controlled paired rank experiment remains the comparison for query changes. [Retrieval run](evidence/retrieval-soak.jsonl)

## Final compute soak

The rebuilt Windows artifact served 14,012 verified responses in 900.04 seconds with four clients and zero errors. It delivered 15.57 requests per second. Request p50/p95/p99 was 31.65/41.26/49.34 ms. Sampled RSS started at 167.1 MiB, ended at 166.7 MiB and peaked at 193.0 MiB by the process counter. Event-loop p99 was 21.58 ms at the last sample. The measured process CPU rate was 0.080 CPU-seconds per wall second during sampling. The fixture exercised compute with synthetic inputs while SQL experiments and Linux packaging also ran locally. It captures 15-minute stability for this workload. The roadmap's 30-minute retention and hosted performance evidence remain open. [Compute soak](evidence/final-http-soak.jsonl)

## Weighted acceptance audit

Verified indicators are counted once within each category. Open indicators remain in the denominator. The weighted sum is 72.02% of the defined local and release evidence, or **7.2/10** against the 9.7/10 target.

| Category and weight | Verified indicators | Open indicators |
|---|---|---|
| Functional correctness and intelligence quality, 20% | 7 of 8. Frozen native parity, exact retrieval, multilingual results, eight-industry evaluation, full lifecycle E2E, scoped CRM parity, HTTP/mobile contract | Live grounded output quality |
| Performance and resource efficiency, 25% | 4 of 12. Paired stage baseline, CRM latency improvement, tested peak RSS guard, sustained local workload verification | SQL p95, Windows Rust p50, Linux Rust p50, repeatable native advantage and tails, token reduction under the live prompt contract, overall app latency improvement, baseline-relative cold and first-token targets, long retention |
| Security and tenant isolation, 15% | 6 of 7. Selected-workspace API, database grants and cross-workspace checks, public and scoped CRM, RBAC and safe errors, privacy export, native input bounds | Revocation across active sessions under sustained runtime load |
| Reliability and transactional correctness, 15% | 7 of 9. Producer failure semantics, transaction rollback and connection loss, idempotent restart retry, worker lease fencing, approval recovery, publication and dead-letter recovery, task and action receipt consistency | Automatic recovery when an inbound turn fails before any event can persist, live external receipt reconciliation |
| Architecture and maintainability, 10% | 5 of 5. Existing runtime interface, TypeScript default, conservative side-effect replay policy, contained SQL experiment, no added dependencies | |
| Cross-platform and production readiness, 10% | 4 of 6. Windows native and Chromium, Linux packaging and fallback, Android shared verification, Android Debug assembly | Hosted runtime, iOS on macOS |
| Documentation and recoverability, 5% | 4 of 4. Preserved 14 documents, paired raw evidence, architecture and rejection ledger, recoverable local checkpoint chain | |

[Acceptance criteria](ACCEPTANCE_CRITERIA.md) · [Regression evidence](evidence/regression-detail.txt) · [Final targeted checks](evidence/final-targeted.txt) · [Durable worker](evidence/final-outbox-tcp.txt) · [Recovery](RECOVERY_AND_RESUME.md)
