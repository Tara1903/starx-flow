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
