# Baseline benchmarks

The 3.1 report's figures were checked against the versioned measurement files and the actual checkout. In Phase 0, two fresh serial repetitions per environment used the existing release addons, frozen fixture, reference TypeScript and PostgreSQL. No candidate implementation ran. This verifies the direction of the reported gaps while showing that the absolute values vary with the session.

| Large-fact workload | Retained 3.1 p50 TS / Rust | Fresh Phase 0 p50 TS / Rust | Fresh p95 TS / Rust | Fresh throughput TS / Rust |
|---|---:|---:|---:|---:|
| Windows, 27,894 bytes | 2.35 / 4.98 ms | 0.997–1.003 / 1.736–1.764 ms | 2.120–2.177 / 2.205–2.424 ms | 868–871 / 545–561 ops/s |
| Linux under WSL2, same fixture | 1.92 / 4.04 ms | 0.813–0.856 / 1.708–1.812 ms | 1.518–1.639 / 2.243–2.492 ms | 1,067–1,085 / 533–570 ops/s |

Each path used 250 timed calls per process. Fresh p99 was 3.365–3.650 ms for Windows TypeScript and 2.670–3.038 ms for Rust. Linux p99 was 1.887–2.198 ms for TypeScript and 2.555–3.767 ms for Rust. Addon load samples were 1.497–1.631 ms Windows and 8.534–8.605 ms Linux. Fresh bridge p50 with prepared JSON was 1.459–1.479 ms Windows and 1.364–1.425 ms Linux. Echo crossing p50 was 0.0038–0.0039 ms Windows and 0.0158–0.0159 ms Linux. Echo omits processing and measures only its own crossing and string handling. The Windows CPU timer returned zero for some very short batches, so those values are below timing resolution. Sample RSS deltas include allocator and garbage-collection effects. [Windows run 1](evidence/phase0-windows-native.jsonl) · [Windows run 2](evidence/phase0-windows-native-repeat.jsonl) · [Linux run 1](evidence/phase0-linux-native.jsonl) · [Linux run 2](evidence/phase0-linux-native-repeat.jsonl)

| 9,600 chunks | Retained 3.1 p95 | Fresh p95 over two runs | 5 ms engineering target |
|---|---:|---:|---|
| Staff | 19.857 ms | 6.412–6.825 ms | Unmet |
| Customer-grounded | 22.805 ms | 7.916–8.159 ms | Unmet |
| Legacy | 18.455 ms | 6.246–6.310 ms | Unmet |

Each fresh SQL run used the same 120-document seed, five query shapes and 100 measured requests per path. Both runs had zero query errors. The broad customer inner plan was 4.739–4.757 ms server time and SELECT 1 p95 on the reused TCP pool was 0.216–2.387 ms. These measurements include two session snapshots and synthetic input. The fixture's `benchmark` field signals that the runner finished. The 5 ms acceptance decision is evaluated separately. [PostgreSQL run 1](evidence/phase0-postgres-9600.jsonl) · [PostgreSQL run 2](evidence/phase0-postgres-9600-repeat.jsonl)

A separate Windows release run of the existing Rust example measured 1.4537 ms pure fact kernel, 0.0066 ms input JSON parsing, and 0.0778 ms output serialization p50. The example synthesizes the same 450-line document shape and times each stage independently for 250 operations. The result supports prioritizing extraction over protocol redesign. [Windows stage profile](evidence/phase0-windows-fact-profile.jsonl)

| Verification item | Phase 0 audit |
|---|---|
| Native parity | Fresh 304/304 and zero unexplained differences on both platforms in both repetitions |
| SQL replay, workflow and retrieval | Fresh 85 migrations over authenticated TCP with local shims, independent workers, approvals and receipts. Fresh retrieval 9/9 |
| Android | Existing local XML reports independently read as 11 tests and 0 failures. Gradle was not rerun in Phase 0 |
| Browser and packaging | Retained production artifact `JFm0PBBpSnfKlQZ4ONVNy`, seven traces, Windows Chromium and Linux missing-addon checks. These artifact and browser tests were not rerun in Phase 0 |
| Simulation | Retained inbound fixture p50 of 31.177 ms TypeScript and 31.241 ms Rust. Measured simulator wait around 24–25 ms. Actual model execution, network round trips and hosted latency are unverified |

[TCP replay](evidence/phase0-postgres-replay.txt) · [Correctness](evidence/phase0-retrieval.txt) · [Retained verification](../intelligence-engine-v3.1/VERIFICATION_EVIDENCE.md)

## Paired implementation comparisons

The 3.1 addon and frozen TypeScript module were used in the same experiment processes as their 3.2 counterparts. Five Windows and five WSL2 processes each measured 1,000 warmed calls per variant and workload. The raw files contain p50/p90/p95/p99, maximum, throughput, CPU and memory deltas. The initial TypeScript experiment used a per-line currency check and was followed by a document-level guard and a module-scope pattern trial. The final source uses the frozen extractor. Native timings from those runs use the final Rust artifact.

| Dense Rust extraction | 3.1 p50 / p95 / p99 | 3.2 p50 / p95 / p99 | Median throughput |
|---|---:|---:|---:|
| Windows | 2.197 / 2.701 / 3.598 ms | 2.029 / 2.459 / 2.843 ms | 443 to 490 ops/s |
| Linux WSL2 | 2.169 / 2.765 / 3.465 ms | 1.920 / 2.336 / 2.941 ms | 452 to 514 ops/s |

Each cell is the median of five per-run percentiles. Native before/after p50 ranges were 2.068–5.394 / 1.866–4.766 ms on Windows and 2.093–2.431 / 1.868–2.104 ms on Linux. Adding the Rust kernel optimization improved these paired figures while leaving the absolute gate open. Linux and Windows use different Node versions and are independent populations. [Windows sample](evidence/facts-windows-5.jsonl) · [Linux sample](evidence/facts-linux-5.jsonl)

## TypeScript candidate decision

Five paired processes per OS tested the document-level guard with 1,000 timed samples per workload and path. Percentiles below are medians across processes.

| Workload | Reference p50 / p95 / p99 | Candidate p50 / p95 / p99 |
|---|---:|---:|
| Windows dense | 2.847 / 3.746 / 4.617 ms | 3.011 / 5.449 / 7.854 ms |
| Windows sparse | 12.662 / 16.740 / 20.182 ms | 0.341 / 0.494 / 0.641 ms |
| Linux dense | 1.030 / 1.499 / 1.955 ms | 1.048 / 1.570 / 1.929 ms |
| Linux sparse | 4.814 / 5.709 / 6.584 ms | 0.128 / 0.172 / 0.293 ms |

A separate Windows experiment shared the pricing regex at module scope and used RegExp.exec with the original expression. It interleaved 50-call blocks and checked entire fact and entity results. Sparse p50 fell from 11.727–12.586 ms to 0.237–0.252 ms. Dense p95 rose from 3.256–3.347 ms to 3.394–3.609 ms. The production-default TypeScript source was restored to the frozen version after the experiments. [Windows paired retest](evidence/typescript-windows-5.jsonl) · [Linux paired retest](evidence/typescript-linux-5.jsonl) · [Shared-regex experiment](evidence/typescript-pattern-trial-2.jsonl)
