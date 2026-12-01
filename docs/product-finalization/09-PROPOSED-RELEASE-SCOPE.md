# Proposed StarX Flow 1.0 scope

> Historical proposal. The owner's [approved 1.0 direction](../development/APPROVED-1.0-SCOPE.md) includes broader CRM, automation, channels, calendars and Android operations.

**Proposal for owner review only.** The [catalogue](02-COMPLETE-FEATURE-CATALOGUE.md) keeps every audited and proposed feature visible. Release inclusion depends on [owner decisions](08-OWNER-DECISIONS.md) and the unchanged [12 gates](../development/RELEASE-GATES.md).

## Essential to a credible 1.0

- Verified account/workspace creation, staff invitation and role enforcement; usable owner configuration for business identity, services, time zone, hours and staff.
- One genuine approved inbound/outbound channel (proposed website chat plus email), unified inbox, durable history, delivery/failure state, assignment and AI-to-human control.
- One authorized, bounded AI receptionist that uses business knowledge, answers or escalates, and performs only verified booking actions. A no-provider or quota-exhausted case hands off honestly.
- Customer identity/CRM record, availability, conflict-safe booking, confirmation, staff readback, change/cancellation policy and consent-aware basic reminder/follow-up.
- Core dashboard, tasks/failure visibility, tenant-safe subscription ownership, truthful entitlements/usage and upgrade/cancel behavior if paid plans launch.
- Isolated staging, hosted end-to-end proof, tenancy/security, recoverable jobs/migrations and support diagnostics sufficient for the unchanged release gates.

## Important within 1.0 if core journey is stable

Deal pipeline, richer analytics, full OTP/recovery, notification polish, auditable admin support, service/customer history, staff mobile companion and narrow automation builder. These should be scheduled behind the first complete journey and must not be silently advertised before acceptance.

## Conditional on owner choice and provider readiness

WhatsApp, Instagram and Messenger are separate channels; Google and Microsoft calendar sync are separate connectors; tenant customer deposits require a distinct merchant model; Android/iOS distribution requires signing access. If chosen for launch, their related gates and hosted acceptance become release blockers. Deferral is a scope decision, not a claim that their current workflows are complete.

## Proposed later releases

Lead finder, AI fleet, WhatsApp voice, SMS/voice, POS, generalized business OS and advanced outreach. Baileys has no implementation and should not be a production dependency without an explicit policy/support decision. The mock onboarding test should be replaced by an honest real test path, not retained as a claimed feature. Public intake forms and broad order management need a demonstrated customer job before 1.0 inclusion.

## 1.0 acceptance

An isolated staging business and two authorized staff identities complete the [owner, staff and customer journey](04-USER-JOURNEYS.md), including duplicate/conflicting message and booking attempts, reload/readback, provider receipt correlation, workspace switch isolation, quota/role denial, failure recovery and truthful UI. A provider fixture is useful development evidence, but cannot satisfy the hosted part. All 12 original release gate definitions remain traceable and no denominator changes. [Completion status](07-PRODUCT-COMPLETION-STATUS.md).
