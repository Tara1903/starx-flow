# Unified API & Multiplatform Synchronization Contracts

## 1. Request, Response & Error Envelope Standard (`src/lib/sxie/http/apiContract.ts`)
- **Success Envelope:** Maintains backward compatibility with existing top-level keys (`success: true`, domain payload) while attaching `meta: { correlationId, apiVersion: '2.0', timestamp }` on modernized endpoints.
- **Error Envelope:** Uses the existing apiError response body and X-Correlation-ID header. The new staff search route sends private, no-store responses.
- **Pagination & Filtering Standard:** `limit` (clamped `1..100`, default `25`), `cursor` (ISO timestamp or sequential integer), `sort`, `status`, returning `{ items, pageInfo: { hasMore, nextCursor, limit } }`.

## 2. Authoritative Endpoints Updated / Added
- Existing preserved endpoints (`/api/ai/sandbox`, `/api/knowledge/*`, `/api/conversations/*`, `/api/workflows/*`, `/api/analytics/summary`, `/api/crm/*`, `/api/agents/*`, `/api/cron/process-jobs`, `/api/mobile/v1/*`, `/api/gdpr/*`).
- Fix `GET /api/analytics/summary`: properly scope `workflows` & `tasks` by `organization_id` instead of returning empty `personalOnly` when workspace is selected.
- Implemented locally — POST /api/intelligence/knowledge/retrieve. Accepts a trimmed query of 2–500 characters and an optional integer limit of 1–15. Authenticated staff select a workspace through the existing header or session selection. The server resolves both actor and workspace and forwards them to the service-only database search. Body-supplied workspace IDs fail validation.
- Successful search returns success, matches, shouldAbstain, retrievalMode (workspace_lexical), and correlation metadata. Each match includes chunk and document IDs, title, source URL, source version, verification timestamp, content and lexical rank. Verification timestamps may be null for legacy sources. No-result requests return an empty list and shouldAbstain true. Database failures return 503. Missing authentication returns 401. Workspace access denial returns 403.
- Optional includeEvidence returns supportingFacts with documentId, version, factKey, evidence, normalizedValue and hasConflict. These are derived only from current versions of selected results. An empty array can also mean projection is pending.
- POST /api/knowledge/ingest accepts publication draft or publish, audience customer or staff, and an optional UUID requestId. Current callers default to immediate publication. Keep the same UUID and fields when retrying a workspace upload. A repeated URL import can conflict if the external page has changed before the retry. Workspace responses include documentId, chunkCount, version, sourceStatus and eventId. Drafts have a null eventId.
- POST /api/intelligence/knowledge/publication accepts documentId and optional previousDocumentId. Role, workspace, and write entitlement are checked before publishing. A missing source is 404, a different replay payload or stale predecessor is 409, and database failure is 503.
- The same POST route accepts action replay, eventId and requestId for an administrator reopening a dead-lettered knowledge event. The operation preserves the event identifier and creates one action receipt. Repeating a recorded request returns the same event's current status.
- Planned endpoints below remain unimplemented in this increment.
  - `GET /api/sxie/overview` — Workspace intelligence health (KB freshness, open conflicts, active insights, plan approvals pending, model gateway circuit state, usage/eval snapshot).
  - `POST /api/sxie/plans` & `PATCH /api/sxie/plans/[id]` — Inspect/approve/reject/cancel durable plans & pending action approvals.
  - `GET /api/sxie/insights` & `PATCH /api/sxie/insights/[id]` — List, dismiss, or resolve deduplicated proactive insights + statistical forecasts.
  - `GET /api/sxie/learning` & `POST /api/sxie/learning/[id]/decision` — Review/approve/reject/rollback learning proposals & knowledge conflicts.
  - `POST /api/sxie/events/replay` — Replay dead-lettered events for authorized owner/admin.
  - `GET /api/mobile/v1/sync` & `POST /api/mobile/v1/sync/mutations` — Incremental cursor-based delta feed (`sync_change_log` + tombstones) & idempotent client mutation batching for Android & KMP clients.

## 3. Kotlin client integration

The existing Android dashboard uses /api/mobile/v1/dashboard/summary. Existing shared-client contract and offline-sync tests pass. The new search contract is server-authenticated staff access and has no Kotlin client integration in this increment. A future client should preserve existing session and workspace selection headers, treat 401 as session expiry, 403 as workspace access denial, and 503 as a retryable availability error. Capture the response correlation header for support. A successful empty response expresses abstention. The incremental server sync endpoints above remain planned.
