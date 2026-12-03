# Approved StarX Flow 1.0 product direction

Owner direction finalized on 1 December 2026 (incorporating final handover decisions superseding earlier `6e4be00` provisional deferrals). This file supersedes conflicting historical recommendations in `docs/product-finalization/` and earlier provisional deferrals of Autonomous AI Agent Fleet and Automated Lead Finder. It does **not** alter the immutable 60-workflow audit (`docs/audit/`) or 12 release gates (`RELEASE-GATES.md`).

StarX Flow is an AI-powered Business Operating System designed for service businesses worldwide.

## Final Scope Classification

### KEEP AND COMPLETE (1.0)
- Account registration, authentication and onboarding; 8-character email OTP; password recovery and Google OAuth; workspaces, teams, invitations and permissions.
- Official WhatsApp Cloud API and WhatsApp voice-note transcription; Instagram messaging; Facebook Messenger; Resend email; embeddable website chat; unified inbox; AI reply suggestions and conversation summaries; human handoff.
- AI receptionist, AI customer support, AI sales assistance, AI appointment booking; Gemini and NVIDIA providers; knowledge base, RAG and embeddings; validated AI business actions; AI Playground; **Autonomous AI agent fleet**; **Automated Lead Finder**.
- Complete core CRM (contacts, customers, leads, deals, CRM sequences, customer segmentation, tasks, sales pipelines).
- Services and staff availability; appointment booking and management; internal calendar, Google Calendar, Microsoft Outlook Calendar; **Digital waivers and health intake** (synthetic test data; real health-data collection gated on lawful special-category safeguards).
- Automation workflow engine; scheduled and event-based actions; appointment reminders; no-show recovery; reputation recovery; consent-aware customer re-engagement.
- Business OS overview; orders and fulfillment; operational analytics; business and team management.
- Existing subscription plans, pricing and trial terms via Creem Merchant of Record; entitlements, quotas and invoices; GDPR export and erasure.
- Comprehensive Android operational application, mobile offline synchronization, mobile push notifications (preserving iOS compatibility in the existing KMP architecture).
- Platform administration, security, monitoring and recovery infrastructure.

### PERMANENTLY REMOVE
- Direct WhatsApp calling.
- Baileys connectivity.
- WhatsApp Web linked-device and QR pairing connection paths associated with Baileys.

### DEFER
- SMS and Twilio integration.
- Advanced real-time voice AI.
- Square and Clover POS integrations.
- Advanced inventory management.
- General ERP functionality.
- Native iOS distribution (preserve iOS compatibility in existing KMP architecture).
- Customer deposit collection remains disabled until a compatible tenant-merchant provider is approved and verified.

---

## Complete 60-Workflow Scope Mapping

Every original audited workflow ID from [feature-inventory.json](../audit/feature-inventory.json) is mapped below to **Mandatory 1.0**, **Conditional production activation**, **Deferred**, or **Removed**. Combined capability `whatsapp-voice` is separated into its retained transcription component and removed live calling component.

| # | Original Workflow ID | Scope Classification | Notes / Activation Condition |
|---|---|---|---|
| 1 | `public-site` | Mandatory 1.0 | Public marketing and product pages |
| 2 | `search-metadata` | Mandatory 1.0 | Canonical host, robots.txt, sitemap.xml, llms.txt |
| 3 | `public-availability` | Mandatory 1.0 | Public hostname and health endpoint |
| 4 | `guest-gates` | Mandatory 1.0 | Unauthenticated redirect/gating for dashboard and admin |
| 5 | `demo-form` | Conditional production activation | Requires staging Resend & Supabase verification |
| 6 | `landing-contact` | Mandatory 1.0 | Truthful interactive examples and disclosure |
| 7 | `staff-auth` | Mandatory 1.0 | Registration, login, session refresh/revocation |
| 8 | `otp` | Mandatory 1.0 | 8-character email OTP issue, verify, atomic consume |
| 9 | `recovery-auth` | Mandatory 1.0 | Password recovery and Google OAuth login |
| 10 | `workspace-setup` | Mandatory 1.0 | Workspace creation, onboarding persistence and resume |
| 11 | `onboarding-test` | Mandatory 1.0 | Honest channel verify & AI preview |
| 12 | `dashboard-home` | Mandatory 1.0 | Workspace-scoped overview and real metrics |
| 13 | `inbox` | Mandatory 1.0 | Unified inbox triage, presence, reply and human handoff |
| 14 | `inbox-ai` | Mandatory 1.0 | AI reply suggestions and conversation summaries |
| 15 | `widget` | Mandatory 1.0 | Embeddable website chat widget (shadow-root + signed guest continuity) |
| 16 | `crm-leads` | Mandatory 1.0 | Contacts, customers, leads and intelligence |
| 17 | `crm-deals` | Mandatory 1.0 | Deals and sales pipelines |
| 18 | `lead-finder` | Mandatory 1.0 | Automated Lead Finder (explicitly retained — provider-backed discovery, scoring, dedup, import) |
| 19 | `sequences` | Mandatory 1.0 | CRM sequences, segmentation, consent verification and opt-out |
| 20 | `calendar` | Mandatory 1.0 | Staff calendar, services, availability and cancellations |
| 21 | `public-booking` | Mandatory 1.0 | Customer booking, reschedule and cancel |
| 22 | `calendar-google` | Conditional production activation | COMPLETE — owner confirms the production Google Calendar integration is working and verified end to end; no further test assets, configuration or verification are required |
| 23 | `calendar-microsoft` | Conditional production activation | Code complete locally; requires Microsoft OAuth staging test assets |
| 24 | `orders` | Mandatory 1.0 | Workspace-scoped orders and fulfillment |
| 25 | `booking-payments` | Conditional production activation | Deposit collection disabled until compatible tenant-merchant provider verified |
| 26 | `subscriptions` | Conditional production activation | Creem Merchant of Record subscriptions/invoices (monthly & annual); live activation requires Creem live account & webhook |
| 27 | `usage-quotas` | Mandatory 1.0 | Atomic workspace entitlements and quota enforcement |
| 28 | `team-invites` | Mandatory 1.0 | Workspace invitations, seat reservation and acceptance |
| 29 | `tenant-rbac` | Mandatory 1.0 | Workspace-scoped role enforcement and RLS isolation |
| 30 | `admin` | Mandatory 1.0 | Platform operator console and support actions |
| 31 | `profile` | Mandatory 1.0 | Business settings, profile and preferences |
| 32 | `gdpr` | Mandatory 1.0 | GDPR data export, erasure, storage cleanup and consent |
| 33 | `analytics` | Mandatory 1.0 | Operational analytics and consent-gated telemetry |
| 34 | `notifications` | Mandatory 1.0 | Mobile push notifications and workspace alert preferences |
| 35 | `workflows` | Mandatory 1.0 | Automation workflow engine and versioned actions |
| 36 | `scheduler` | Mandatory 1.0 | Leased background jobs, retry and recovery |
| 37 | `receptionist` | Mandatory 1.0 | AI receptionist tenant settings and inbound orchestration |
| 38 | `provider-inference` | Mandatory 1.0 | Gemini and NVIDIA inference and safe fallback |
| 39 | `rag` | Mandatory 1.0 | Knowledge base, embeddings and tenant-isolated RAG |
| 40 | `ai-actions` | Mandatory 1.0 | Validated AI business actions (booking, orders, handoff) |
| 41 | `ai-playground` | Mandatory 1.0 | Isolated AI simulation and model testing |
| 42 | `whatsapp` | Conditional production activation | Official WhatsApp Cloud API; requires Meta business assets for live activation |
| 43a | `whatsapp-voice` (voice-note transcription) | Mandatory 1.0 | Asynchronous inbound audio retrieval, validation, transcription and AI reply/handoff |
| 43b | `whatsapp-voice` (direct WhatsApp calling) | Removed | Permanently removed from product and codebase |
| 44 | `baileys` | Removed | Baileys / WhatsApp Web linked-device & QR pairing permanently removed |
| 45 | `instagram` | Conditional production activation | Requires Meta Instagram business assets for live activation |
| 46 | `messenger` | Conditional production activation | Requires Meta Page assets for live activation |
| 47 | `email-channel` | Conditional production activation | Resend inbound/outbound; requires verified staging/prod sender & webhook |
| 48 | `sms-voice` | Deferred | SMS/Twilio & real-time voice AI deferred; disabled in production |
| 49 | `pos` | Deferred | Square & Clover POS deferred; unavailable in production |
| 50 | `mobile-session` | Mandatory 1.0 | Verified Android session, refresh and workspace switching |
| 51 | `mobile-offline` | Mandatory 1.0 | Scoped offline caches, durable mutation queue and server reconciliation |
| 52 | `android-release` | Conditional production activation | Android operational app mandatory; signed store release requires owner keystore |
| 53 | `ios-release` | Deferred | Native iOS distribution deferred; iOS KMP compatibility preserved |
| 54 | `tasks` | Mandatory 1.0 | Workspace-scoped task board and CRM follow-up tasks |
| 55 | `ai-fleet` | Mandatory 1.0 | Autonomous AI agent fleet (explicitly retained — roster, activation, routing, metering, history) |
| 56 | `post-visit` | Mandatory 1.0 | Appointment reminders, no-show recovery and neutral reputation recovery |
| 57 | `public-intake` | Conditional production activation | Digital waivers & health intake implemented & tested with synthetic data; real health-data collection restricted until special-category safeguards are established |
| 58 | `business-os` | Mandatory 1.0 | Business OS overview connected to real persisted data and consent-aware actions |
| 59 | `trial` | Mandatory 1.0 | Existing plan pricing and 14-day trial terms |
| 60 | `admin-audit` | Mandatory 1.0 | Role-gated immutable database audit trail |

---

## Approved-Scope Implementation Ledger

This ledger is **not** a replacement score for the original audit (`12/60`, `4/60`, `2/12` preserved in [execution-state.json](execution-state.json)). Across all 60 original audited workflow IDs (`61` scope entries after splitting `whatsapp-voice`), **45** are Mandatory 1.0, **11** are Conditional production activation (`56` active 1.0 capabilities total), **3** are Deferred (`sms-voice`, `pos`, `ios-release`), and **2** are Permanently Removed (`baileys`, direct WhatsApp calling).

| Capability | Current approved-scope state | Local verification status | External gate |
|---|---|---|---|
| Account, workspace & team | Implemented (`recovery-auth`, OTP, Google OAuth, invites, RBAC) | Local TS/PGlite & browser auth verified | Isolated Auth & Resend |
| Unified inbox, web chat, email | Implemented (`inbox`, `inbox-ai`, `widget`, `email-channel`) | Local web chat, Resend intake/reply, Chromium regression verified | Staging host & Resend |
| WhatsApp Cloud API & voice notes | Implemented (`whatsapp` v25.0 + hardened async voice-note pipeline) | Local Cloud API (17/17), HMAC security (13/13), voice pipeline (3/3) | Meta business assets |
| Instagram & Messenger | Implemented with workspace-strict credentials (`v25.0` Bearer, `audit_logs`) | Local Meta isolation (6/6), webhook/session security verified | Meta app & page assets |
| AI fleet, RAG, actions & Playground | Implemented (runtime activation, bounded handoffs, metering, `simulationOnly`) | Local Fleet (5/5), Playground (3/3), Chromium UI acceptance verified | Gemini/NVIDIA staging budget |
| Automated Lead Finder & CRM/Tasks | Implemented (atomic quota, non-assumed consent, sequences, segmentation) | Local CRM (8/8), PGlite RLS/quota, Chromium CRM acceptance verified | Staging DB & search provider |
| Scheduling & external calendars | Implemented (atomic reservations, Google/Microsoft sync & cancellation retry) | Local PGlite exclusion, calendar fixtures & browser booking verified; Google Calendar production integration owner-verified complete | Microsoft hosted provider checks remain |
| Digital waivers & health intake | Implemented (AES-256-GCM encryption, admin-only RLS, `/intake/[token]`) | Local PGlite RLS/RBAC (4/4) & Chromium E2E signing verified | Lawful Art. 9 DPIA review before real PHI/health intake |
| Automation, post-visit, Business OS & orders | Implemented (workflow leases, live Business OS cockpit, orders, win-back consent) | Local post-visit, lease recovery, orders & Business OS Chromium verified | Hosted cron & channel receipts |
| Subscriptions, quotas & GDPR | Implemented (Creem lifecycle/invoices, monthly & annual plans, atomic quotas, scoped GDPR export/erasure) | Local Creem Test Mode, HMAC webhooks & GDPR API/UI checks verified | Production Creem KYC/live webhook switchover |
| Android operational app & iOS KMP | Implemented (scoped SQLDelight caches, `PendingMutation` outbox, privacy-safe push) | Local Gradle `:shared:testDebugUnitTest` (3/3), `assembleDebug`, API (3/3) | Release keystore & macOS/Xcode for iOS |
| Platform administration | Implemented (role-gated `audit_logs`, support views, Meta credential audit) | Local 401/403/200 audit & credential health verification passed | Hosted operator accounts |

See the [unchanged 60-row matrix](FEATURE-COMPLETION-MATRIX.md), [execution queue](WORKFLOW-EXECUTION-QUEUE.md), [release gates](RELEASE-GATES.md), [owner actions](OWNER-ACTION-REQUIRED.md), and [Antigravity handover log](../antigravity-handover/HANDOVER-LOG.md).
