# Target Architecture — StarX Intelligence Engine 2.0 (SXIE 2.0)

Logical architecture consolidated inside clean modular TypeScript packages under `src/lib/sxie/` and integrated incrementally with existing `src/lib/{ai,rag,jobs,workflows,crm,usage,entitlements,security}`:

```text
Next.js API Routes (/api/*, /api/sxie/*, /api/mobile/v1/*)
   │  Unified Request Envelope (correlationId, Zod validation, apiErrorResponse)
   ▼
Auth & Authorization Boundary (authenticateStaffRequest + WorkspaceMembership + Entitlements + PQC Service Auth)
   ▼
SXIE 2.0 Core Coordinator (src/lib/sxie/)
   ├── cognitive/      Intent/complexity classifier, deterministic fact router, ambiguity check
   ├── knowledge/      KnowledgeEngine 2.0 (versioning, provenance, conflict & staleness checks)
   ├── graph/          PostgreSQL Knowledge Graph (kg_entities, kg_edges, bounded BFS/SQL traversal)
   ├── retrieval/      Hybrid Retrieval (authoritative SQL + graph + Postgres FTS + vector similarity + budget)
   ├── memory/         Governed Memory 2.0 (working/semantic/episodic/customer/operational + TTL + GDPR purge)
   ├── context/        ContextAssembler 2.0 (relevance scoring, compression, dedup, Layer 1 isolation)
   ├── gateway/        ModelGateway 2.0 (Gemini + NVIDIA health circuit breaker, budget-aware routing)
   ├── runtime/        AgentRuntime, DecisionEngine, PlanningEngine, ActionRegistry (risk & approval gates)
   ├── events/         Transactional Event Outbox (workspace_events) + Dead-Letter & Replay
   ├── intelligence/   LearningEngine, ProactiveInsightsEngine, PredictiveEngine, SmartOnboarding 2.0
   ├── observability/  Correlation-scoped structured execution spans & privacy-safe diagnostics
   └── sync/           Incremental cursor/tombstone & idempotent mutation contract for KMP clients
   ▼
Supabase PostgreSQL + RLS + pg_cron / GitHub Actions Hybrid Cron
```

## Module Dependency Rules
- **No React / UI coupling:** `src/lib/sxie/**` imports zero React components or browser APIs.
- **No Edge-runtime breakage:** Shared deterministic validators/types remain pure TS; Node/server-only modules (`crypto`, `dns`, `supabaseAdmin`) sit strictly in server layers.
- **Single Source of Truth:** CRM entities (`leads`, `crm_deals`), `appointments`, `orders`, `tasks`, and `subscriptions` remain authoritative in existing tables; `kg_entities` references their canonical UUIDs rather than duplicating transactional state.
