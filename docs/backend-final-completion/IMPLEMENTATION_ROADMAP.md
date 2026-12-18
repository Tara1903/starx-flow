# Implementation Roadmap (Phases 0–15)

- **Phase 0 (Done/In Progress):** Full repo/env/route inspection, clean `feat/backend-final-completion` branch at `097147a`, standalone PG `17.12-4` check, authoring all 18 Phase-0 control documents.
- **Phase 1 — API Audit & Endpoint Completeness:** Audit `175` API routes for schema validation, workspace auth, GET entitlement misuse (`api/orders`), `api/email/preview` prod guard, and error semantics.
- **Phase 2 — Auth, RBAC, Tenancy & Seat Containment:** Verify JWT, 8-char OTP, passkey endpoints, `organization_members` scoping, Star sales restriction, PQC `starx-hybrid-sig-v1`, RLS parity.
- **Phase 3 — Core Business Domains:** Verify CRM leads/deals/merge/duplicates/filters, inbox/conversations/suggest/summary, booking/appointments, orders (`currency` normalization), tasks, analytics.
- **Phase 4 — Knowledge Conflict Blocker Fix & RAG Integrity:** Normalize canonical pricing slugs (`a-consultation` vs `consultation`) in `factExtractor.ts` + Rust `crates/sxie-wave1/src/knowledge.rs` (rebuild `.node` & re-verify 316+ parity), upgrade SQL conflict projection (`'high'` for `pricing|hours|policy`) via new forward migration, run immediate projection drain/check on ingest, inject `OPEN_CONFLICTS` in `promptComposer.ts`, enforce abstention/qualification in `AIProvider.executeAgent` + `AIContextAssembler` + `AIOrchestrator`.
- **Phase 5 — SXIE Intelligence Engine Completion:** Verify cognitive/decision/memory/predictive/gap/workforce loops and trace `organization_id` isolation.
- **Phase 6 — Live Gemini & NVIDIA Provider Verification:** Run real free-quota requests against both `NVIDIA` and `Gemini`, test fallback, model routing, multilingual, conflict, missing-info, tool proposal, injection defense.
- **Phase 7 — Durable Workflows, Approvals, Outbox & Background Workers:** Run multi-tick PG `17.12-4` concurrency, crash/lease recovery, approval approve/reject/expire, reconciliation.
- **Phase 8 — External Integrations:** Resend live/test email, Web Chat session, Google Calendar / Outlook adapters, Meta fail-closed webhook tests, deferred Twilio 503 verification.
- **Phase 9 — Commercial Billing & Entitlements (Creem):** Verify checkout, portal, webhooks, seat/quota limits, idempotency in test mode.
- **Phase 10–13 — DB Optimization, Perf Instrumentation, Security/Privacy & Fault Injection:** Verify PG query plans, separated DB/TS/RAG/AI timings, GDPR export/delete + injection tests, PG fault injection.
- **Phase 14 — Full Backend Regression Suite:** Run all backend TS, Rust, PG TCP, parity, security, integrity, lint, build gates.
- **Phase 15 — Authorized Forward Migration, Production Deployment & Synthetic E2E Verification:** Apply safe forward SQL migration, deploy `main` on Vercel, run bounded synthetic tests against live `https://starx-flow.runs-on.dev/`, update `execution-state.json` & finalize all 22 docs.
