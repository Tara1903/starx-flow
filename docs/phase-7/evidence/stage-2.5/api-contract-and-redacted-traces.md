# Stage 2.5 — API Contract Evidence & Redacted Execution Traces

> **Evidence Honesty Classification:** Every sample below originates from **isolated TypeScript unit/contract tests** or **deterministic Ktor `MockEngine` tests** (`StarXAgenticApiAndSecurityTest`). Zero production database records, customer PII, or live LLM credentials were used. Live provider calls (`NVIDIA`, `Gemini`, hosted `Supabase`) are **pending owner test-workspace credentials**.

## 1. Backend Hardening Fixes Verified (`tests/test-stage25-agentic-hardening.ts`)

| Fix | File | Contract Enforced | Proof Type |
|---|---|---|---|
| Stream circuit-open & metering | `src/lib/sxie/gateway/modelGateway.ts` | Checks circuit-open before streaming, wraps attempts in `recordedAiRequest()`, preserves first upstream error (`nvidia HTTP 429`) when fallback key is absent | Isolated TS unit test |
| Tenant-isolated RAG deletion | `src/lib/rag/multiTenantRAG.ts`, `src/lib/ai/knowledgeEngine.ts` | `deleteDocument(..., organizationId)` strictly filters `organization_id` in both in-memory store and DB query | Isolated TS unit test |
| Approval expiry & state gate | `src/app/api/autopilot/approvals/route.ts` | `POST` rejects `expires_at <= now` (`409`) and `rejected \| revoked \| expired` (`409`) | Isolated TS unit test |
| Real mobile sync executor | `src/app/api/mobile/v1/sync/route.ts` | Org-scoped allowlisted `tasks` mutations (`upsert`/`acknowledge`); fails closed `422 UNSUPPORTED_SYNC_ENTITY` for non-`task` types and `503 SYNC_STORE_UNAVAILABLE` when admin DB unset | Isolated TS unit test |
| Connect V1 Meta alignment | `tests/test-connect-v1.ts` | Aligned stale `['web_chat']` assertion to Meta-approved `src/lib/connect/onboarding.ts` (`['web_chat', 'whatsapp']`, `blockedChannels: []`) | `16/16` TS PASS |

## 2. Native KMP Contract & Security Suite (`StarXAgenticApiAndSecurityTest`)

All 8 tests run inside `:shared:desktopTest` (`38/38` total passing, `0` failed, `0` skipped):

1. **Scenario A — Grounded Retrieval & Citations** (`POST /api/knowledge/retrieve`): verifies `X-Organization-ID: org-a`, `hasSufficientContext == true`, `sourcesCited[0].title`, and chunk similarity score `0.89`.
2. **Scenario D — Explicit L3–L5 Opt-In Gate** (`saveAutopilotPolicy`): rejects `maxAutonomyLevel = 4, explicitOptInConfirmed = false` with `400` client-side **before any network request**.
3. **Scenario E — Conflict Resolution** (`POST /api/sxie/conflicts/c-99`): posts org-scoped authoritative resolution decision.
4. **Scenario F & G — Workforce Config, Versions, Run Controls & Emergency Pause** (`GET /api/workforce/agents/ag1`, `PATCH`, `POST /runs/g1`, `POST /lifecycle`): verifies version history parsing, config update payload, run pause, and emergency agent pause.
5. **Scenario H — Mid-Flight Workspace Switch Isolation** (`GET /api/ai/activity`): switches `MobileSessionStore` from `org-a` to `org-b` mid-request; verifies `SECRET_ORG_A` response is **dropped with `401`**.
6. **Scenario J — SSE Streaming Chat Parser** (`POST /api/autopilot/chat` `Accept: text/event-stream`): parses incremental `delta` chunks (`"Hello "` + `"Elena."`) and terminal `complete` event.
7. **Scenario K — Real `/api/ai/activity`, 409 Conflict, Memory & Workflow**: validates redacted trace fields (`provider: "nvidia"`, `ragChunksCount: 3`, `toolNamesUsed`), HTTP `409` handling, scoped memory write, and workflow draft creation.
8. **Scenario G (Cancel) — Coroutine Stream Abort**: verifies `CancellationException` propagates cleanly out of `streamAutopilotChat`.

## 3. Sample Redacted Execution Trace Shape (Synthetic Fixture)

```json
{
  "id": "tr-9041",
  "executionMode": "live",
  "agentName": "Clara",
  "provider": "nvidia",
  "model": "nvidia/nemotron-3.5-lightning-30b-a3b",
  "latencyMs": 412,
  "estimatedCostUsd": 0.0004,
  "ragChunksCount": 3,
  "toolNamesUsed": ["checkCalendarAvailability"],
  "requiresHandoff": false,
  "summary": "Verified Thu 16:00 slot (synthetic redacted fixture — no hidden CoT)",
  "createdAt": "2026-12-24T10:14:00Z"
}
```

## 4. Known Deferred / Disabled Capabilities (Honest Matrix)

- **Voice input / TTS:** Not enabled (no TTS provider configured).
- **File / image attachments in chat:** Not enabled (AV-scanned upload pipeline absent).
- **Native Rust `crates/sxie-wave1/` N-API binary:** Unbuilt in this worktree (uses verified TypeScript fallback).
- **App Check coverage on mobile API:** Present on 3/11 `/api/mobile/v1/**` routes (remaining 8 deferred as tracked security item).
- **Meta `Embedded Signup` & 7-day `HUMAN_AGENT`:** Disabled pending Config ID / Meta approval.
- **pgvector HNSW indexing (`knowledge_chunks.embedding` is `jsonb`):** Deferred to Stage 3 performance engineering.
- **Apple targets (`#4, #5, #7, #11, #13`):** `Source-ready only — no macOS/Xcode host`.
