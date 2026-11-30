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
| widget | BROKEN | Baseline evidence still applies. |
| crm-leads | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| crm-deals | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| lead-finder | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| sequences | PARTIALLY IMPLEMENTED | The worker records delivery outcomes under its active lease. A retryable dispatch failure keeps the enrollment active, and a durable terminal failure pauses it. Hosted delivery and sequence advancement remain open. |
| calendar | PARTIALLY IMPLEMENTED | Local staff booking persists and returns after calendar reload. The database rejects workspace overlaps. Hosted calendar readback and provider sync remain open. |
| public-booking | PARTIALLY IMPLEMENTED | Public, staff, AI and Android create paths share a durable workspace reservation. Public slot selection respects workspace hours, time zone and service duration. Local tests cover overlap, tenant scoping, clock changes and retry. Hosted calendar sync and live confirmations remain open. |
| calendar-google | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| calendar-microsoft | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| orders | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| booking-payments | BROKEN | Creation and confirmation are withdrawn. Existing links expose status-independent read-only summaries. A compatible tenant merchant and settlement sandbox are required. |
| subscriptions | PARTIALLY IMPLEMENTED | Signed fixtures verify exact Polar order totals, buyer and catalog matching, idempotent invoices and rollback. Sandbox settlement, lifecycle reconciliation and workspace entitlements remain open. |
| usage-quotas | PARTIALLY IMPLEMENTED | Monthly reads scope complete totals to the verified workspace. Keyed writes deduplicate in PostgreSQL and report storage failure. Guest chat admission and metering are atomic at the workspace plan limit. Other producers still need equivalent enforcement. |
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
| provider-inference | PARTIALLY IMPLEMENTED | The local provider fixture covers deterministic fallback and a mocked Gemini tool turn. Authorized live inference remains open. |
| rag | PARTIALLY IMPLEMENTED | Model-tagged embeddings and lexical handling of legacy vectors have fixture coverage. Hosted model access and a controlled reindex remain open. |
| ai-actions | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| ai-playground | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| whatsapp | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| whatsapp-voice | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| baileys | NOT IMPLEMENTED | Baseline evidence still applies. |
| instagram | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| messenger | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| email-channel | PARTIALLY IMPLEMENTED | Signed Resend receive events fetch provider content and atomically open a staff conversation for exactly one mapped workspace. The local fixture checked deduplication and retry after rollback. Hosted delivery and staff reply verification remain open. |
| sms-voice | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| pos | NOT IMPLEMENTED | Baseline evidence still applies. |
| mobile-session | BROKEN | Android requires a verified session and retains the scoped authenticated dashboard API. Hosted sign-in, switching and release signing still need verification. |
| mobile-offline | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| android-release | BLOCKED | The Android debug build passed. Release signing and distribution require owner access. |
| ios-release | BLOCKED | Baseline evidence still applies. |
| tasks | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| ai-fleet | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| post-visit | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| public-intake | NOT IMPLEMENTED | Baseline evidence still applies. |
| business-os | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| trial | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| admin-audit | UI ONLY | Baseline evidence still applies. |

[Original matrix](../audit/16-FEATURE-COMPLETION-MATRIX.md) · [Execution checkpoint](execution-state.json)
