# Rust Migration Readiness Assessment (SXIE 2.0)

**Target Future Crate Ecosystem:** `rust-anything` + native Tokio / Axum / SQLx PostgreSQL runtime  
**Current Phase:** Completed TypeScript Reference Architecture (Zero Rust deployed yet, per directive)

## 1. Framework-Independent Domain Separation
Pure deterministic domain rules and business invariants are isolated under `src/lib/sxie/` with zero dependency on React or Next.js HTTP primitives:
- `src/lib/sxie/types.ts`: Strongly typed DTOs (`KnowledgeEntity`, `KnowledgeEdge`, `ExtendedConflictRecord`, `GovernedMemoryRecord`, `ExecutionPlanRecord`, `WorkspaceEventRecord`, `WorkspaceInsightRecord`, `LearningProposalRecord`, `PredictiveForecast`) map 1:1 to Rust `serde` structs and `sqlx::FromRow` models.
- `src/lib/sxie/cognitive/cognitiveEngine.ts`: Pure deterministic intent, security, conflict, and complexity classification (`assessRequest`).
- `src/lib/sxie/runtime/decisionEngine.ts`: Pure policy transition function (`ACTION_RISK_TIERS`, `DecisionEngine.decide`) easily compiled as a zero-allocation Rust `enum` + `match` state machine.
- `src/lib/sxie/knowledge/factExtractor.ts`: Isomorphic pure SHA-256 hashing + regex fact extraction + sensitive-content detection.
- `src/lib/sxie/context/contextAssembler2.ts`: Deterministic priority token budgeting + trust-boundary tagger.
- `src/lib/sxie/intelligence/predictiveEngine.ts`: Deterministic statistical estimators with sample-count guards.

## 2. Database-Owned Atomic Guarantees (Direct Reuse by Rust)
PostgreSQL owns atomicity, locking, tenant RLS, leases, idempotency, and audit trails via RPCs that a future Rust `sqlx` service calls without rewriting business invariants:
- `sxie_enqueue_event`, `sxie_claim_events` (`FOR UPDATE SKIP LOCKED` + lease tokens), `sxie_settle_event`, `sxie_cancel_outbox_event`
- `sxie_store_workspace_knowledge`, `sxie_publish_workspace_knowledge`, `sxie_replay_knowledge_publication`, `sxie_drain_knowledge_publications`
- `sxie_search_workspace_knowledge`, `sxie_customer_grounded_knowledge`, `sxie_workspace_knowledge_evidence`
- `sxie_resolve_knowledge_conflict`

## 3. Isolated External Side-Effect & Provider Adapters
- **AI Providers:** Consolidated behind `src/lib/sxie/gateway/modelGateway.ts` (`gemini-3.8-flash` & `nvidia/nemotron-3.5-bolt-e4b`) with explicit `fixtureResponder` dependency injection for offline record/replay parity tests.
- **External Side Effects:** `src/lib/sxie/runtime/actionRegistry.ts` enforces input Zod schemas, risk tiers, human takeover suppression, `input_digest` idempotency, approval pausing, and explicit `uncertain` status propagation for non-idempotent external timeouts.

## 4. Contract & Parity Readiness Checklist
| Readiness Dimension | Status | Notes |
|---|---|---|
| Schema & Migrations | **READY** | 80 SQL migrations including `20261217010000_sxie_v2_complete_intelligence.sql` replayed cleanly on PGlite. |
| API Envelopes & Versioning | **READY** | Canonical `sxieJson` / `sxieError` (`apiVersion: '2.0'`, `X-Correlation-ID`, keyset cursors). |
| Deterministic & Adversarial Fixtures | **READY** | `tests/test-sxie-concurrency.ts`, `tests/test-sxie-v2-e2e.ts`, `tests/test-sxie-api-contracts.ts`, `tests/evals/sxie-eval-suite.ts`. |
| Production Dependency Parity | **NOTES** | Client Next.js UI + Supabase Auth + Creem billing + Resend webhooks remain Next.js edge/server routes until incremental Rust worker/intelligence extraction begins. |
