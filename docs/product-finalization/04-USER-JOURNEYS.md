# Complete real-world journeys

The following are **intended** experiences. “Gap” names the current missing link; no journey is claimed as hosted complete. Each step must use the same verified workspace and durable records. [Feature IDs](02-COMPLETE-FEATURE-CATALOGUE.md) · [Staging test contract](../development/STAGING-JOURNEY.md).

## 1. New business owner

1. Visit truthful site/pricing, register and confirm identity; select or create a workspace. **Gap:** hosted signup, recovery and workspace switching proof.
2. Enter business profile, time zone, hours, service catalogue, staff availability and booking rules. **Gap:** full configuration-to-public-booking readback, exceptions and edits.
3. Invite staff by verified email; staff accept under their own identity and appear only in the intended workspace. **Gap:** live invitation delivery, new-account confirmation/OAuth and role matrix.
4. Connect one approved channel and send a controlled customer test. **Gap:** widget audited broken; Resend hosted send/receive and Meta approvals not proven.
5. Supply receptionist knowledge/instructions and allowed actions; test escalation. **Gap:** live model execution and retrieval quality, first-party onboarding test currently mock.
6. Publish; view a real inquiry, AI/human handoff, customer record, booking, confirmation and usage. **Gap:** no hosted full chain and no provider-backed subscription settlement.

**Acceptance:** on a fresh isolated staging tenant, complete all steps without operator database edits or simulated provider receipts; reload and verify identities, history and entitlement. Preserve failure evidence.

## 2. Existing business owner

1. Sign in, switch verified workspace, inspect pending messages, bookings, tasks and failures.
2. Assign or answer a conversation, update customer/deal, change availability, review automation and retry failures safely.
3. Review consented follow-up, analytics, usage, plan, billing history and team permissions.

**Gaps:** hosted cross-module readback, complete role enforcement, scheduler dispatch, authoritative invoices/plan changes, admin controls and privacy lifecycle. **Acceptance:** two-workspace tests prove no cross-tenant data or plan leakage; reports reconcile with source records.

## 3. Staff member

1. Receive invitation, confirm own account, land in assigned workspace with least privilege.
2. Receive a customer inquiry with channel and delivery state, take control from AI, respond, attach notes and assign follow-up.
3. View available slots, create or modify appointment, confirm customer notification, recover after reload and optionally use mobile.

**Gaps:** hosted staff invitation and real send, complete booking modification/confirmation, mobile real session and notification. **Acceptance:** staff cannot use owner/billing/admin actions; messages and booking remain visible to owner and permitted staff.

## 4. Customer

1. Discover business through chosen channel; consent or opt out as appropriate; ask about service, price and availability.
2. Receive grounded AI answer or visibly queued human help; choose service/staff/slot and submit booking.
3. Receive genuine confirmation, manage change/cancellation under policy, then receive only consented reminder/follow-up.

**Gaps:** approved hosted channel, live AI, public widget, delivery receipt, modification/cancellation and reminder delivery. **Acceptance:** channel receipt, CRM identity, durable appointment and outbound receipt agree; duplicate webhooks and overlapping bookings do not duplicate or overbook.

## 5. Platform administrator

1. Authenticate with separate privileged role, inspect tenant and webhook/job health without exposing secrets or unrelated customer content.
2. Diagnose failures with immutable audit events; assist account/billing issue through bounded, logged action.
3. Review plan/provider events, incident alerts, recovery runbook and deletion/export requests.

**Gaps:** admin mutation audit coverage, hosted authorization, incident drill, privacy completion and authoritative provider correlation. **Acceptance:** privileged action is authorized, attributable and reversible where applicable; ordinary staff cannot reach the tool.

## Cross-journey release proof

The first end-to-end proof should connect journeys 1, 3 and 4 with one synthetic tenant, customer and staff account, then use journey 2 to inspect persistence and journey 5 to inspect failure/receipt evidence. A self-contained local fixture is a development milestone, not the hosted release proof.
