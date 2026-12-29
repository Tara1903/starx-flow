# StarX Flow Phase 7, Stage 2.5 — Test & Acceptance Plan

## Mandatory End-to-End Acceptance Scenarios (A–L)
Every scenario is tested deterministically using isolated synthetic organizations (zero prod data, zero real customer messages) and labeled honestly (`mock provider` vs `isolated backend` vs `visual preview` vs `emulator` vs `physical pending` vs `source-only`):
- **A — Grounded customer inquiry:** Knowledge retrieval returns authorized chunk citation + recorded execution trace.
- **B — Appointment rescheduling:** Fetches booking/availability, proposes change, obtains approval, executes via authorized tool.
- **C — CRM workflow:** Validates org membership + permissions, executes mutation once (idempotent), records audit event.
- **D — Unauthorized action:** Untrusted customer asks for refund/CRM export -> gateway denies/escalates; zero unauthorized mutation.
- **E — Knowledge conflict:** Two contradicting sources flagged -> conflict presented & escalated per policy.
- **F — Multi-agent execution:** Parent delegates bounded task to child -> DAG run records parent/child IDs, non-escalated permissions, status.
- **G — Emergency stop:** Agent/run paused mid-flight -> restricted actions stop & active stream cancels cleanly.
- **H — Workspace isolation:** Switch org A ↔ org B -> zero leak across conversations, Room cache, knowledge, agents, traces, memory, permissions.
- **I — Offline & reconnection:** Disconnect -> safe drafts & allowlisted task sync queue; high-risk ops blocked; duplicate-free replay.
- **J — Cross-device continuity:** Load persistent `/api/autopilot/conversations` history & scoped thread across clients.
- **K — Tool & provider failure:** Circuit-open, timeout, malformed JSON, expired approval (`409`), retryable error handled safely.
- **L — Native user journeys:** Sign-in, workspace switch, agent config/versions, knowledge search/conflict, streaming Studio, approval review, workflows, sign-out.

## Automated Suites to Run
- **TypeScript (`npx tsx`):** New `tests/test-stage25-agentic-hardening.ts` + existing `tests/test-meta-activation.ts`, `tests/test-workforce-v1.ts`, `tests/test-autopilot-v1.ts`, `tests/test-connect-v1.ts`, `tests/test-sxie-api-contracts.ts`, `tests/test-knowledge-conflict-abstention.ts`, `tests/test-phase7-native-routes.ts` (+ `tsc --noEmit` check on edited TS files).
- **KMP / Gradle (one heavy workload at a time):** `:shared:desktopTest` (incl. new `StarXAgenticApiAndSecurityTest.kt`), `:design-system:desktopTest`, `:design-system:testDebugUnitTest`, `:desktopApp:compileKotlinDesktop`, `:composeApp:assembleDebug`, `:wearApp:assembleDebug`, `:tvApp:assembleDebug`.
- **Visual & Motion Proof:** Representative fresh Windows CPU + live `DIRECT3D` GPU + Android `Pixel_10_Pro_XL` AVD PNGs + short interaction recordings covering Agent config, Knowledge retrieval/conflict, Streaming Studio, Tool Registry/Policy, Real SXIE traces, Multi-agent run/emergency stop, CRM/Orders inspectors, Light & Dark.
- **Security Hygiene:** Secret regex scan across all modified files and final ZIP entries.

## §18 Weighted Independent Acceptance Rubric (Target `9.7 / 10`)
Real agent execution & orchestration `15%` · Grounding, retrieval & citations `12%` · Tool reliability & authorization `15%` · Security & tenant isolation `15%` · Autopilot & human governance `10%` · AI observability & explainability `8%` · Native functional completeness `10%` · UI/UX & interaction quality `8%` · Device adaptability & accessibility `4%` · Verification & documentation integrity `3%`. Security-critical failures = automatic blocker. Zero score inflation; never `10/10`.
