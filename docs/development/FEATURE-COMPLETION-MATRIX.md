# Feature completion matrix

Scope retains all 60 audited workflows. The classification column stays at the audited value until the full workflow acceptance criteria can be rerun. Local component evidence appears in the right column.

| ID | Audited classification | Current checkpoint evidence |
|---|---|---|
| public-site | VERIFIED COMPLETE | Baseline evidence still applies. |
| search-metadata | VERIFIED COMPLETE | Baseline evidence still applies. |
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
| inbox | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| inbox-ai | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| widget | BROKEN | Baseline evidence still applies. |
| crm-leads | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| crm-deals | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| lead-finder | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| sequences | PARTIALLY IMPLEMENTED | The worker records delivery outcomes under its active lease. A retryable dispatch failure keeps the enrollment active, and a durable terminal failure pauses it. Hosted delivery and sequence advancement remain open. |
| calendar | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| public-booking | PARTIALLY IMPLEMENTED | Public, staff, AI and Android create paths share a durable workspace reservation. Public slot selection respects workspace hours, time zone and service duration. Local tests cover overlap, tenant scoping, clock changes and retry. Hosted calendar sync and live confirmations remain open. |
| calendar-google | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| calendar-microsoft | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| orders | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| booking-payments | BROKEN | Creation and confirmation are withdrawn. Existing links expose status-independent read-only summaries. A compatible tenant merchant and settlement sandbox are required. |
| subscriptions | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| usage-quotas | PARTIALLY IMPLEMENTED | Monthly reads scope complete totals to the verified workspace. Keyed writes deduplicate in PostgreSQL and report storage failure. Atomic quota consumption across concurrent requests remains open. |
| team-invites | PARTIALLY IMPLEMENTED | Reserve a seat against the configured workspace plan, receive a link into a first-party invite cookie, accept with confirmed identity and verify workspace selection on reload. Live provider email, new account confirmation and OAuth are open. |
| tenant-rbac | BROKEN | Baseline evidence still applies. |
| admin | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| profile | IMPLEMENTED UNVERIFIED | Baseline evidence still applies. |
| gdpr | BROKEN | Baseline evidence still applies. |
| analytics | PARTIALLY IMPLEMENTED | Workspace reports use verified workspace attribution. Upcoming bookings and active sequence counts use exact database counts. Legacy personal workflows, tasks and execution logs stay in personal reporting until they gain workspace ownership. |
| notifications | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| workflows | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| scheduler | BROKEN | Baseline evidence still applies. |
| receptionist | PARTIALLY IMPLEMENTED | Public intake resolves the owner and fails if the incoming prompt cannot persist. Live inference, provider delivery, and staff handoff remain open. |
| provider-inference | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| rag | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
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
| mobile-session | BROKEN | Baseline evidence still applies. |
| mobile-offline | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| android-release | BLOCKED | Baseline evidence still applies. |
| ios-release | BLOCKED | Baseline evidence still applies. |
| tasks | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| ai-fleet | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| post-visit | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| public-intake | NOT IMPLEMENTED | Baseline evidence still applies. |
| business-os | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| trial | PARTIALLY IMPLEMENTED | Baseline evidence still applies. |
| admin-audit | UI ONLY | Baseline evidence still applies. |

[Original matrix](../audit/16-FEATURE-COMPLETION-MATRIX.md) · [Execution checkpoint](execution-state.json)
