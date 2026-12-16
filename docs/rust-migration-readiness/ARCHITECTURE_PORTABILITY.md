# Rust Migration Readiness — Portability & Adapter Boundaries

**Target Future Ecosystem:** `https://github.com/erkamyaman/rust-anything` (No Rust code authored yet)

## 1. Authoritative Pure-Domain Modules vs Framework Adapters
All SXIE 2.0 domain logic under `src/lib/sxie/` is intentionally isolated from Next.js `NextRequest`/`NextResponse`, React UI components, Vercel runtime assumptions, and provider HTTP SDK specifics:

| Layer | TypeScript Implementation | Coupling Level | Future Rust Port Strategy |
|---|---|---|---|
| Pure Computation & Classifiers | `cognitiveEngine.ts`, `decisionEngine.ts`, `factExtractor.ts`, `contextAssembler2.ts`, `predictiveEngine.ts` | Zero I/O, zero Next.js, zero SDK | Direct 1:1 translation to Rust pure functions & exhaustive `enum`/`match` state machines |
| Domain State & Graph/Memory Rules | `conflictDetector.ts`, `versioningService.ts`, `knowledgeGraphService.ts`, `memoryEngine.ts`, `learningEngine.ts`, `proactiveInsightsEngine.ts`, `intelligentOnboarding.ts` | Repository interfaces backed by PostgreSQL / Supabase | Rust `sqlx` repository traits executing identically against the shared Postgres 17.6 schema & RPCs |
| Atomic Database Engine | `supabase/migrations/20261211010000`–`20261217010000` | PostgreSQL PL/pgSQL & RLS | **Kept intact in PostgreSQL** — Rust services invoke the exact same atomic RPCs (`sxie_claim_events`, `sxie_settle_event`, `sxie_publish_workspace_knowledge`, `sxie_resolve_knowledge_conflict`) |
| Isolated Provider Adapters | `modelGateway.ts`, `provider.ts` | HTTP JSON calls + circuit state | Swap HTTP fetch adapters to `reqwest` + native async streams behind identical `ModelGatewayRequest`/`Response` DTOs |
| HTTP Transport Boundaries | `src/lib/sxie/http/apiContract.ts`, `src/app/api/sxie/*`, `src/app/api/mobile/v1/sync` | Next.js App Router transport | Port routes 1:1 to `axum` handlers emitting identical JSON schemas, error codes, `X-Correlation-ID`, and HTTP status codes |
