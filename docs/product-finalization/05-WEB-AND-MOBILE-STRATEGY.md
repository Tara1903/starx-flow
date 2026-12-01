# Web and mobile responsibilities

**Proposed decision:** keep the web console as the full configuration and management surface; make Kotlin Multiplatform mobile a secure daily-operations companion. This limits duplicated setup and billing UX while giving staff useful on-the-go control. The owner must approve the supported platforms and mobile launch bar in [08](08-OWNER-DECISIONS.md).

| Job | Web responsibility | Mobile responsibility for proposed 1.0 |
|---|---|---|
| Account/workspace | Signup, recovery, invite administration, workspace settings, roles | Verified sign-in, selected-workspace switch and role-aware access |
| Channel and AI setup | Provider connections, knowledge, instructions, allowed tools, preview | View status, pause/escalate assistant, quick handoff where authorized |
| Inbox and CRM | Full conversation, assignment, customer record, notes, deal/follow-up management | Assigned inbox, reply/handoff, customer lookup and quick notes/tasks |
| Scheduling | Service/hours/rules, full calendar, change/cancel policies, external sync | Staff calendar, booking read/create/change permitted by role |
| Automation/analytics | Builder, run history, detailed reporting | Alerts and concise actionable status, not a duplicate builder |
| Commercial/admin | Plans, invoices, entitlements, usage, staff and platform tools | Read-only plan/usage signal if needed; no platform admin flow by default |

**Shared contract:** both clients use the same authenticated server-side workspace and role checks, durable IDs, booking transaction, quotas and conversation state. Selected-workspace changes invalidate or partition cached mobile data. The app must never show fabricated dashboard counts or treat a locally queued send as provider delivery.

**Mobile-specific needs:** secure token storage and logout/revocation; explicit offline state and idempotent queued actions only where safe; system notifications with tenant-aware deep links; responsive accessibility and device time-zone handling. Persistent background connectivity is not needed for the core job: server webhooks and jobs own delivery, while the device can refresh or use platform push. Android's [WorkManager guidance](https://developer.android.com/develop/background-work/background-tasks/persistent) supports bounded background work rather than a permanent app connection.

**Evidence today:** Android debug compilation and workspace-scoped DTO improvements exist; hosted sign-in and switching, real-device notifications, offline recovery, signed distribution and iOS/macOS build remain open. [Mobile audit](../audit/06-MOBILE-APPLICATION-AUDIT.md) · [current matrix](../development/FEATURE-COMPLETION-MATRIX.md). A signed Android/iOS release must follow the appropriate [release gates](../development/RELEASE-GATES.md); Android uses the wrapper under `mobile/`, iOS requires macOS/Xcode.
