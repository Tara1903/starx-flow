# SXIE 2.0 Complete Intelligence Capability Matrix

| # | Capability | Implementation | Integration Entry Point | Local Verification | Hosted Verification |
|---|---|---|---|---|---|
| 1 | Business Knowledge Engine | `factExtractor.ts`, `versioningService.ts`, `conflictDetector.ts`, `publication.ts` | `/api/knowledge/*`, `/api/intelligence/knowledge/publication`, `MultiTenantRAG` | **PASS** (PGlite + E2E) | **BLOCKED** (Requires owner migration auth) |
| 2 | Knowledge Graph | `knowledgeGraphService.ts`, `20261216163152`, `20261217010000` | `MultiTenantRAG.ingestDocument/deleteDocument`, `AIContextAssembler`, `publicationWorker` | **PASS** (PGlite + E2E) | **BLOCKED** (Unapplied migration) |
| 3 | Hybrid Retrieval | `hybridRetrievalEngine.ts`, `sxie_customer_grounded_knowledge` | `AIContextAssembler`, `KnowledgeEngine.retrieveGrounded`, `/api/intelligence/knowledge/retrieve` | **PASS** (Eval `3/3` + E2E) | **BLOCKED** (Unapplied RPC) |
| 4 | Memory Engine | `memoryEngine.ts` (6 tiers, TTL, injection block, GDPR purge) | `AIContextAssembler`, `AIOrchestrator`, `/api/gdpr/{export,delete}` | **PASS** (E2E + adversarial) | **BLOCKED** (`sxie_memories` unapplied) |
| 5 | Context Engine | `contextAssembler2.ts`, `contextAssembler.ts` | `AIProvider.executeAgent`, `AIOrchestrator` | **PASS** (`92–94%` synthetic token drop; `8/8` AI V2) | **UNVERIFIED** |
| 6 | Cognitive Engine | `cognitiveEngine.ts` (deterministic fast-path + security guard) | `AIOrchestrator.handleInboundMessage` | **PASS** (E2E + evals) | **UNVERIFIED** |
| 7 | Model Gateway | `modelGateway.ts`, `provider.ts` (`gemini-3.8-flash`, `nvidia/nemotron-3.5-bolt-e4b`) | `AIProvider`, `/api/sxie/overview` health | **PASS** (Mock circuit/fallback + streaming) | **BLOCKED** (No live paid quotas invoked) |
| 8 | Agent Runtime | `agentFleetService.ts`, `provider.ts`, `orchestrator.ts` | `/api/agents/[id]/execute`, inbound webhooks, fleet cron | **PASS** (`fleet-durable-db` + E2E) | **UNVERIFIED** |
| 9 | Decision Engine | `decisionEngine.ts` (conflict/takeover/approval/grounding rules) | `AIOrchestrator`, E2E runtime | **PASS** (E2E + evals) | **UNVERIFIED** |
| 10 | Planning Engine | `planningEngine.ts` (`sxie_execution_plans`, max 6 steps, checkpoints) | `/api/sxie/plans`, `/api/sxie/plans/[id]` | **PASS** (E2E recovery & cancel) | **BLOCKED** |
| 11 | Action Engine | `actionRegistry.ts` (Zod, RBAC, consent, risk tiers, SHA-256 idempotency, `uncertain`) | `AIProvider` (`dispatchGovernedTool`), `/api/mobile/v1/sync`, `sxieWorker` | **PASS** (Concurrency + E2E) | **BLOCKED** |
| 12 | Learning Engine | `learningEngine.ts` (correction FAQ proposals + versioned rollback) | `sxieWorker`, `/api/sxie/learning`, `/api/sxie/learning/[id]/decision`, `WorkspaceIntelligencePanel` | **PASS** (E2E + RBAC 401) | **BLOCKED** |
| 13 | Workflow Engine | `workflowExecutionEngine.ts`, `sxieWorker.ts` | `AIOrchestrator`, `/api/cron/process-jobs`, `/api/jobs/run` | **PASS** (Outbox durability tests) | **UNVERIFIED** |
| 14 | Event Engine | `eventOutbox.ts`, `publicationWorker.ts`, `sxieWorker.ts` (`20261211030000`) | `/api/cron/process-jobs`, `/api/jobs/run`, `/api/sxie/events/replay` | **PASS** (Multi-worker PGlite concurrency) | **BLOCKED** |
| 15 | Communication Engine | `orchestrator.ts`, adapters (`Resend`, `WhatsApp`, `Instagram`, `Messenger`) | `/api/integrations/*/webhook`, `/api/chat` | **PASS** (Fail-closed security + Creem/Compliance) | **BLOCKED** (Meta App Review / Resend keys) |
| 16 | Proactive Intelligence | `proactiveInsightsEngine.ts` (10 deduplicated anomaly detectors) | `sxieWorker` (cron/jobs), `/api/sxie/overview`, `/api/sxie/insights/[id]`, `WorkspaceIntelligencePanel` | **PASS** (E2E + RBAC 401) | **BLOCKED** |
| 17 | Predictive Intelligence | `predictiveEngine.ts` (`moving_average_7d`, `seasonal_weekday`, `utilization_ratio`) | Exported service + tested statistical minimum-sample guards | **PASS** (E2E) | **UNVERIFIED** |
| 18 | Intelligent Onboarding | `intelligentOnboarding.ts`, `/api/industries/intelligence` | Onboarding & Knowledge readiness APIs | **PASS** (E2E) | **UNVERIFIED** |
| 19 | Governance Engine | `KnowledgeSection.tsx`, `WorkspaceIntelligencePanel.tsx`, `/api/gdpr/*`, `/api/sxie/*` | Dashboard Knowledge & Overview workspaces, GDPR routes | **PASS** (`40/40` security + E2E) | **BLOCKED** |
| 20 | Evaluation Engine | `tests/evals/sxie-eval-suite.ts`, `tests/fixtures/sxie-golden-fixtures.ts` | CLI & CI verification suite | **PASS** (`3/3` industries) | **NOT APPLICABLE** (Local eval harness) |
| 21 | Resource Management | `enforceEntitlement.ts`, `usageService.ts`, `admit_workspace_ai_turn` | `AIOrchestrator`, `/api/sxie/*`, `/api/mobile/v1/sync` | **PASS** (Admission & quota PGlite checks) | **UNVERIFIED** |
| 22 | Observability | `tracer.ts`, `sanitizeClientError.ts`, `X-Correlation-ID` | `ModelGateway`, `AIProvider`, `AIOrchestrator`, `sxieWorker`, `/api/sxie/overview` | **PASS** | **UNVERIFIED** |
| 23 | Synchronization | `sync_change_log`, `/api/mobile/v1/sync` (delta cursor + idempotent batch) | KMP / Android sync endpoint + `sxie_resolve_knowledge_conflict` log | **PASS** (HTTP 401/cursor + KMP Gradle tests PASS) | **BLOCKED** (`sync_change_log` unapplied) |
| 24 | Unified Backend API | `src/lib/sxie/http/apiContract.ts`, `/api/sxie/*`, `/api/analytics/summary` | Next.js App Router (`223` compiled routes) | **PASS** (`10/10` API contract checks) | **BLOCKED** (No unauthorized deploy) |
