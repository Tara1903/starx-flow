# Acceptance criteria and resource budgets

## Fixed objectives from the mandate

| Metric | Engineering target | Stretch |
|---|---:|---:|
| Windows native large-fact p50 | ≤1.5 ms | ≤0.8 ms |
| Linux native large-fact p50 | ≤1.2 ms | ≤0.6 ms |
| Staff, customer and legacy retrieval p95 at 9,600 chunks | ≤5 ms | ≤3 ms |
| Frozen native parity | 304/304 preserved per platform | Expanded, zero unexplained differences |
| Frozen retrieval correctness | 9/9 preserved | Broader ranked and grounded evaluation |
| Additional expenditure | ₹0 | ₹0 |

Use paired verified 3.1 measurements and retain the earlier reported absolute baseline as context. Passing a single run cannot promote a candidate. Native promotion requires reproducible operational advantage, successful packaging and rollback, full safety and behavior, and explicit owner authorization for production activation.

## Proposed baseline-relative decision thresholds

These are Phase 0 proposals for owner approval. They do not replace the fixed targets.

| Area | Proposed local threshold |
|---|---|
| End-to-end first byte, TTFT and full latency | On the workload that a change targets, aim for at least 10% improvement in app-owned p50 or p95. Report direct simulated inference delay independently. No >5% repeatable p99 regression at steady load against the same 3.1 fixture |
| Throughput per CPU and adoption | Seek at least 15% improvement in throughput per CPU-second or p95 complete-path latency for the proposed route, with a paired 95% interval that excludes zero and preserved correctness |
| Event loop and cold start | No >5% repeatable warm event-loop p99 or cold request p95 regression under equivalent load. Use absolute milliseconds and compare confidence intervals when baselines are near timer resolution |
| Memory and resource pressure | Proposed 512 MiB RSS guard for a single 4-client compute process. At 16 clients, peak ≤1 GiB and no more than 10% above the paired maximum. After warm-up and steady offered load, no monotonic retained growth >16 MiB per 10 minutes across repeated runs. Record startup and high-water memory separately |
| Queues, deadlines and admission | Experimental worker count starts at two with at most four waiting jobs per worker process pool and 16 MiB aggregate queued payload. Measure 1/2/4 workers after resource audit. Saturation uses the existing bounded pure fallback or deferral within the existing caller contract. Cancel queued work when its caller cancels |
| Incremental cache | Start within a request. Any process cache prototype caps at 16 MiB and 1,024 entries with ≤2 MiB per workspace and explicit TTL and tenant/version-aware invalidation. Verify bytes and evictions at the cap |
| Tokens and database round trips | Candidate scope targets at least 10% median token reduction or one fewer paired backend round trip without changing grounded answers, required cited facts, safety or tenant visibility |
| SQL integrity and quality | Exact path preserves eligibility, order and citations. Include role changes, archives, deletions and conflicts. Any approximate candidate requires independent relevance metrics and an exact authoritative fallback. Customer-critical approved fixtures require full recall |

## Final score

Score each category on the verified required checks in its denominator and apply the mandate's weights. Within a category, publish the scored indicators and the evidence for each before calculating its score. Mandatory blocked or unverified items remain in its denominator. An approved verified alternate can fulfill an indicator. Record scope exclusions independently.

| Category | Weight |
|---|---:|
| Functional correctness and intelligence quality | 20% |
| Performance and resource efficiency | 25% |
| Security and tenant isolation | 15% |
| Reliability and transactional correctness | 15% |
| Architecture and maintainability | 10% |
| Cross-platform and production readiness | 10% |
| Documentation and recoverability | 5% |

Target ≥9.7/10. Phase 0 has no final score. Critical security, reliability or correctness failure and unverified required gates prevent unconditional acceptance at any score.

## Local assessment

Windows and Linux each passed 316 deterministic cases, including the original 304. The dense Rust p50 and exact 9,600-chunk p95 targets remain open. The experimental SQL met result equivalence in the paired corpus, and the tested runtime selection remains TypeScript. The context experiment measures synthetic latency and does not certify live model behavior. Separate release and hosted gates remain in the denominator.
