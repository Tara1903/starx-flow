# Current architecture and execution paths

## Request and state map

```mermaid
flowchart LR
    Client[Web, mobile and inbound channels] --> Gate[Session, workspace, consent and entitlement boundary]
    Gate --> Inbound[Inbound orchestration and fleet]
    Gate --> Staff[Staff knowledge, approvals and overview]
    Inbound --> Context[Existing context assembler and prompt composer]
    Context --> Search[Scoped FTS, lexical and hybrid retrieval]
    Context --> Memory[Governed memory, graph, CRM and workflow context]
    Inbound --> Pure[TypeScript reference and optional Rust N-API]
    Context --> Pure
    Staff --> Pure
    Staff --> Search
    Context --> Model[Gemini and NVIDIA adapters]
    Model --> Actions[Governed action registry]
    Staff --> Actions
    Worker[Local job and scheduled worker paths] --> Actions
    Search --> DB[(PostgreSQL stored vectors, authorization and durable state)]
    Memory --> DB
    Actions --> DB
    Actions --> Dispatch[Inbox, calendar and atomic task dispatch]
    Dispatch --> Receipt[Scoped receipts, reconciliation and manual resolution]
    Receipt --> DB
```

| Path | Active source and dependencies | Planning boundary |
|---|---|---|
| Inbound, agent, conversation suggestion, voice and scheduled jobs | `ingestion/gateway.ts`, `ai/orchestrator.ts`, `ai/provider.ts`, fleet service and receptionist job scheduler under `src/lib` | Cognitive and decision wrappers are used on the inbound safety path. Gemini and NVIDIA have separate provider contracts. Durable fleet jobs have their own budget, timeout, retry and persistence |
| Context and grounding | `ai/contextAssembler.ts`, `ai/promptComposer.ts`, `ai/knowledgeEngine.ts`, `rag/multiTenantRAG.ts`, `sxie/retrieval/hybridRetrievalEngine.ts` | Verified context assembles scoped data in parallel. The budgeted context engine compares on the enabled path, and the seven-layer prompt is authoritative. Staff search, legacy FTS, customer-grounded RPC and JS merge/rerank are separate measured boundaries |
| Knowledge ingestion, publication and graph | Knowledge API routes, `sxie/knowledge/publication.ts`, `publicationWorker.ts`, `sxie/graph`, `sxie/memory` | Customer publication projects a bounded fact set. Source audience, version and sensitivity govern eligibility. Publication and outbox transitions persist in PostgreSQL |
| Forecast, insights and learning | `sxie/intelligence`, overview, existing booking demand RPC and worker | Forecast wrapper serves scoped appointment series. Proactive insights, learning and governed memory remain application code |
| Native and reference runtimes | `crates/sxie-wave1` and `src/lib/sxie/native/wave1.ts`; mirrored TS engines for knowledge, context, cognitive, decision and predictive | Synchronous JSON over N-API 4. Opt-in pure comparison and fallback. Native context, cognition and decisions compare with TypeScript on use. Native payload limit is 4 MiB after conversion. Facts and utilization are distinct benchmark cases |
| SQL and retrieval indexes | `20261217020000` and `20261217030000` migrations define stored `tsv`, GIN, workspace/document index and corrected full-corpus order | Membership and audience checks, strict-first fallback, conflict filtering and stable rank are baseline contracts. Existing embeddings use the current provider path. Local TCP fixture is lexical and uses managed-extension shims |
| Actions and workflows | `runtime/actionRegistry.ts`, `approvalSnapshot.ts`, `planningEngine.ts`, `events/eventOutbox.ts`, `sxieWorker.ts`, `workflows/workflowExecutionEngine.ts` and the 3.1 approval/receipt migrations | Encrypted proposals, reviewer and requester checks, atomic reservations, lease tokens and receipt reconciliation. Inbox messages and local bookings can be reconciled. External calendar reschedule remains a separate provider contract and verification gap |
| Platform and delivery | `scripts/sxie-native-artifact.mjs`, `next.config.js`, `vercel.json`, `.github/workflows`, `mobile/shared` and `mobile/iosApp` | Seven retained trace checks. Linux Node 24 local replay and missing-addon fallback exist. Existing GitHub CI includes npm, SQL replay, booking, jobs, billing and web build. Native, sustained stress and iOS are separate acceptance evidence. KMP uses common DTOs and SQLDelight plus Android/OkHttp and iOS/Darwin adapters |

## Development environment

| Surface | Observed |
|---|---|
| Windows host | Windows 11 Pro Insider Preview build 26340, x64, Balanced power scheme |
| CPU | Intel i7-1355U, 10 physical cores and 12 logical processors. Vendor topology is two performance and eight efficiency cores. SSE4.2 and AVX2 were visible in Windows and WSL. [Intel processor specifications](https://www.intel.com/content/www/us/en/products/sku/232160/intel-core-i71355u-processor-12m-cache-up-to-5-00-ghz/specifications.html) |
| Host capacity | 15.69 GiB visible RAM, 4.92 GiB free and 70.31 GiB free on C: in the discovery snapshot |
| Linux fixture | Ubuntu 24.04.5 under WSL2, kernel 6.18.33.2, 12 virtual CPUs, roughly 7.60 GiB guest RAM. Guest topology differs from the physical CPU. Use Linux-local ext4 for file-intensive measurements |
| Runtime and compiler | Windows Node 26.4.0/npm 12.0.2 and Rust/Cargo 1.100.1 on MSVC ABI with LLVM 23.1.5. Linux Node 24.14.0, GNU x86-64 addon, GCC 13.3. Current Linux ELF maximum observed symbol is GLIBC 2.34 |
| Database | Isolated PostgreSQL 17.12, authenticated loopback on port 55437. Test suites create and drop synthetic databases |
| Available profiling | Current Rust stage timers, Node CPU/heap profiles, Node event-loop hooks, Windows WPR and logman executables, PostgreSQL execution plans and Linux readelf. WPR unrestricted capture was not verified. Linux `perf` and Valgrind were not found in the existing WSL image. No installs were needed for Phase 0 |

The Windows and WSL figures represent separate environments. Neither the local hybrid topology nor its instruction set is assumed for hosted runtime selection. Local current build and platform evidence are inventoried in the [baseline](BASELINE_BENCHMARKS.md).

## Reliability fault paths to verify after approval

`EventOutboxService.enqueue` can continue to the process-local map and return an event ID when an otherwise configured PostgreSQL RPC does not succeed. `PlanningEngine` also lists from process memory and persists plan checkpoints on a best-effort basis. These source paths warrant an outage and fresh-process acceptance case. The healthy TCP replay proves durable database behavior in the exercised cases. It does not establish what callers see during a configured database interruption. [Outbox source](../../src/lib/sxie/events/eventOutbox.ts) · [Planner source](../../src/lib/sxie/runtime/planningEngine.ts)

## Post-approval changes

The outbox now treats PostgreSQL and its acknowledgement as authoritative for operational enqueue and settlement. The manual worker is confined to the selected workspace. CRM context scheduling separates independent workflow and workspace reads from customer-record reads, with a scoped lead lookup gating the latter. No new persistent cache, native process, external dependency or service is on the execution path.
