# Feature verification matrix

The classifications refer to the selected release candidate. Local checks use synthetic data and loopback services. Provider reception, inference, payment and device workflows require separate authorized proof.

| # | Workflow | Classification | Evidence and remaining boundary |
|---|---|---|---|
| 1 | Account registration and authentication | Implemented but externally unverified | Disposable sign-in, rejected credentials, session containment and eight-character OTP/PQC fixtures passed. Hosted registration and email delivery open. |
| 2 | Workspace creation and onboarding | Implemented but externally unverified | Workspace selection, restored preference and incomplete onboarding route guards passed. Fresh hosted registration and complete onboarding remain open. |
| 3 | Team invitations and role enforcement | Verified locally | Seat race, signed invitation acceptance, workspace restoration and role fixtures. Actual invitation delivery open. |
| 4 | Business configuration and knowledge publication | Verified locally | Receptionist browser setup, scoped publication concurrency, rollback and retrieval on PostgreSQL TCP. |
| 5 | Inbound customer communication | Implemented but externally unverified | Website Chat, signed staff email fixtures and selected-workspace inbox isolation. Approved live inbound delivery open. |
| 6 | AI-generated grounded responses | Implemented but externally unverified | Eight synthetic industry checks and scoped context. Live Gemini and NVIDIA output quality open. |
| 7 | Human handoff | Verified locally | Integrated receptionist message, takeover and canonical quota-handoff notices. |
| 8 | CRM contact and lead management | Verified locally | Scoped CRM API and disposable dashboard fixtures. External prospect discovery requires separate approved provider testing. |
| 9 | Customer segmentation | Verified locally | CRM directory filter and scoped data fixture. |
| 10 | Appointment creation and rescheduling | Verified locally | Atomic booking, calendar readback, rejected write, retry and cancellation fixtures. |
| 11 | Calendar synchronization | Implemented but externally unverified | Provider-error paths and retry contracts. Google and Microsoft accounts open. |
| 12 | Task creation | Verified locally | Task fixtures, independent TCP scheduled follow-up and acknowledgement-loss recovery. |
| 13 | Automation workflows | Verified locally | Workflow creation/retry, activation, direct configuration, five-tab edit rejection and database revision fencing passed. |
| 14 | Durable follow-ups | Verified locally | Scheduled follow-up unclaimable before due; duplicate retains due time; independently recovered receipt and single resulting task. |
| 15 | Approval and rejection | Verified locally | Selected-workspace concurrency, encrypted restart, expiry and receipt reconciliation. Live external execution open. |
| 16 | Analytics | Verified locally | Scoped totals and dashboard fixture. |
| 17 | Subscription and entitlement enforcement | Implemented but externally unverified | Local Creem signed events, annual/monthly, trial, add-on, billing ownership and outage fixtures. Merchant settlement open. |
| 18 | Usage admission and accounting | Verified locally | Atomic admission, tenant rejection, durable event accounting and localized quota handoff. |
| 19 | GDPR export and erasure | Verified locally | Synthetic export/read failure, scoped erasure and special-category RLS fixture. |
| 20 | Mobile synchronization | Implemented but externally unverified | API registration, shared offline/session tests and isolated Android Debug build. Signed physical-device sync, FCM and iOS open. |

No workflow has a fresh live-integration result for this candidate. Public health checks describe the currently deployed revision.
