# Feature completion matrix

Scope retains all 60 audited workflows. The classification column stays at the audited value until the full workflow acceptance criteria can be rerun. Local component evidence appears in the right column.

| ID | Audited classification | Current checkpoint evidence |
|---|---|---|
| public-site | VERIFIED COMPLETE | Local production build passed 236 viewport checks. Public pages no longer load the Instagram connection SDK. |
| search-metadata | VERIFIED COMPLETE | Local SEO suite passed 22 checks, including private route exclusion and sitemap integrity. |
| public-availability | VERIFIED COMPLETE | Baseline evidence still applies. |
| guest-gates | VERIFIED COMPLETE | Baseline evidence still applies. |
| demo-form | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| landing-contact | MOCK OR PLACEHOLDER | Baseline evidence still applies. |
| staff-auth | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| otp | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| recovery-auth | PARTIALLY IMPLEMENTED | `authStore` (`requestPasswordReset`, `completePasswordReset`), `/login` Forgot Password reset trigger in `SignupModal.tsx`, and `/auth/reset-password` recovery flow implemented. Hosted email reset delivery & PKCE redirect verification remain open. |
| workspace-setup | PARTIALLY IMPLEMENTED | Launch publishes receptionist configuration and fails visibly if persistence is unavailable. Full onboarding against hosted Auth and channel provisioning remains open. |
| onboarding-test | MOCK OR PLACEHOLDER | Baseline evidence still applies. |
| dashboard-home | PARTIALLY IMPLEMENTED | Native DTO matches populated dashboard response. Selected workspace controls the API scope, actual agent count can be zero, upcoming appointments use current time. |
| inbox | IMPLEMENTED UNVERIFIED | The local guest handoff produces an inbound message and human-controlled conversation. Signed Resend fixtures use the same staff inbox control state. Live staff reply is open. |
| inbox-ai | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| widget | BROKEN | Both widgets can retrieve staff replies with a signed workspace-bound guest token. The local journey proved staff reply persistence and rejected private notes, tampered tokens, other workspaces and disallowed origins. Recent conversation recovery passed local readback and remains on the development branch. Hosted installation remains open. |
| crm-leads | IMPLEMENTED UNVERIFIED | Local fixture covers selected-workspace CRUD, service-only atomic creation and bulk import, database-wide contact caps, rollback and replay. Legacy personal contacts stay personal. Hosted CRUD remains open. |
| crm-deals | IMPLEMENTED UNVERIFIED | Local fixture covers workspace pipeline, stage and owner validation, atomic lead/deal creation, and transactional stage-to-lead, outreach stop and audit updates. Hosted CRUD remains open. |
| lead-finder | PARTIALLY IMPLEMENTED | Retained Mandatory 1.0. Atomic quota admission (`admit_lead_finder_search`), explicit `not_opted_in` import default (never assumes public contact data equals promotional consent), SSRF guard, and workspace isolation verified (`test-ai-fleet-and-lead-finder.ts` 5/5, `test-flagship-crm.ts` 8/8, PGlite 45-migration replay). Live search provider key & hosted CRUD open. |
| sequences | PARTIALLY IMPLEMENTED | Multi-step sequences, consent verification, opt-out suppression (`sms_opt_out`, `consent_status`), bulk segment enrollment UI in `CrmSection.tsx`, retry-safe lease delivery verified locally (`test-ai-fleet-and-lead-finder.ts`, `test-flagship-crm.ts`, `test-job-lease-recovery.ts`). Hosted delivery open. |
| calendar | PARTIALLY IMPLEMENTED | Staff cancellation retains the appointment and reconciles mapped external events from the server. A browser fixture covers failed saves, external sync failure, preserved cancellation after reload and staff retry. Local PostgreSQL checks slot release, and a worker fixture checks that a previously cancelled appointment generates no reminder dispatch. Hosted delivery and provider sync remain open. |
| public-booking | PARTIALLY IMPLEMENTED | Private booking links support cancellation and rescheduling on the internal calendar. The browser fixture proved tenant scope, stale update rejection, correct duration and reload persistence. Google and Microsoft customer rescheduling, hosted sync and live notifications remain open. |
| calendar-google | PARTIALLY IMPLEMENTED | A local adapter fixture covers cancellation using the mapped provider event ID and skips successful mappings on retry. Hosted OAuth and provider readback remain open. |
| calendar-microsoft | PARTIALLY IMPLEMENTED | A local adapter fixture covers a declined deletion, failure reporting and a targeted retry. Hosted OAuth and provider readback remain open. |
| orders | PARTIALLY IMPLEMENTED | Workspace-owned operational orders now use verified staff APIs, server-priced item totals, tenant readback, durable idempotency and fulfillment-only edits. Direct client writes and manual payment settlement claims are disabled. Local PostgreSQL replay covers workspace/personal isolation; hosted CRUD, invoice and provider settlement remain open. |
| booking-payments | BROKEN | Creation and confirmation are withdrawn. Existing links expose status-independent read-only summaries. A compatible tenant merchant and settlement sandbox are required. |
| subscriptions | PARTIALLY IMPLEMENTED | Local signed order fixtures bind receipts to a verified owner workspace, including order-first delivery. A service-only lifecycle transaction binds subscriptions, rejects mismatches and ignores older events. Sandbox settlement, hosted event order and historical purchase reconciliation remain open. |
| usage-quotas | PARTIALLY IMPLEMENTED | Monthly reads scope complete totals to the verified workspace. Guest chat, AI turns and outbound email now reserve capacity atomically at their workspace plan limits; email retries reuse a keyed reservation. Other producers still need equivalent enforcement. |
| team-invites | PARTIALLY IMPLEMENTED | Reserve a seat against the configured workspace plan, receive a link into a first-party invite cookie, accept with confirmed identity and verify workspace selection on reload. Live provider email, new account confirmation and OAuth are open. |
| tenant-rbac | BROKEN | Baseline evidence still applies. |
| admin | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| profile | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| gdpr | BROKEN | Customer erasure now requires a workspace admin. The local fixture injected a storage failure and verified a successful retry before deleting the parent record. Account and Storage recovery verification remain open. |
| analytics | PARTIALLY IMPLEMENTED | Workspace reports use verified workspace attribution. Upcoming bookings and active sequence counts use exact database counts. Legacy personal workflows, tasks and execution logs stay in personal reporting until they gain workspace ownership. |
| notifications | PARTIALLY IMPLEMENTED | Workspace-scoped Android registration and FCM delivery now use existing durable jobs for inbox, handoff and booking updates. The Android debug build, shared unit tests and a provider fixture passed. Live FCM receipt and notification tap on a device remain open. |
| workflows | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| scheduler | BROKEN | Local tests cover tenant-scoped claims, retry and job leases. Queued marketing now checks current recipient and affirmative consent before dispatch, and pauses a sequence if the check rejects it. Hosted dispatch and provider receipt reconciliation remain open. |
| receptionist | PARTIALLY IMPLEMENTED | Public intake resolves the owner and fails if the incoming prompt cannot persist. Local handoff and booking passed. Hosted staff handoff, live inference and provider delivery remain open. |
| provider-inference | PARTIALLY IMPLEMENTED | The local provider fixture covers deterministic fallback and a mocked Gemini tool turn. Workspace AI admission now precedes provider execution and saves a human handoff at limit. Authorized live inference remains open. |
| rag | PARTIALLY IMPLEMENTED | Model-tagged embeddings and lexical handling of legacy vectors have fixture coverage. Hosted model access and a controlled reindex remain open. |
| ai-actions | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| ai-playground | IMPLEMENTED UNVERIFIED | `ToolExecutor` (`simulationOnly: true`), `/api/ai/sandbox` (`simulationMode: true`, honest `providerMode`), and `AIChatTester.tsx` isolate booking/CRM previews without live mutations (`test-playground-voice-and-recovery.ts` 3/3). Hosted live-model verification remains open. |
| whatsapp | PARTIALLY IMPLEMENTED | Official Meta WhatsApp Cloud API (v25.0) provider, webhook, media proxy, test send, opt-out gate and 24h window tracking (`test-whatsapp-cloud-api.ts` 17/17, `test-whatsapp-webhook-security.ts` 13/13, `test-meta-finalization.ts` 6/6). Live Meta assets remain open. |
| whatsapp-voice | PARTIALLY IMPLEMENTED | The local fixture verified correct workspace routing, one persisted transcript, retry after a failed write and duplicate suppression. Audio bytes remain transient. A live Meta delivery and model receipt remain open. |
| baileys | NOT IMPLEMENTED | Permanently Removed under final owner scope; Render keepalive, QR pairing FAQs and legacy references removed. |
| instagram | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| messenger | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| email-channel | PARTIALLY IMPLEMENTED | Signed Resend receive events atomically open a workspace staff conversation. Local fixture checks durable staff reply, provider receipt, retry, direct-send workspace guards and atomic outbound quota admission. Hosted send/receive proof remains open. |
| sms-voice | PARTIALLY IMPLEMENTED | Deferred under final owner scope; disabled in production onboarding/connections while preserving reusable verification helpers. |
| pos | NOT IMPLEMENTED | Deferred under final owner scope (Square/Clover POS unavailable in production; false live marketing claims removed). |
| mobile-session | BROKEN | Android requires a verified session; CRM, calendar, inbox, agents, workflows, and dashboard SQLDelight caches filter by `(userId, organizationId)`; workspace switching and sign-out clear offline cache + outbox and revoke registered push tokens (`OfflineSyncAndSessionTest` 3/3, `assembleDebug` pass). Device & hosted session open. |
| mobile-offline | PARTIALLY IMPLEMENTED | Durable SQLDelight `PendingMutation` outbox + `OfflineSyncManager` with idempotency keys, server-authoritative conflict (`REJECTED`) vs retryable (`FAILED`) reconciliation, and honest pending/rejected UI banner + inspector sheet (`OfflineSyncAndSessionTest` 3/3, Android debug build pass). Hosted offline sync open. |
| android-release | BLOCKED | The Android debug build and `:shared:testDebugUnitTest` (3/3) passed (`b420e21`). Release signing and distribution require owner access. |
| ios-release | BLOCKED | Native iOS distribution deferred; KMP `commonMain`/`iosMain` source compatibility preserved (`App(initialRouteTab: String? = null)`). macOS/Xcode build open. |
| tasks | PARTIALLY IMPLEMENTED | Task board now uses selected-workspace server CRUD, paged readback, customer context, manager reassignment and explicit storage errors. CRM follow-up tasks inherit their validated lead workspace; automation-created tasks carry a workspace only with creator membership. Local PostgreSQL replay covers tenant/personal read scope and server-only writes; hosted team/CRM handoff remains open. |
| ai-fleet | PARTIALLY IMPLEMENTED | Retained Mandatory 1.0. Runtime activation/deactivation enforcement, permission-to-tool mapping, knowledge category scoping, bounded multi-agent handoff (`maxHops <= 2`), human approval gate, micro-cost metering, UI create/tune/history & analytics tabs (`test-ai-fleet-and-lead-finder.ts` 5/5). Live LLM multi-agent run open. |
| post-visit | PARTIALLY IMPLEMENTED | Local fixture verifies workspace-scoped durable appointment status transition before queued outreach, saved contact details and failure surfacing (`test-post-visit-workflow.ts` updated for workspace membership check and passes). Hosted provider delivery and queue processing remain open. |
| public-intake | NOT IMPLEMENTED | Synthetic waiver issuance and signing passed the browser suite. Health intake issuance, public read and submission are disabled by default in production. Audited staff decryption, new encrypted signatures and transactional retention passed local checks. Hosted waiver acceptance and health-data approval remain open. |
| business-os | PARTIALLY IMPLEMENTED | `BusinessOSSection.tsx` cockpit metrics wired to live `/api/analytics/summary`; win-back fixture checks selected workspace, administrator role, latest marketing consent per channel and queued jobs. Unsupported deposit link remains unavailable. Hosted operations remain open. |
| trial | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| admin-audit | UI ONLY | The audit panel now reads bounded immutable database events through a role-gated API and shows actual empty/error states. Comprehensive admin mutation coverage and hosted verification remain open. |

[Original matrix](../audit/16-FEATURE-COMPLETION-MATRIX.md) · [Execution checkpoint](execution-state.json)
