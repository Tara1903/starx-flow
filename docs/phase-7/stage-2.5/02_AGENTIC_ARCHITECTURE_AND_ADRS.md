# StarX Flow Phase 7, Stage 2.5 — Agentic Architecture & ADRs

## Canonical Intelligence Lifecycle (Reused, Not Replaced)
```
User Request (Native KMP / Desktop / Mobile)
  → authenticateStaffRequest (Bearer JWT + X-Organization-ID + X-Device-ID revocation check)
  → Agent Selection & Context Assembly (Workforce V1 + contextAssembler2 XML <untrusted_data>)
  → Knowledge Retrieval & Conflict Check (MultiTenantRAG + HybridRetrievalEngine + ConflictDetector)
  → Policy Evaluation (9-level L1–L5 hierarchy; restrictive parent wins; explicit deny wins; L2 default)
  → Model Routing (ModelGateway: Gemini / NVIDIA + circuit breakers + budget admission + AbortSignal)
  → Structured Execution Plan & Tool Proposal (55 capabilities: 31 customer, 21 command, 3 prohibited + approved MCP/ext tools)
  → Unified Tool Gateway (20-step executeCapability: Zod, RBAC, entitlement, idempotency, Step 14b re-check)
  → Approval Gate (bound SHA-256 input_digest, expiry, single-use human consume, emergency pause)
  → Verified Execution & Readback (verify() or unknown_external_outcome quarantine)
  → Observable Audit Trail (ai_intelligence_traces + command/workforce audit + receptionist_jobs)
  → Streaming SSE Response (deltas + citations + structured action cards + cancelable AbortSignal)
```

## Architecture Decision Records (Stage 2.5)

- **ADR-2501 — Reuse Existing Backend, Zero Competing Framework:** All agentic execution flows through existing `src/lib/{ai,sxie,workforce,autopilot,connect,rag}/` and `src/app/api/**`. Native KMP adds a clean modular client (`StarXAgenticApiClient.kt`) rather than bloating `StarXApiClient.kt` (`1,754` lines).
- **ADR-2502 — Hardening Existing Gaps Additively (Zero Destructive Migrations):**
  1. `ModelGateway.stream()` gains circuit-open pre-check + `recordedAiRequest()` telemetry/budget accounting.
  2. `MultiTenantRAG.deleteDocument()` enforces mandatory `organization_id` filter at the service layer (defense-in-depth).
  3. `/api/autopilot/approvals` POST rejects expired approvals (`expires_at < now()` → HTTP `409`) and binds human-only decisions cleanly.
  4. `POST /api/mobile/v1/sync` replaces the stubbed no-op `customExecutor` with real org-scoped allowlisted mutations (`task` `upsert`/`acknowledge`) and fails closed (`422`) on unimplemented entity mutations instead of silently returning `accepted`.
- **ADR-2503 — Real Observability via `/api/ai/activity`:** Rather than inventing a second tracing DB table or relying on in-memory `tracer.ts`, native `SXIE → Live Execution` consumes existing DB-backed `/api/ai/activity` (`ai_intelligence_traces` + durable `receptionist_jobs`) with explicit mode tags (`live|sandbox|simulated|proposed|failed`). Zero hidden chain-of-thought exposed.
- **ADR-2504 — Flagship Native Streaming via Ktor SSE + `CancellationException`:** `StarXAgenticApiClient.streamAutopilotChat()` parses `event: delta|complete|error` frames from `POST /api/autopilot/chat` (`stream: true`, `Accept: text/event-stream`), forwarding coroutine cancellation immediately to drop the HTTP stream safely.
- **ADR-2505 — Honest Multimodal & External Feature Gating:** Voice STT (`transcribeAudio` via Gemini) and image understanding remain explicitly marked as requiring live provider keys + host permissions; TTS (no backend engine) and virus-scanned native file uploads remain fail-closed `Not enabled` until secure infrastructure exists.
- **ADR-2506 — Visual Preview vs Live Session Separation:** Showcase fixtures stay strictly labeled `Preview fixture` inside non-prod harnesses; authenticated sessions render live backend data, exact API error/gated/offline states, and never fabricate fake citations or fake tool execution logs.
- **ADR-2507 — Apple & Stage 3 Boundaries Preserved:** Apple targets (`#4`, `#5`, `#7`, `#11`, `#13`) stay strictly `Source-ready only — no macOS/Xcode host`. Stage 3 performance engineering (pgvector HNSW migration, frame-time tuning, memory/size profiling) stays deferred.
