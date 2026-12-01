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
| recovery-auth | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| workspace-setup | PARTIALLY IMPLEMENTED | Launch publishes receptionist configuration and fails visibly if persistence is unavailable. Full onboarding against hosted Auth and channel provisioning remains open. |
| onboarding-test | MOCK OR PLACEHOLDER | Baseline evidence still applies. |
| dashboard-home | PARTIALLY IMPLEMENTED | Native DTO matches populated dashboard response. Selected workspace controls the API scope, actual agent count can be zero, upcoming appointments use current time. |
| inbox | IMPLEMENTED UNVERIFIED | The local guest handoff produces an inbound message and human-controlled conversation. Signed Resend fixtures use the same staff inbox control state. Live staff reply is open. |
| inbox-ai | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| widget | BROKEN | The embed now renders directly in an isolated shadow root, avoiding the frame-deny conflict. A focused cross-origin browser fixture covers workspace ID, anonymous token reuse after reload and honest delivery failure; a pure signing test covers tamper, expiry and cross-workspace rejection. Hosted installation, allowed-origin policy, durable returning-customer identity and full staff readback remain open. |
| crm-leads | IMPLEMENTED UNVERIFIED | Local fixture covers selected-workspace CRUD, service-only atomic creation and bulk import, database-wide contact caps, rollback and replay. Legacy personal contacts stay personal. Hosted CRUD remains open. |
| crm-deals | IMPLEMENTED UNVERIFIED | Local fixture covers workspace pipeline, stage and owner validation, atomic lead/deal creation, and transactional stage-to-lead, outreach stop and audit updates. Hosted CRUD remains open. |
| lead-finder | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| sequences | PARTIALLY IMPLEMENTED | The worker records delivery outcomes under its active lease. A retryable dispatch failure keeps the enrollment active, and a durable terminal failure pauses it. Hosted delivery and sequence advancement remain open. |
| calendar | PARTIALLY IMPLEMENTED | Staff cancellation retains the appointment and reconciles mapped external events from the server. A browser fixture covers failed saves, external sync failure, preserved cancellation after reload and staff retry. Local PostgreSQL checks slot release, and a worker fixture checks that a previously cancelled appointment generates no reminder dispatch. Hosted delivery and provider sync remain open. |
| public-booking | PARTIALLY IMPLEMENTED | Public, staff, AI and Android create paths share a durable workspace reservation. Public slot selection respects workspace hours, time zone and service duration. Local tests cover overlap, tenant scoping, clock changes and retry. Hosted calendar sync and live confirmations remain open. |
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
| gdpr | BROKEN | Baseline evidence still applies. |
| analytics | PARTIALLY IMPLEMENTED | Workspace reports use verified workspace attribution. Upcoming bookings and active sequence counts use exact database counts. Legacy personal workflows, tasks and execution logs stay in personal reporting until they gain workspace ownership. |
| notifications | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| workflows | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| scheduler | BROKEN | Local tests cover tenant-scoped claims, return of unstarted work, confirmation fencing, durable retry and exhausted leases. Hosted dispatch and provider receipt reconciliation remain open. |
| receptionist | PARTIALLY IMPLEMENTED | Public intake resolves the owner and fails if the incoming prompt cannot persist. Local handoff and booking passed. Hosted staff handoff, live inference and provider delivery remain open. |
| provider-inference | PARTIALLY IMPLEMENTED | The local provider fixture covers deterministic fallback and a mocked Gemini tool turn. Workspace AI admission now precedes provider execution and saves a human handoff at limit. Authorized live inference remains open. |
| rag | PARTIALLY IMPLEMENTED | Model-tagged embeddings and lexical handling of legacy vectors have fixture coverage. Hosted model access and a controlled reindex remain open. |
| ai-actions | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| ai-playground | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. Scheduled for isolated simulation verification in Priority 3. |
| whatsapp | PARTIALLY IMPLEMENTED | Official Meta WhatsApp Cloud API (v25.0) provider, webhook, media proxy, test send and 24h window tracking committed at `b9a5a4e` (17/17 local tests, 13/13 security tests pass). Live Meta assets remain open. |
| whatsapp-voice | PARTIALLY IMPLEMENTED | Split under final scope: async voice-note transcription is Mandatory 1.0 (in progress); direct WhatsApp calling is Permanently Removed. |
| baileys | NOT IMPLEMENTED | Permanently Removed under final owner scope; Render keepalive, QR pairing FAQs and legacy references removed. |
| instagram | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| messenger | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| email-channel | PARTIALLY IMPLEMENTED | Signed Resend receive events atomically open a workspace staff conversation. Local fixture checks durable staff reply, provider receipt, retry, direct-send workspace guards and atomic outbound quota admission. Hosted send/receive proof remains open. |
| sms-voice | PARTIALLY IMPLEMENTED | Deferred under final owner scope; disabled in production onboarding/connections while preserving reusable verification helpers. |
| pos | NOT IMPLEMENTED | Deferred under final owner scope (Square/Clover POS unavailable in production; false live marketing claims removed). |
| mobile-session | BROKEN | Android requires a verified session. CRM, calendar, inbox and dashboard requests carry the selected workspace; local Android compilation passed and fabricated dashboard data was removed. Hosted sign-in, switching and release signing still need verification. |
| mobile-offline | PARTIALLY IMPLEMENTED | Android appointment cache reads and refreshes are scoped by account and workspace, with a transactional refresh. A local SQLite check passed for separate workspaces, accounts and legacy rows. Android debug build passed. Device and hosted offline recovery remain open. |
| android-release | BLOCKED | The Android debug build passed. Release signing and distribution require owner access. |
| ios-release | BLOCKED | Baseline evidence still applies. |
| tasks | PARTIALLY IMPLEMENTED | Task board now uses selected-workspace server CRUD, paged readback, customer context, manager reassignment and explicit storage errors. CRM follow-up tasks inherit their validated lead workspace; automation-created tasks carry a workspace only with creator membership. Local PostgreSQL replay covers tenant/personal read scope and server-only writes; hosted team/CRM handoff remains open. |
| ai-fleet | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| post-visit | PARTIALLY IMPLEMENTED | Local fixture verifies workspace-scoped durable appointment status transition before queued outreach, saved contact details and failure surfacing. Hosted provider delivery and queue processing remain open. |
| public-intake | NOT IMPLEMENTED | Baseline evidence still applies. |
| business-os | PARTIALLY IMPLEMENTED | Local win-back fixture checks selected workspace, administrator role, latest marketing consent per channel and queued jobs. Unsupported deposit link remains unavailable. Hosted outreach and broader operations remain open. |
| trial | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| admin-audit | UI ONLY | The audit panel now reads bounded immutable database events through a role-gated API and shows actual empty/error states. Comprehensive admin mutation coverage and hosted verification remain open. |

[Original matrix](../audit/16-FEATURE-COMPLETION-MATRIX.md) · [Execution checkpoint](execution-state.json)
