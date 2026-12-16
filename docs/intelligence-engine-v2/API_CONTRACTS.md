# Unified API & Multiplatform Synchronization Contracts

## 1. Request, Response & Error Envelope Standard (`src/lib/sxie/http/apiContract.ts`)
- **Success Envelope:** Preserves backward-compatible top-level keys (`success: true`, domain payload) alongside `meta: { correlationId, apiVersion: '2.0', timestamp }`.
- **Error Envelope:** Standardized `sxieError` response body, `X-Correlation-ID` response header, and `Cache-Control: private, no-store`.
- **Pagination & Filtering Standard:** `limit` (`1..100`), `cursor` (ISO timestamp or sequential integer), `sort`, `status`, returning `pageInfo: { hasMore, nextCursor, limit }`.

## 2. Implemented SXIE 2.0 & Mobile Endpoints
- **Preserved Core Endpoints:** `/api/ai/sandbox`, `/api/knowledge/*`, `/api/conversations/*`, `/api/workflows/*`, `/api/analytics/summary` (fixed `workflows` & `tasks` org-scoping), `/api/crm/*`, `/api/agents/*`, `/api/cron/process-jobs`, `/api/gdpr/export` (exports `sxie_memories`), `/api/gdpr/delete` (cascades erasure into `sxie_memories` and `kg_entities` customer records).
- **`POST /api/intelligence/knowledge/retrieve`:** Authenticated staff workspace lexical search (`2..500` chars) with optional graph `supportingFacts`.
- **`POST /api/intelligence/knowledge/publication`:** Admin-gated transactional draft publication, predecessor archival, and dead-letter knowledge event replay.
- **`GET /api/sxie/overview`:** Authenticated workspace snapshot returning open conflicts, proactive insights, pending learning proposals, pending action approvals, active execution plans, Gemini/NVIDIA gateway circuit health, and telemetry traces.
- **`GET /api/sxie/conflicts` & `POST /api/sxie/conflicts/[id]`:** Lists open/all knowledge conflicts (`KnowledgeConflictDetector`) and executes admin-authorized `under_review`, `resolved` (with `authoritativeDocId` / `authoritativeValue`), `dismissed`, and `rollback` transitions backed by `sxie_resolve_knowledge_conflict` RPC + graph invalidation.
- **`POST /api/sxie/insights/[id]`:** Admin-gated `dismissed` or `resolved` status updates on deduplicated `workspace_insights`.
- **`GET /api/sxie/learning` & `POST /api/sxie/learning/[id]/decision`:** Lists owner-reviewable `learning_proposals` and executes audited `approved`, `rejected`, or `rolled_back` transitions with versioned KB lifecycle hooks.
- **`GET /api/sxie/plans` & `POST /api/sxie/plans/[id]`:** Lists bounded `sxie_execution_plans` & `sxie_action_executions` and supports admin `cancel`, `approve_action`, and `reject_action` controls.
- **`POST /api/sxie/events/replay`:** Admin-gated `replay` and `cancel` (`sxie_cancel_outbox_event` / `sxie_replay_knowledge_publication`) across `workspace_event_outbox`.
- **`GET /api/mobile/v1/sync` & `POST /api/mobile/v1/sync`:** Cursor-based (`sync_change_log.seq`) incremental delta sync feed and idempotent (`clientMutationId`) batched mutation gateway (`task`, `lead`, `insight`, `conflict`) with 401/403 workspace membership gates for Android/KMP clients.

## 3. Kotlin Multiplatform Compatibility
- Existing mobile endpoints (`/api/mobile/v1/dashboard/summary`, notifications, releases) remain unchanged.
- Android/KMP unit test suite (`mobile/gradlew.bat :shared:testDebugUnitTest :composeApp:testDebugUnitTest`) verifies preserved client serialization and contract behavior; new delta-sync endpoint `/api/mobile/v1/sync` uses the same `authenticateStaffRequest` session & workspace headers.
