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
