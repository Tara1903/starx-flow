# Backend Acceptance Matrix (23 Immutable Categories — Final Status)

Original `docs/release/starx-flow-1.0/ACCEPTANCE_MATRIX.md` (12 launch gates) remains preserved unchanged. All 23 backend categories below use fixed thresholds — never relaxed to force a pass. Valid statuses: `PASS`, `FAIL`, `PARTIAL`, `BLOCKED`, `DEFERRED`, `NOT APPLICABLE`.

| # | Category | Measurable Pass Criteria | Final Status |
|---|---|---|---|
| 1 | API Contract & Schema Integrity | All 175 routes audited; GET quota & currency fixes, prod preview auth, `test-real-data-integrity` (10/10) | `PASS` |
| 2 | Authentication & Session Safety | JWT, 401/403 RBAC (`test-rbac` 40/40), synthetic prod auth verified on `41btg5hcu` | `PASS` |
| 3 | Multi-Tenant RLS & Isolation | Cross-tenant isolation (`test-database-security-remediation` 10/10, PG `63/63`), Advisor `0` critical errors | `PASS` |
| 4 | Post-Quantum Hybrid Cron Auth | `starx-hybrid-sig-v1` (Ed25519 + ML-DSA-65) `20/20` PASS; live `/api/health` confirms `pqcRuntimeSupported: true` | `PASS` |
| 5 | CRM Leads, Deals & Pipelines | `test-flagship-crm` (`8/8`) + `real-postgres-verification` PASS | `PASS` |
| 6 | Unified Inbox & Web Chat | `test-web-chat-session`, `test-workspace-ai-admission`, `test-orchestrator-usage` PASS | `PASS` |
| 7 | Calendar & Booking Engine | `test-atomic-appointment-reservation`, `qa-domain-j-calendar` (`27/27`), `test-calendar-cancellation`, live OAuth authorize `200`, live Google Calendar (`2` calendars) & Microsoft Outlook (`3` calendars) non-destructive `[STARX TEST]` create/list/reschedule/delete round-trip on preserved `215ae89e-80bc-40f8-89e4-5dfd1254ddbe` | `PASS` |
| 8 | Orders, Tasks & Analytics | Orders/Tasks/Team GET read fixes, ISO currency validation, `200 OK` verified on `41btg5hcu` | `PASS` |
| 9 | Knowledge Ingestion & Extraction | Canonical article + price-noun extraction synchronized across TS, Rust (`317/317`), and SQL | `PASS` |
| 10 | Conflict Detection & Abstention | `test-knowledge-conflict-abstention` + live `41btg5hcu` EN & ES `/api/ai/sandbox` abstain cleanly (`sxie-conflict-guard`) | `PASS` |
| 11 | Hybrid RAG & Graph Retrieval | `test-sxie-retrieval-correctness` (`9/9`) + live cross-lingual Spanish RAG (`ragChunks: 1`) PASS | `PASS` |
| 12 | Knowledge Gap Detection & Resolution | `test-product-intelligence-upgrade` (`13/13`) + live `/api/knowledge/gaps` `200 OK` on `41btg5hcu` | `PASS` |
| 13 | Cognitive, Decision & Memory Loops | `test-sxie-v2-e2e`, `test-sxie-behavioral-reference`, `evals/sxie-eval-suite` (`8/8`) PASS | `PASS` |
| 14 | AI Workforce & Execution Control | `test-orchestrator-usage`, `test-workspace-outbound-admission`, sandbox safety verified | `PASS` |
| 15 | Live Gemini Provider Execution | Updated `.env.local` `GEMINI_API_KEY` verified live: `models.list` `200`, `gemini-embedding-001` (`768` dims), `gemini-flash-lite-latest` JSON `200`, grounded `AIProvider.executeAgent` RAG (`$25`), `ModelGateway` JSON, plus resilient `getGeminiModelCandidates()` fallback | `PASS` |
| 16 | Live NVIDIA Provider Execution | Live `nvidia/nemotron-3.5-bolt-e4b` verified across FAQ, Spanish, safety locally AND on `41btg5hcu` (`$25`) | `PASS` |
| 17 | Durable Workflows & Action Approvals | PG `17.12` TCP `test-sxie-postgres-tcp` approval fencing/expiry/receipt reconciliation PASS | `PASS` |
| 18 | Outbox & Background Workers | PG concurrency, OS-kill crash recovery, batch/lease/3-tier cron (`31/31`), `test-flagship-sectors-v3` (`7/7`), hosted `pg_cron` active | `PASS` |
| 19 | Email, Meta & Deferred Webhooks | WA `13/13`, Email workflow PASS; live `41btg5hcu` WA `403` & Twilio `503 DEFERRED_FEATURE` | `PASS` |
| 20 | Commercial Billing & Entitlements | Creem webhooks/entitlements/architecture (`27/27`, `12/12`, `6/6`, PGlite, `25/25` compliance) + live `https://test-api.creem.io` (`CREEM_TEST_API_KEY`) product catalog (`6` items), `$19` `single_platform` provisioning, live checkout `ch_7D6aYcDgxcwD0TbDq84kee`, `getCreemCheckout`, add-on webhook provisioning, & `CREEM_MODE` guard PASS | `PASS` |
| 21 | Database & Migration Replay | `87` migrations replay on PG `17.12`; `20261218010000` applied atomically on prod (`47` entries), `0` critical errors | `PASS` |
| 22 | Backend Performance & Privacy | Cold/warm timings separated (`pg-perf-probe`, `test-sxie-performance-bench`); GDPR `4/4` + live `200` on `41btg5hcu` | `PASS` |
| 23 | Rust Parity & Production Deployment | Linux `.node` & parity reference preserved; full `scan:secrets`, `lint`, `test:integrity`, `test:security`, `build` (`227` static pages), `test:seo:build` (`28/28`) PASS; deployed & promoted `dpl_4r1URUTNg6G37bqPyAjTqkwyb2up` (`https://starx-flow.runs-on.dev/`), live endpoints verified | `PASS` |

## Additional Mandatory Completion Gates (Reported Separately)
- **Entitlement & Anti-Bypass Enforcement:** Verified across all 5 plans + read-only lifecycle locks (`tests/test-backend-commercial-multiworkspace-rbac.ts` `6/6 PASS`, `enforceEntitlement` wired across intake, workflows, CRM leads/sequences, knowledge, analytics, calendar, settings, GDPR).
- **Multi-Workspace Governance & RBAC:** Parent-inherited billing anti-trial-farming, `Growth`/`Pro` workspace creation, rename, archive-without-deletion, `PATCH /api/team` role hierarchy (`SELF_ROLE_CHANGE_FORBIDDEN`, `LAST_OWNER_PROTECTED`) verified.
- **Integration Separation & Status Model:** Customer `/api/integrations/health` & `/api/sxie/overview` & UI scrubbed of Resend/NVIDIA/Gemini/FCM/Creem internals; admin diagnostics isolated behind `GET /api/admin/integrations/health` (`verifyPlatformAdmin` -> `401`/`403` for non-admin); 7 multi-axis status dimensions active (`test-product-intelligence-upgrade.ts` `13/13 PASS`).
- **Live Resend Routing & Email Tenant Isolation:** Verified live `/domains` (`200`), synthetic `delivered@resend.dev` delivery (`200`), Svix HMAC rejection/acceptance, internal-note leak block, and unmapped bounce quarantine (`202`).
- **Deployment Automation:** `.github/workflows/check.yml` and `.github/workflows/vercel-deploy.yml` upgraded to gated CI + `vercel pull/build/deploy/promote` + live smoke checks (requires owner to populate `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` in GitHub secrets for push-triggered CI promotion).

## Continuation reassessment — supersedes the prior closed-program conclusion

The original 23 categories and criteria above are preserved. The following additional observations prevent treating the historical 23/23 result as a current acceptance decision. Unlisted historical categories have not all been independently reassessed during this continuation.

| Original category | Current continuation decision | Evidence / missing proof |
|---|---|---|
| 14 AI Workforce & Execution Control | FAIL pending deployed repair and broader retest | A synthetic claimed agent job reached the provider after expiry before the local fix. The repaired path rechecks expiry, but still invokes the provider without existing Fleet lifecycle and per-tool controls. |
| 17 Durable Workflows & Action Approvals | BLOCKED | SQL lifecycle routines exist but the agent worker has no caller for begin/settlement; actual approval and cancellation behavior at the application boundary is not established. |
| 18 Outbox & Background Workers | BLOCKED | Controlled signed dry run succeeded, but recent pg_net requests timed out. Complete production delivery, retry and recovery remain unverified. |
| 20 Commercial Billing & Entitlements | BLOCKED | Worker quota admission and current requester authorization are bypassed by the direct Fleet path. Provider-generated Creem test settlement remains unverified. |
| 23 Rust Parity & Production Deployment | BLOCKED | Local release checks passed, but the automated release to the intended latest commit has not yet completed. TypeScript remains default. |

The 9.8/10 historical score and ready decision are not supported as a current conclusion. [Continuation findings](CONTINUATION_PLAN.md).

## Shared-billing continuation evidence

| Original category | Current decision | Evidence |
|---|---|---|
| 14 AI Workforce & Execution Control | FAIL | Local shared parent admission and direct staff provider denial verified. Full execution-path inventory, outcome settlement and deployment remain open. |
| 17 Durable Workflows & Action Approvals | BLOCKED | Local TCP claim, approval, crash quarantine and scoped receipt regressions passed, hosted execution remains unverified. |
| 18 Outbox & Background Workers | FAIL | Local scheduler and 89-migration replay passed. Last sampled hour: 60 pg_net timeouts, separate Vercel window of 60 HTTP 200 cron responses, no updated receptionist jobs. Stage instrumentation is local. |
| 20 Commercial Billing & Entitlements | FAIL | Real TCP shared-parent quota and last-pack races passed, as did wallet and synthetic lifecycle fixtures. Full outcome settlement and genuine Creem provider callback remain open. |
| 23 Rust Parity & Production Deployment | BLOCKED | TypeScript stays default. Current candidate and migration have not been promoted. |

Original 23-category and 12-gate denominators remain unchanged. No defensible current aggregate acceptance score is available.

## 2026-12-19 Phase 1 candidate gate decisions — checkpoint c0b3a88

The 23 original categories remain the denominator; the following current gates supersede historical closure claims.

| Gate | Decision | Evidence |
|---|---|---|
| A Commercial integrity | BLOCKED | Local shared AI and independent search quota, transaction, pack and provider receipt tests pass; two standalone provider metering policies await owner decision. |
| B Durable execution | PASS (local) | TCP worker OS-crash, lease, approval, idempotency and settlement tests; production verification belongs to G. |
| C Scheduler reliability | BLOCKED | Local 55/55 route tests and TCP dispatch correlation fixture pass; hosted repeated scheduler jobs are unverified. Latest observed scheduled workflow 50464286215 timed out. |
| D Billing | BLOCKED | Synthetic Creem lifecycle passes; real test checkout pending; provider-generated callback not verified. |
| E Integrated engineering | FAIL | 94 migrations replay, security 40/40, integrity 10/10, Rust 317/317 on Windows/Linux, build 227 pages and primary browser journey pass; mandatory 5 ms retrieval threshold not met and full browser scope retest outstanding. |
| F Production release | BLOCKED | No current candidate hosted migrations, main push, gated deployment or promotion. |
| G Hosted verification | BLOCKED | Canonical domain serves previous commit c1305f5. Candidate production functional verification depends on F. |

Current categories 14, 17, 18, 20, 21, 22, 23 cannot be treated as fully accepted since the current candidate and production proof differ; category 22 mandatory 5 ms target remains FAIL. No defensible aggregate score. Original 12 launch gates remain separate and unchanged.


## Latest Phase 1 gate decision — f403834, 2026-12-19

| Gate | Status | Current evidence |
|---|---|---|
| A Commercial integrity | PASS (local) | Atomic quota and packs, scoped provider attempts, fallback, lost acknowledgement, bundled search, knowledge, CRM and voice receipts; TCP tests and candidate browser plan checks pass. Existing charging policy preserved. |
| B Durable execution | PASS (local) | 96 migrations in TCP replay, independent worker claims, OS process exit, approval persistence, uncertain quarantine, transactional settlement; voice event duplicate fencing. |
| C Scheduler reliability | BLOCKED | 55/55 local route and TCP transport correlation fixture pass; latest real scheduled Actions run 50498270001 failed 30s timeout on previous deployed version. No genuine repeated candidate execution. |
| D Billing | BLOCKED | Synthetic Creem lifecycle and entitlements pass; linked test checkout pending, no provider-generated signed event or verified reconciliation. |
| E Integrated engineering | FAIL | 32 local CI checks, browser 9/9 and primary journey, 96 migrations, 227 pages, security 40/40, integrity 10/10, Rust parity 317/317 each, exact retrieval accuracy 9/9; 5 ms p95 mandatory target still failed. |
| F Production release | BLOCKED | Candidate source f403834 remains local; hosted migrations and automatic promotion await mandatory gates. |
| G Hosted verification | BLOCKED | Canonical production still serves previous READY deployment; candidate hosted functionality has not been exercised. |

Current 23-category supporting evidence uses the original rubric above; a local pass does not imply candidate hosted acceptance. Categories requiring a fresh hosted proof are left blocked. The original launch 12-gate denominator remains unchanged.

| # | Current status | Evidence |
|---|---|---|
| 1 | BLOCKED | Local API contract, integrity and build passed; final hosted candidate pending. |
| 2 | BLOCKED | RBAC 40/40, ordinary authenticated browser and revoked membership pass; candidate hosted auth pending. |
| 3 | PASS (local) | Real TCP scopes, isolation, RLS fixtures. |
| 4 | BLOCKED | PQC CI fixture passed; canonical old health OK; candidate signed hosted routes pending. |
| 5 | PASS (local) | CRM 8/8 and browser Finder/segments/sequences. |
| 6 | PASS (local) | Web chat and orchestrator fixtures, primary journey. |
| 7 | BLOCKED | Booking fixture and primary journey pass; previous external OAuth/calendar evidence historical. |
| 8 | BLOCKED | Integrity and analytics checks pass; candidate hosted reads pending. |
| 9 | PASS (local) | Knowledge receipt, migration, native parity and publication tests passed. |
| 10 | BLOCKED | Conflict guard passed; candidate hosted conflict/abstention verification pending. |
| 11 | BLOCKED | Exact retrieval 9/9; candidate hosted retrieval pending. |
| 12 | BLOCKED | Product intelligence CI passed; hosted candidate knowledge gaps pending. |
| 13 | PASS (local) | SXIE adversarial and behavioral reference checks, native parity. |
| 14 | PASS (local) | Fleet, direct staff and bundled AI admission/settlement tests; hosted proof in G. |
| 15 | BLOCKED | Prior live Gemini evidence retained; latest provider execution fixture passes, hosted live candidate pending. |
| 16 | BLOCKED | Prior live NVIDIA evidence retained; latest provider execution fixture passes, hosted live candidate pending. |
| 17 | PASS (local) | TCP approvals, process exit, settlement and fencing. |
| 18 | BLOCKED | TCP outbox and local cron pass; real candidate scheduler runs pending. |
| 19 | BLOCKED | Restricted WhatsApp fixture and withheld unsafe dispatch pass; hosted candidate integration checks pending. |
| 20 | BLOCKED | Atomic accounting and synthetic lifecycle pass; genuine Creem sandbox event missing. |
| 21 | BLOCKED | 96 local migrations pass; actual hosted ledger still through 20261218010000. |
| 22 | FAIL | 5 ms mandatory exact retrieval p95 unmet; GDPR 4/4 historical continuation evidence preserved. |
| 23 | BLOCKED | Local build, SEO, secret scan and parity pass; candidate release/automatic promotion pending. |

No aggregate acceptance score is assigned.


## Owner exception and genuine billing evidence — 2026-12-19

Gate D checkout/provider-generated event, persistence, activation, quota and lifecycle operations verified against the real handler with an isolated SQL database. Renewal/payment failure/expiry/add-on purchase synthetic coverage retained; no genuine time-dependent or unavailable catalog evidence claimed.

Owner explicitly approved temporary maximum **10 ms p95** for both staff/customer exact retrieval under existing benchmark conditions and retained 5 ms as a future optimization target. Latest paired experiment discouraging hash joins preserved exact response for 500 samples per path but p95 staff 9.611→14.318 ms, customer 9.903→15.360, legacy 9.850→15.242, so no planner change was adopted. Subsequent original-plan run staff p95 8.558 ms, customer 9.102 ms, legacy 9.819 ms with zero errors; staff p99 10.657, customer 10.957. Earlier exact correctness 9/9 preserved, SQL unchanged. Gate passes against the owner-approved temporary 10 ms limit. No further retrieval optimization in Phase 1.

Gate C repeated genuine hosted scheduler, F release, G hosted acceptance remain pending authorized execution. Category 20 local genuine sandbox checkout and available lifecycle pass; category 22 exact retrieval meets authorized temporary target. Category denominators stay 23 and 12. No score until final hosted proof.
