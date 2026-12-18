# Backend Acceptance Matrix (23 Immutable Categories)

Original `docs/release/starx-flow-1.0/ACCEPTANCE_MATRIX.md` (12 launch gates) remains preserved unchanged. All 23 backend categories below use fixed thresholds — never relaxed to force a pass. Valid statuses: `PASS`, `FAIL`, `PARTIAL`, `BLOCKED`, `DEFERRED`, `NOT APPLICABLE`.

| # | Category | Measurable Pass Criteria | Current Status |
|---|---|---|---|
| 1 | API Contract & Schema Integrity | All 175 routes validated (`zod` / typed query params); zero unhandled 500s on invalid payloads; GET routes free of write quota charges | `PARTIAL` |
| 2 | Authentication & Session Safety | Cookie/Bearer JWT + 8-char OTP + Passkey + Star restricted access verified across routes with fail-closed 401/403 | `PARTIAL` |
| 3 | Multi-Tenant RLS & Isolation | Cross-tenant read/write/delete blocked in both API layer and Postgres RLS (`organization_members` bound); zero leaked `execution_logs` | `PARTIAL` |
| 4 | Post-Quantum Hybrid Cron Auth | `starx-hybrid-sig-v1` (Ed25519 + ML-DSA-65) verifies on Node 24; replay/spoof rejected; legacy key cannot impersonate | `PASS` (verified baseline; re-test) |
| 5 | CRM Leads, Deals & Pipelines | Create/list/update/merge/duplicate-detect/filter/sequence enrollment verified DB-persistent | `PARTIAL` |
| 6 | Unified Inbox & Web Chat | Session create/message/summary/suggest/presence/handoff persisted cleanly under tenant isolation | `PARTIAL` |
| 7 | Calendar & Booking Engine | Atomic appointment reservation, overlap check, reschedule/cancel, public booking & Google/Outlook adapter hooks verified | `PARTIAL` |
| 8 | Orders, Tasks & Analytics | Order idempotency + non-hardcoded currency, task manager/agent scoping, real summary metrics verified | `PARTIAL` |
| 9 | Knowledge Ingestion & Extraction | Document/FAQ/website ingest extracts canonical facts (`pricing.*`, `hours`, `policy.*`) across TS and Rust | `FAIL` (article slug mismatch) |
| 10 | Conflict Detection & Abstention | Conflicting published prices (`$42` vs `$45`, even across article phrasing) flagged `high`, drained promptly, injected into prompt, qualified/abstained in Sandbox + Orchestrator | `FAIL` (Prod Gate 8 blocker) |
| 11 | Hybrid RAG & Graph Retrieval | Tenant-scoped chunk + keyword + entity/fact retrieval >= target precision with zero cross-tenant bleed | `PASS` (local; re-verify) |
| 12 | Knowledge Gap Detection & Resolution | Unanswered/low-confidence queries deduplicate into open gaps and resolve cleanly into verified KB | `PARTIAL` |
| 13 | Cognitive, Decision & Memory Loops | Cognitive assessment, decision matrix, governed memory read/writeback, and predictive baselines verified | `PARTIAL` |
| 14 | AI Workforce & Execution Control | Agent CRUD/execution, tool guardrails, trace persistence, and approval gating pass end-to-end | `PARTIAL` |
| 15 | Live Gemini Provider Execution | Real live API calls succeed on configured `GEMINI_API_KEY` (`₹0` free quota) across multilingual/reasoning prompts | `PARTIAL` |
| 16 | Live NVIDIA Provider Execution | Real live API calls succeed on configured `NVIDIA_API_KEY` (`₹0` free quota) with model routing & conflict adherence | `PARTIAL` |
| 17 | Durable Workflows & Action Approvals | Workflow run, pause on durable approval, approve/reject/expire, resume, and external reconciliation pass on PG | `PARTIAL` |
| 18 | Outbox & Background Workers | PG `17.12-4` TCP `SKIP LOCKED` concurrency, crash/lease expiry recovery, and multi-tick drain = 0 lost/duplicate jobs | `PARTIAL` |
| 19 | Email, Meta & Deferred Webhooks | Resend test email works; Meta WhatsApp/IG/FB webhooks fail closed on missing/invalid signature; Twilio voice returns `503 DEFERRED_FEATURE` | `PARTIAL` |
| 20 | Commercial Billing & Entitlements | Creem checkout/webhooks/plan upgrades/add-ons/usage enforcement idempotent in test mode | `PARTIAL` |
| 21 | Database & Migration Replay | Clean replay from `supabase/migrations` on standalone PG `17.12-4`, additive migrations only, healthy query plans | `PARTIAL` |
| 22 | Backend Performance & Privacy | Cold/warm backend timings separated (DB/TS/RAG/AI) within budgets; GDPR export/delete + prompt injection defense verified | `PARTIAL` |
| 23 | Rust Parity & Production Deployment | `316+` TS/Rust Wave-1 parity cases green, full local gate green, deployed safely to prod, live synthetic checks pass | `FAIL` (pending fixes + deploy) |
