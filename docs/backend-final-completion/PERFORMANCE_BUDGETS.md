# Backend Performance Budgets & Measurement Methodology

All timings must strictly separate: **DB round-trip**, **TypeScript/Rust compute**, **RAG/hybrid retrieval**, and **external AI provider latency** (`NVIDIA` vs `Gemini`), measured across cold and warm passes on local PG `17.12-4` and production `https://starx-flow.runs-on.dev/`.

| Workload | Measurement Component | Warm Budget (p95) | Baseline Reference |
|---|---|---|---|
| `GET /api/health` | Endpoint handler + checks | `< 200ms` (local), `< 600ms` (hosted edge) | `200 OK` |
| CRM Workspace Context (`SXIE`) | PG TCP query + TypeScript assembly | `< 80ms` | `46ms` reported in v3.2 |
| Hybrid Knowledge Retrieval | PG vector/keyword + entity/conflict read | `< 60ms` (9.6k chunks) | `14–18.6ms` reported in v3.2 |
| Deterministic Fact Extraction | TypeScript / Wave-1 Rust native compute | `< 5ms / doc` | Parity target `<= 5ms` |
| Outbox Worker Tick (`100` jobs) | `FOR UPDATE SKIP LOCKED` claim + dispatch | `< 500ms` DB claim | Zero lock contention |
| Sandbox / Chat End-to-End | Context assembly + Live AI (`NVIDIA`/`Gemini`) | Context `< 150ms`; Total `< 5000ms` | `NVIDIA_TIMEOUT_MS = 3500` in `provider.ts` |
| Workflow + Approval Cycle | Outbox enqueue + approval transition | `< 250ms` per state transition | Durable PG commit |

*Note:* Unexplained regression or high cold-start tail on Vercel Node 24 (`8192 MiB`) triggers targeted indexing/query-plan inspection in Phase 11.
