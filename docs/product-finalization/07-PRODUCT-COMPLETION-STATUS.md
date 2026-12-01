# Product completion status

**Snapshot:** checkpoint `1c541f0`, 1 December 2026. This product view does not rescore [the immutable baseline](../audit/16-FEATURE-COMPLETION-MATRIX.md) or [the checkpoint matrix](../development/FEATURE-COMPLETION-MATRIX.md). Original scoring remains **12/60 implemented**, **4/60 independently verified**, and **2/12 release gates passed**. The four verified rows prove narrow public access and metadata behavior, not the primary business journey.

## Product-oriented evidence model

For each workflow, separately record: code path implemented; end-to-end integration across identity, workspace, database and provider; focused local or fixture proof; authorized hosted proof; provider/account readiness; usable error/empty/retry UX; and production gate evidence. A fixture proves behavior against a controlled substitute only. Do not derive a numeric completion percentage from these axes until the original acceptance is met. A workflow can have substantial local progress and retain its original row status.

## All 60 closure reasons

“Original status” is unchanged. The closure reason is the outstanding acceptance work from the immutable inventory; for verified rows it describes the narrow criterion already met and any separate remaining polish. Current local additions live in the linked checkpoint matrix.

| ID / capability | Original status | Why the whole workflow is or is not closed | Primary evidence gap |
|---|---|---|---|
| `public-site` — Public product content and navigation | VERIFIED COMPLETE | No remaining work for this narrowly scoped access criterion | Narrow criterion verified |
| `search-metadata` — Canonical, robots and sitemap delivery | VERIFIED COMPLETE | Polish private-root directives and verify external indexing separately | Narrow criterion verified |
| `public-availability` — Public liveness and custom hostname | VERIFIED COMPLETE | Build separate dependency readiness and metrics | Narrow criterion verified |
| `guest-gates` — Signed-out web dashboard/admin gate | VERIFIED COMPLETE | Verify direct URLs and backend enforcement in role tests | Narrow criterion verified |
| `demo-form` — Demo request and CRM notification | IMPLEMENTED UNVERIFIED | Confirm successful one-time persistence and permissioned dispatch in staging | Independent end-to-end verification |
| `landing-contact` — Homepage module activation and chat booking examples | MOCK OR PLACEHOLDER | Label examples or wire action to a real approved flow | Real execution and persistence |
| `staff-auth` — Password registration/sign-in and session lifecycle | IMPLEMENTED UNVERIFIED | Verify hosted lifecycle, refresh, rate controls and revocation | Independent end-to-end verification |
| `otp` — Email OTP issue, verify and session | PARTIALLY IMPLEMENTED | Fail closed, commit atomic consume and verify provider and mobile contract | Integration and full acceptance |
| `recovery-auth` — Password recovery and OAuth login | PARTIALLY IMPLEMENTED | Implement password recovery and exercise expired/malformed callbacks in staging | Integration and full acceptance |
| `workspace-setup` — Create workspace and resume configuration | PARTIALLY IMPLEMENTED | Apply settings consistently, resolve profile/org and clarify trial/test state | Integration and full acceptance |
| `onboarding-test` — Channel onboarding smoke test | MOCK OR PLACEHOLDER | Replace with truthful simulation or observed send and delivery receipt | Real execution and persistence |
| `dashboard-home` — Workspace overview and counters | PARTIALLY IMPLEMENTED | Align empty and nonempty DTO contract, surface loading errors | Integration and full acceptance |
| `inbox` — Inbox triage, presence, reply and handoff | IMPLEMENTED UNVERIFIED | Verify concurrent threads, channel reply, resubscription and ownership | Independent end-to-end verification |
| `inbox-ai` — AI reply suggestions and summaries | IMPLEMENTED UNVERIFIED | Verify external inference operating costs and approval feedback | Independent end-to-end verification |
| `widget` — Embeddable public chat | BROKEN | Bind identity to verified context and validate cross-origin configuration | Blocking behavior or security |
| `crm-leads` — Contacts and lead intelligence | IMPLEMENTED UNVERIFIED | Exercise complete create/update/merge/rollback and mobile parity | Independent end-to-end verification |
| `crm-deals` — Deals and sales pipelines | IMPLEMENTED UNVERIFIED | Validate stage changes and forecasts on fresh tenant data | Independent end-to-end verification |
| `lead-finder` — Lead search, review, and import | PARTIALLY IMPLEMENTED | Demonstrate provider-backed lookup and duplicate/import policy | Integration and full acceptance |
| `sequences` — CRM sequences, enrollments and persisted runs | PARTIALLY IMPLEMENTED | Verify multi-step delivery, cancellation and idempotency | Integration and full acceptance |
| `calendar` — Staff calendar and appointment management | PARTIALLY IMPLEMENTED | Converge on validated booking API and explicit persisted state | Integration and full acceptance |
| `public-booking` — Customer booking, reschedule and cancel | PARTIALLY IMPLEMENTED | Route all writers through atomic conflict and tenant checks | Integration and full acceptance |
| `calendar-google` — Google Calendar connect, sync, disconnect | PARTIALLY IMPLEMENTED | Verify token refresh and bidirectional state in sandbox | Integration and full acceptance |
| `calendar-microsoft` — Microsoft Outlook connect and sync | PARTIALLY IMPLEMENTED | Verify subscription lifecycle and reconnect | Integration and full acceptance |
| `orders` — Orders, fulfillment and inventory lookup | PARTIALLY IMPLEMENTED | Validate lifecycle and clear unavailable inventory responses | Integration and full acceptance |
| `booking-payments` — Public payment link and booking deposit | BROKEN | Provider-backed idempotent settlement for bookings and orders | Blocking behavior or security |
| `subscriptions` — Subscription checkout, portal and Polar normalization | PARTIALLY IMPLEMENTED | Run staging checkout, cancel, reactivation, duplicate events and metering reconciliation | Integration and full acceptance |
| `usage-quotas` — Usage and plan limit enforcement | PARTIALLY IMPLEMENTED | Define atomic idempotent meters, plan-window and retry rules | Integration and full acceptance |
| `team-invites` — Invite staff and accept into the correct organization | PARTIALLY IMPLEMENTED | Complete invite link-to-membership journey and expiry handling | Integration and full acceptance |
| `tenant-rbac` — Tenant roles and operator scope | BROKEN | Bind auth and resource rows to one tenant, review policies and scheduled writes | Blocking behavior or security |
| `admin` — Platform operations, clients, leads and support | PARTIALLY IMPLEMENTED | Verify admin identity source, audit logging and privileged action trace | Integration and full acceptance |
| `profile` — Profile, business settings and preferences | IMPLEMENTED UNVERIFIED | Confirm writes, failure states and device parity | Independent end-to-end verification |
| `gdpr` — Data export and account erasure | BROKEN | Align request contract and orchestrate consistent deletion/export | Blocking behavior or security |
| `analytics` — Business analytics and telemetry consent | PARTIALLY IMPLEMENTED | Prove metric definitions and gate optional telemetry | Integration and full acceptance |
| `notifications` — Cross-device delivery and notification preferences | PARTIALLY IMPLEMENTED | Connect lifecycle-safe registration and a measured delivery sender | Integration and full acceptance |
| `workflows` — Create, enable and execute automation | PARTIALLY IMPLEMENTED | Verify triggers, effects, version conflicts and idempotency | Integration and full acceptance |
| `scheduler` — Leased jobs, retry, and background delivery | BROKEN | Separate tenant/global runners and atomic leasing, centralize scheduler | Blocking behavior or security |
| `receptionist` — AI receptionist tenant settings and inbound orchestration | PARTIALLY IMPLEMENTED | Verify safe scoped provider execution, failure and human fallback | Integration and full acceptance |
| `provider-inference` — Gemini/NVIDIA inference and fallback | PARTIALLY IMPLEMENTED | Run approved staging inference, quotas and safe fallback | Integration and full acceptance |
| `rag` — Knowledge files, retrieval and embeddings | PARTIALLY IMPLEMENTED | Validate supported files, isolation, provider deletion and embedding lifecycle | Integration and full acceptance |
| `ai-actions` — AI tools for booking, orders and handoff | PARTIALLY IMPLEMENTED | Bound tool permissions and require evidence for consequential actions | Integration and full acceptance |
| `ai-playground` — Workflow sandbox and voice simulation | IMPLEMENTED UNVERIFIED | Validate provider failure handling and clearly communicate simulation | Independent end-to-end verification |
| `whatsapp` — WhatsApp Cloud connection, webhooks and replies | PARTIALLY IMPLEMENTED | Confirm signed inbound, correct routing, delivery and reconnect in sandbox | Integration and full acceptance |
| `whatsapp-voice` — WhatsApp voice notes and direct calling | PARTIALLY IMPLEMENTED | Verify transcription and communicate call scope separately | Integration and full acceptance |
| `baileys` — WhatsApp Web linked-device background service | NOT IMPLEMENTED | Remove stale journey or supply approved separate implementation and operation model | Implementation |
| `instagram` — Instagram business messaging | PARTIALLY IMPLEMENTED | Test approval, reconnect, signatures and scoped send in sandbox | Integration and full acceptance |
| `messenger` — Facebook Messenger inbound and outbound | PARTIALLY IMPLEMENTED | Verify page ownership and active route binding | Integration and full acceptance |
| `email-channel` — Resend inbound, outbound and receipt treatment | PARTIALLY IMPLEMENTED | Verify signatures, disposition, dedup, opt-out and delivery metrics | Integration and full acceptance |
| `sms-voice` — SMS setup and Twilio calls | PARTIALLY IMPLEMENTED | Choose supported feature scope, validate actual connectivity before success | Integration and full acceptance |
| `pos` — Square/Clover production connection | NOT IMPLEMENTED | Correct claims and prioritize by target customer evidence | Implementation |
| `mobile-session` — Mobile login, renewal and account switching | BROKEN | Use server-verifiable sessions, reset account state and isolate cached records | Blocking behavior or security |
| `mobile-offline` — Offline cache and reconciled optimistic writes | PARTIALLY IMPLEMENTED | Add durable queue with pending/rejected UX and user-scoped caches | Integration and full acceptance |
| `android-release` — Installable and signed Android release | BLOCKED | Build from fresh checkout, verify install and instrumentation tests, release signing | External or release prerequisite |
| `ios-release` — Buildable and distributable iOS release | BLOCKED | Use macOS CI, device signing and TestFlight checks | External or release prerequisite |
| `tasks` — Task list, priority, dates and status | PARTIALLY IMPLEMENTED | Expose real persistence state and verify owner-scoped updates | Integration and full acceptance |
| `ai-fleet` — Agent roster, activation and configuration | PARTIALLY IMPLEMENTED | Bind activation to runtime behavior and remove synthetic defaults | Integration and full acceptance |
| `post-visit` — Reminders, no-show recovery and review requests | PARTIALLY IMPLEMENTED | Verify accepted consent, completed appointment triggers and provider delivery | Integration and full acceptance |
| `public-intake` — Digital waiver and health intake submission | NOT IMPLEMENTED | Remove unsupported claim or define scoped secure intake after core release | Implementation |
| `business-os` — Business operations overview and recovery actions | PARTIALLY IMPLEMENTED | Verify operations reflect actual persisted outcomes and source availability | Integration and full acceptance |
| `trial` — Signup through selected plan and trial | PARTIALLY IMPLEMENTED | Connect or qualify checkout/trial semantics and published plan names | Integration and full acceptance |
| `admin-audit` — Operator audit-log control and review | UI ONLY | Connect to a real control/read path or remove inert control and preserve mandatory audit policy | Backend/product integration |

## Why the score has not moved

The unchanged 12/60 and 4/60 reflect the baseline's **whole-workflow, equal-weight rule**. Local improvements to booking transactions, quotas, invitation identity, CRM writes, email fixtures, queue leases and mobile DTOs close important substeps but do not satisfy hosted identity/channel/provider/delivery/readback acceptance for their full rows. Several rows are broad (for example `receptionist`, `subscriptions`, `mobile-session`) and cannot earn fractional credit. There are also real missing implementations (`public-intake`, `pos`, `baileys`), broken paths (`widget`, `tenant-rbac`, `gdpr`, `scheduler`, `booking-payments`, `mobile-session`) and blocked signed mobile releases. The cause is a mix of unfinished product integration, external readiness, UX/retry gaps and unverified infrastructure; it is not solely a test-count issue.

## Release gate disposition

The [12-gate ledger](../development/RELEASE-GATES.md) still shows only public liveness and a clean web build/static checks as passed. CI/deploy, signed-in tenant journey, isolation, booking plus authoritative settlement, approved live channel, live AI/jobs, native migration recovery, deployed security, signed mobile and operations/accessibility/scale each need their specified evidence. A future product-scope choice may change what a gate tests, but never silently change its denominator or mark it passed. [Owner actions](../development/OWNER-ACTION-REQUIRED.md) identify external inputs.
