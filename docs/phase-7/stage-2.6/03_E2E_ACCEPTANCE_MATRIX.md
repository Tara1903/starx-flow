# StarX Flow Phase 7, Stage 2.6 — End-to-End Acceptance Matrix (A–L)

| Scenario | Description | Required Evidence Level | Target Verification Mechanism |
|---|---|---|---|
| **A** | Grounded customer inquiry + authorized citations + trace | `isolated_pg_integration` + `live_provider_synthetic` | Real PG 17.12 `knowledge_documents`/`chunks` + FTS/RAG retrieval + bounded live NVIDIA/Gemini response + `ai_intelligence_traces` row |
| **B** | Appointment availability & rescheduling | `isolated_pg_integration` | Real PG 17.12 `appointments` query + proposed reschedule + bound approval + `executeCapability` + DB mutation + rollback guard |
| **C** | Exactly-once CRM & task mutations | `isolated_pg_integration` | Real PG 17.12 concurrent duplicate `idempotencyKey` -> exactly 1 `leads`/`tasks` row + audit record |
| **D** | Unauthorized refund / bulk CRM export denied server-side | `isolated_pg_integration` + `adversarial` | `executeCapability` rejects `platform.prohibited.*` / unauthorized export + zero DB mutation |
| **E** | Knowledge conflict detection & abstention | `isolated_pg_integration` + `deterministic_test_provider` | Two contradicting docs (€350 vs €250) in PG 17.12 -> conflict row detected -> abstain/escalate -> owner resolution persists |
| **F** | Multi-agent parent/child DAG execution | `isolated_pg_integration` | Real PG 17.12 `workforce_task_graphs` + `workforce_task_nodes` parent/child execution with non-escalated permission intersection |
| **G** | Server-side emergency pause & stream cancel | `isolated_pg_integration` + `kmp_mock_engine` | `isWorkforceScopePaused` / `emergency_paused=true` blocks writes server-side; KMP cancels SSE stream cleanly |
| **H** | Workspace & role isolation (Org A ↔ Org B) | `isolated_pg_integration` + `http_route_test` | Cross-tenant IDs, `deleteDocument`, memory reads, traces, agent configs, and `member` vs `admin` vs `owner` denied server-side |
| **I** | Offline reconnection & duplicate prevention | `isolated_pg_integration` + `kmp_test` | `POST /api/mobile/v1/sync` replay with same `clientMutationId` produces 1 task; non-task fails `422` |
| **J** | Persistent cross-client conversations | `isolated_pg_integration` | Save `/api/autopilot/conversations` turn in PG 17.12 -> read back via second client session (`X-Organization-ID`) |
| **K** | Provider failure recovery & approval 409 | `isolated_pg_integration` + `live_provider_synthetic` | Circuit-open + upstream 429 fallback preserves first error; expired/replayed/tampered approval rejected (`409` / `403` / `428`) |
| **L** | Signed-in Windows & Android native user journeys | `signed_in_loopback_native` + `emulator` | Local loopback synthetic API backed by PG 17.12 / isolated state -> Windows Desktop & Android AVD sign-in / real responses / traces / persistence / logout |
