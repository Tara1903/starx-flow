# Dependency-aware workflow execution queue

This queue uses the original 60 IDs and keeps the original acceptance criteria. A local component fix does not close a workflow that still needs hosted proof.

| Order | Workflow IDs | Dependency and next closure check |
|---|---|---|
| 1 | subscriptions, usage-quotas, team-invites | Bind signed provider events to the selected owner workspace; enforce each producer quota atomically; prove plan, seat and event order behavior. Hosted sandbox settlement remains an owner gate. |
| 2 | crm-leads, crm-deals, calendar, public-booking | Finish workspace CRUD, atomic related writes and conflict-safe reservations; run one persisted staff and public readback. |
| 3 | email-channel, inbox, inbox-ai, notifications | Finish durable staff reply and provider receipts, then run a signed inbound through human handoff. Hosted Resend sender and receiving webhook remain an owner gate. |
| 4 | sequences, workflows, scheduler, tasks, post-visit | Use durable message and booking records for lease-fenced dispatch, retry and completion readback. |
| 5 | admin, tenant-rbac, admin-audit, analytics, dashboard-home, business-os | Scope every read and write to verified workspace ownership; remove unsupported success states. |
| 6 | receptionist, provider-inference, rag, ai-actions, ai-playground | Apply AI admission before execution, bound tools and provider failure handling; run an approved cost-bounded live probe when a dedicated credential is supplied. |
| 7 | whatsapp, whatsapp-voice, instagram, messenger, sms-voice, calendar-google, calendar-microsoft | Finish signed provider exchange and receipts per channel. Hosted provider accounts are external gates. |
| 8 | mobile-session, mobile-offline, android-release, ios-release | Match verified web workflows on Android; test with wrapper. iOS build and signing require macOS/Xcode. |
| 9 | remaining original IDs | Close each against the immutable matrix, then run full web gates, 12 release gates and authentic competition evidence at a major milestone. |

Current independent lanes: billing and usage; CRM and scheduling; email communication; Kotlin Multiplatform parity. The authoritative classifications remain in [the feature matrix](FEATURE-COMPLETION-MATRIX.md).
