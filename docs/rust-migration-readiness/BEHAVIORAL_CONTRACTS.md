# Behavioral Contracts & Parity Replay Specification

Every backend endpoint and domain operation enforces explicit, testable observable behaviors that the future Rust Anything port must match 1:1 across returned JSON, PostgreSQL mutations, outbox events, usage accounting, and error codes:

## 1. HTTP & Auth Error Invariants
- Unauthenticated caller -> `401` (`UNAUTHORIZED`) + `X-Correlation-ID` + `Cache-Control: private, no-store`
- Cross-workspace or non-member caller -> `403` (`WORKSPACE_FORBIDDEN`)
- Agent-role caller hitting admin-only mutation (conflict resolution, learning approval, dead-letter replay, action approval, knowledge publication) -> `403` (`WORKSPACE_FORBIDDEN`)
- Invalid UUID or Zod schema violation -> `400` / `422` without internal stack or SQL schema exposure (`sanitizeClientError`)
- Idempotency key reused with mutated payload -> `409` (`IDEMPOTENCY_MISMATCH` / `PUBLICATION_CONFLICT`)
- Missing resource within workspace -> `404` (`CONFLICT_NOT_FOUND`, `PROPOSAL_NOT_FOUND`, `KNOWLEDGE_NOT_FOUND`, `PLAN_NOT_FOUND`)
- Database / Supabase outage -> `503` (never silently falls back to empty success for durable `persistedLexicalOnly` or write operations)

## 2. Concurrency, Crash & Side-Effect Parity Rules
- Concurrent `sxie_claim_events` calls across workers never claim the same event row (`FOR UPDATE SKIP LOCKED`) and reject out-of-workspace rows.
- Expired leases cannot be settled by the crashed original worker (`sxie_settle_event` returns `NULL`); recovery worker increments `attempts` and generates a new `lease_token`.
- Exhausted `attempts >= max_attempts` transitions row to `dead_letter` with `dead_letter_reason` and exposes admin replay (`sxie_replay_knowledge_publication` / `POST /api/sxie/events/replay`).
- External non-idempotent timeouts (e.g. third-party webhook/channel failure after dispatch) record `status: 'uncertain'` in `sxie_action_executions` rather than fabricating `succeeded` or claiming universal exactly-once delivery.

## 3. Knowledge, Memory & AI Security Invariants
- Unresolved `high` severity `workspace_knowledge_conflicts` cause `HybridRetrievalEngine` (`shouldAbstain: true`) and `DecisionEngine` (`request_clarification`) to refuse guessing values until admin resolution.
- `draft`, `archived`, and `sxieAudience: 'staff'` sources are strictly excluded from customer retrieval & customer graph traversals.
- `model_proposed` permanent memory writes (`semantic`, `customer`, `operational`) are rejected unless explicitly verified; prompt-injection patterns are blocked prior to model inference or storage.
- `POST /api/gdpr/delete` (`scope: 'customer'`) erases CRM lead records, conversations, `sxie_memories`, and `kg_entities` canonical customer nodes while preserving anonymized statutory financial order sums.
