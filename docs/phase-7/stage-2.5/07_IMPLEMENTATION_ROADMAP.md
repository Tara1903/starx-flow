# StarX Flow Phase 7, Stage 2.5 — Implementation Roadmap

| Checkpoint | Scope | Key Deliverables | Verification Gate |
|---|---|---|---|
| **S2.5-00** | Baseline & planning | All 12 `docs/phase-7/stage-2.5/*.md` docs grounded in live repo audit | Files complete |
| **S2.5-01** | Agent runtime & provider hardening | `ModelGateway.stream()` circuit-open pre-check + `recordedAiRequest()`; SSE contract alignment | `tests/test-stage25-agentic-hardening.ts` |
| **S2.5-02** | Tool registry, policy & sync remediation | `/api/autopilot/approvals` `expires_at` (`409`); `POST /api/mobile/v1/sync` real org-scoped task mutations + fail-closed unsupported types; lifecycle comment alignment | TS hardening tests + existing `test-autopilot-v1` / `test-workforce-v1` / `test-phase7-native-routes` |
| **S2.5-03** | RAG & knowledge intelligence | `MultiTenantRAG.deleteDocument()` mandatory `organization_id` guard; KMP `retrieveKnowledge`, `getSxieConflicts`, `resolveSxieConflict` | Isolation test + KMP unit tests |
| **S2.5-04** | AI Workforce & Autopilot native | `StarXAgenticApiClient.kt` + DTOs; real inspector tabs (`Config & Model`, `Permissions`, `Schedule & Versions`, `Memory`, `Runs & Teams`); Autopilot editable policy + `55`-tool registry (`31` customer, `21` command, `3` prohibited) | MockEngine tests + Gradle compile |
| **S2.5-05** | Intelligence Studio & real SXIE traces | 2-pane Studio (history, search, SSE stream + cancel, 4 modes, citations, editable proposal card, copy/export) + `/api/ai/activity` trace timeline | SSE stream/cancel test + visual proof |
| **S2.5-06** | Supported multimodal & memory honesty | Scoped `/api/workforce/memory` UI CRUD; explicit STT/image key-gated contracts; TTS & file-scan fail-closed `Not enabled` | Contract assertions + UI badges |
| **S2.5-07** | Native workflow completion | Inbox `Suggest AI Reply`, Automation create/validate/dry-run, Calendar booking + provider status, Onboarding checklist API | KMP unit tests + compile |
| **S2.5-08** | UI/UX refinement (`M-7` & residuals) | Balanced inspectors in CRM/Calendar/Orders/Tasks/Notifications/Settings; dock `PRISM` sync; short-height Inbox polish; Apple source-ready docs aligned | Fresh Windows CPU + GPU + Android captures |
| **S2.5-09** | Integration & adversarial validation | Scenarios A–L in `StarXAgenticApiAndSecurityTest.kt` + TS suites + Gradle tests/APKs + secret scan | All suites green; honest mock vs live labeling |
| **S2.5-10** | Independent audit, ZIP & owner gate | Independent §18 weighted audit (`15/12/15/15/10/8/10/8/4/3`), targeted fixes, `starx-flow-phase7-stage2.5-agentic-functional-completion.zip` + SHA-256, local commit | STOP at Owner Gate |
