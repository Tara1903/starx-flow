# Acceptance Matrix (M17 & Section 28)

Weighted model (targets `≥9.7/10` evidence-backed local acceptance, never `10/10`):

| Category | Weight | Local Impl | Local Runtime | Hosted Prod | Provider Infra |
|---|---:|---:|---:|---|---|
| Disk IO reduction & measurement quality | 25% | Pending M16 | Pending M16 | PENDING_M27 | BLOCKED (no EBS/IO series) |
| Storage efficiency & sustainable growth | 20% | Pending M10 | Pending M16 | PENDING_M27 | UNVERIFIED (`pg_net` 0.20.0) |
| Write amplification & WAL efficiency | 15% | Pending M05 | Pending M16 | PENDING_M27 | UNVERIFIED |
| Scheduler & event-driven efficiency | 10% | Pending M03 | Pending M16 | PENDING_M27 | UNVERIFIED |
| Temporary IO & memory efficiency | 10% | Pending M07 | Pending M16 | OPEN_UNATTRIBUTED | BLOCKED (`6.52–6.65 GiB/day`) |
| Security, correctness & durability | 15% | Pending M21 | Pending M20 | PENDING_M27 | N/A |
| Documentation & recoverability | 5% | In progress | In progress | N/A | N/A |

Phase 5.1 (`-93.2%` idle posts) and Phase 5.2 (`42`-day drain, doc-local RAG dedupe) are **baseline**, never double-counted. Local benchmarks never prove Supabase Nano production capacity.
