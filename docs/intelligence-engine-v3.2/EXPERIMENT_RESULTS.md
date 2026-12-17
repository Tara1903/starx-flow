# Experiment ledger

| Experiment | Status | Observation and decision |
|---|---|---|
| Verify the checkout against 3.1 recovery | Confirmed | All 119 3.1 task paths matched through a temporary index. Repository layout and allowlisted fixtures are reusable |
| Replay the 3.1 native controls | Confirmed | Two sequential fresh runs per platform passed 304/304. The same optimized Rust artifact remained slower than TS in warm large-document p50. Quieter absolute times differed considerably from retained measurements |
| Profile the current fact kernel directly | Confirmed for a single Windows release process | 1.4537 ms pure extraction, 0.0066 ms input parsing and 0.0778 ms serialization p50. The release example ran outside Node with the existing Cargo lockfile |
| Replay 9,600-chunk SQL | Confirmed | 9/9 retrieval and independent 85-migration TCP replay passed. Staff, customer and legacy p95 all exceeded 5 ms on both runs. Ranked broad matches remain the first DB investigation |
| Existing deferred hydration experiment | Confirmed in discovery only | Fresh p95 was 5.982 vs 6.460 ms and 7.031 vs 7.506 ms for late versus eager payload. Tests compared exact ordered rows. Neither run met 5 ms in the candidate path. Keep it as one controlled candidate for phase 5 |
| Wave 1 fact profile and thin LTO | Retained evidence audited | Prior isolated profile points at kernel work. A single 3.1 LTO trial is insufficient to select a new release profile. Rebaseline current artifacts after approval |
| Typed binding, worker pool, cache, SIMD and native promotion | Pending approval and evidence | No implementation or trial candidate changes in Phase 0 |

No new service, dependency, migration or provider job was introduced. The benchmark run's result was greater than 5 ms even though the runner completed successfully. [Raw baseline and reproduction](BASELINE_BENCHMARKS.md)

## Durable enqueue outage and process recovery

The pre-fix service was run with a configured transport returning HTTP 503 and PostgreSQL error 57P01. The producer received an event ID and had one process-memory event. A second Node process had zero events. The resulting acknowledgement did not represent persisted work.

With the fix, a configured outage or rollback returned a typed storage failure and created zero durable or process-memory events. The integration fixture also terminated a PostgreSQL backend during an open enqueue transaction. The event rolled back. A separately committed enqueue whose transport lost the acknowledgement was recovered by fresh producer processes using the same idempotency key. An altered request was rejected as an idempotency conflict, and one worker settled the recovered event. [TCP fault evidence](evidence/outbox-durability.txt)

## Controlled optimization dispositions

| Experiment | Outcome |
|---|---|
| PostgreSQL force custom plans | Rejected. Throughput fell across all three measured paths. Customer p95 was effectively unchanged in the trial. |
| Rank before projecting wide fields | Exact equality on paired inputs. At 9,600 chunks with 1,000 samples per path, p95 fell from 20.83 to 17.46 ms for staff, 23.07 to 18.65 for customers, and 20.88 to 17.67 for legacy. The broad customer stratum fell from 30.33 to 21.19 ms. At 100 chunks the candidate was slower in all paths. Retained as a fixture. |
| Rust typed attributes and cheap short-prefix handling | Retained for the optional addon. Dense median p50 improved about 8% on Windows and 11% on Linux in the paired runs. The absolute target and TypeScript crossover remain open. |
| TypeScript per-line currency guard and trimmed traversal | Rejected after substantial Windows dense p99 and RSS regressions. The sparse speedup justified the simpler document-level guard retest. |
| Context dependency scheduling | Retained. Three paired runs showed p50 of 77.26–77.79 ms before and 46.37–47.09 ms after. Outputs matched for the allowed lead in all runs. The candidate exercised foreign-lead denial and public-context isolation. |
| Reuse conflict snapshots, compress live prompt, replace native boundary or add adaptive routing | Deferred. A fresh conflict check can observe changes between stages. Live prompt and provider evidence is absent, and the pure kernel remains the dominant measured native cost. No crossover justified a new runtime. |

[SQL diagnostics](evidence/retrieval-rank-projection-diagnostics.jsonl) · [Context baseline](evidence/context-before-1.jsonl) · [Context candidate](evidence/context-after-1.jsonl)

| TypeScript follow-up | Result |
|---|---|
| Document-level currency guard | Rejected. Windows sparse p50 fell from 12.662 to 0.341 ms. Dense p95 rose from 3.746 to 5.449 ms, and dense p99 from 4.617 to 7.854 ms. |
| Module-scope price regex and document guard | Rejected. Three interleaved Windows runs improved sparse p50 and increased dense p95 in every pair. The final checkout restores the frozen TypeScript extractor. |

The guarded TypeScript copy is recoverable at the optimization checkpoint. The module-scope trial used that copy, moved the original non-global pricing expression to a module constant and replaced the equivalent line match with RegExp.exec. Each trial confirmed full output equality for the dense and sparse fixtures. The candidate is retained as evidence. [TypeScript comparisons](BASELINE_BENCHMARKS.md)

## Rust scan trial

A Windows release-only comparison used one compiled crate for both implementations and alternated 50-call blocks. One RegexSet replaced the baseline lowercase ASCII marker scans, leaving the existing capture expressions and non-ASCII path intact. Three runs matched full serialized output for all three inputs. Dense p50 rose from 1.276–1.364 ms to 1.392–1.455 ms. Sparse p50 also regressed. Mixed-language p50 improved, with mixed p95 results. The production and optional addon code keep the existing marker scans. [Trial 1](evidence/rust-prefilter-1.jsonl) · [Trial 2](evidence/rust-prefilter-2.jsonl) · [Trial 3](evidence/rust-prefilter-3.jsonl)

At 9,600 chunks, a 500-sample paired experiment discouraged PostgreSQL sequential scans for the candidate session. Full ordered responses still matched. Staff p95 rose from 10.55 to 42.83 ms, customer from 26.48 to 33.30 ms, and legacy from 21.81 to 22.73 ms. The broad staff and customer query also regressed. This tested plan selection under the available indexes, with the final HTTP soak active on the same host. Production planner settings were preserved. [Index plan trial](evidence/retrieval-index-plan-trial.jsonl)
