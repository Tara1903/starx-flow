# External reconciliation report

- Approved replies reserve a stable action-linked Inbox message. The dispatcher stores the provider reference in the service-only ledger before message projection. Existing message/webhook status can settle one matching uncertain action using both the workspace and trusted provider reference. The governed operation disables generic delivery retry.
- Booking approvals use the existing atomic workspace reservation request key. Reconciliation resolves a lost StarX booking receipt from the committed local appointment. This verifies the local booking and does not certify a remote Google or Microsoft calendar projection.
- The outbox follow-up task and its execution receipt commit in one PostgreSQL transaction. Replays cannot create another task with the same reserved action.
- In the absence of trustworthy confirmation, the action stays uncertain. Administrators can record a scoped, auditable resolution with a reference. SQL fences duplicate operator or worker settlement. No provider call occurs during reconciliation.
- Automatic operation matching for calendar rescheduling and provider-specific reconciliation beyond persisted receipts remains open. For providers that accept a request without returning a correlatable reference, operator reconciliation remains necessary.

The worker's 15-minute deadline marks abandoned dispatch reservations uncertain on a later sweep. The existing daily cron schedule controls when that sweep occurs. [Standalone database tests](evidence/postgres-replay-and-approvals.txt)
