# Acceptance

| Phase 5.1 target | Classification | Evidence |
|---|---|---|
| Idle HTTP 90–95% | PARTIAL | 93.21% versus one post per tick, plus a 10-minute idle sample |
| Avoidable DB operations 70–90% | PARTIAL | Atomic authorization and local duplicate embedding accounting only |
| Unchanged writes 95–100% | PARTIAL | 50 unchanged insight upserts yielded zero writes locally |
| Application temporary IO ≥90% | UNVERIFIABLE | No matched production attribution |
| Zero observer spill | FAILED | Legacy diagnostic spilled locally |
| Avoidable WAL 50–80% | UNVERIFIABLE | No equivalent pre-change workload |
| Idle frontend 70–90% | PARTIAL | 20 polls versus 100 modeled for the subscribed inbox |
| Duplicate AI processing 50–80% | PARTIAL | 91.67% fewer mock calls on identical inputs |
| Security and durability | PARTIAL | Targeted checks passed, integrated coverage pending |
| Additional spend | VERIFIED | ₹0 |

Local implementation and runtime acceptance are partial. Production acceptance is pending M18. Provider acceptance is blocked by missing attribution. The 9.7 target is unmet. No combined production score.

## Local evidence scores

These are engineering judgments out of ten. The implementation column rates the code and investigation. The runtime column rates demonstrated fixture behavior. Scores reflect remaining gaps, especially missing dominant attribution and integrated behavior.

| Category | Weight | Implementation | Runtime | Limitation |
|---|---:|---:|---:|---|
| Root cause | 25% | 6 | 5 | Dominant source unknown |
| Database and scheduler | 20% | 7 | 6 | Observer fixed, active workload incomplete |
| Application and intelligence | 15% | 7 | 6 | Duplicate-heavy fixture and isolated browser |
| Security and durability | 15% | 9 | 8 | Integrated revocation pending |
| Performance and scalability | 10% | 6 | 5 | Limited workload mix |
| Functional regression | 10% | 9 | 8 | Full local checks, combined branch pending |
| Documentation and recovery | 5% | 9 | 8 | Provider and rollout steps pending |

Weighted local implementation 7.25/10. Weighted local runtime 6.25/10. No production or provider score.

## Phase 5.2.1 weighted local assessment

| Category | Weight | Implementation | Runtime | Basis |
|---|---:|---:|---:|---|
| Root cause | 25% | 7 | 6 | Mechanisms reproduced, dominant workload unknown |
| Database and scheduler | 20% | 8 | 7 | Exact receipt reconciliation and idle/cleanup cost evidence |
| Application and intelligence | 15% | 8 | 7 | Bounded failures, mixed retrieval and realistic text fixtures |
| Security and durability | 15% | 9 | 8 | Authenticated TCP replay, no integrated Phase 6 revocation proof |
| Performance and scalability | 10% | 7 | 6 | Additional profiles and PG17 accounting, limited production equivalence |
| Functional regression | 10% | 9 | 8 | Local workflow and supplemental checks |
| Documentation and recovery | 5% | 9 | 8 | Provider request and recoverable checkpoints |

Weighted implementation 7.95/10. Weighted runtime 6.95/10. These judgment scores measure local evidence, with no production or provider score. Root-cause attribution remains partial. The 9.7 goal is unmet. M18 is unauthorized.
