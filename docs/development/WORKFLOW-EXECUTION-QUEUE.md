# Approved product-outcome execution queue

The owner-approved direction is in [APPROVED-1.0-SCOPE](APPROVED-1.0-SCOPE.md). This queue replaces component-first ordering while retaining all 60 original workflow IDs and their unchanged acceptance criteria. Record local, fixture and hosted proof separately; do not award whole-workflow credit for a substep.

| Order | User-visible outcome | Original workflow IDs | Closure dependency |
|---|---|---|---|
| A1 | Owner signs in, configures workspace and services, invites staff; staff selects verified workspace | staff-auth, otp, recovery-auth, workspace-setup, team-invites, tenant-rbac, profile, admin | Isolated Auth/invite host for hosted closure |
| A2 | Staff works a workspace-owned customer, deal and task through durable readback | crm-leads, crm-deals, tasks, dashboard-home | Workspace role and tenant-safe database writes |
| A3 | Customer books a service that staff sees and can manage | calendar, public-booking, notifications, post-visit | Service/hours, conflict-safe reservation, confirmation channel |
| A4 | Web/email inquiry reaches unified inbox; AI or staff hands off and replies | widget, email-channel, inbox, inbox-ai, receptionist | Approved live channel; bounded AI provider for AI branch |
| B | WhatsApp flagship, then Instagram and Messenger each complete send/receive/receipt | whatsapp, instagram, messenger, provider-inference, rag, ai-actions | Meta approval/assets, authorized model credential |
| C | Owner sees plan, quota, invoice, workflows, reminders and reports that match durable events | subscriptions, usage-quotas, workflows, scheduler, sequences, analytics, orders, business-os, trial | Polar sandbox; hosted jobs/channel |
| D | Android staff manages inbox, CRM, calendar and operations securely; iOS stays buildable | mobile-session, mobile-offline, android-release, ios-release | Device, signing and macOS/Xcode for iOS |
| E | Google/Microsoft calendar writes reconcile with internal bookings | calendar-google, calendar-microsoft | OAuth apps/test tenants, token and webhook lifecycle |
| F | Platform operator can diagnose and act with audit trail; release gates pass | admin-audit, gdpr, guest-gates, public-site, search-metadata, public-availability and remaining original IDs | Isolated hosted verification and owner release authorization |

Defer advanced voice, AI fleet, lead finder, POS, inventory/ERP and unsupported deposit creation per approved scope; keep their original audit rows visible. Run focused tests per development change and comprehensive suites at product milestones. External blockers go to [OWNER-ACTION-REQUIRED](OWNER-ACTION-REQUIRED.md) while independent work continues.
