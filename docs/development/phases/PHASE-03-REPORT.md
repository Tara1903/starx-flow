# Phase 03 · Core workflow checkpoint

**PARTIALLY COMPLETE.** Team invite links route through signup, use a first-party pending-invite cookie and require a confirmed account. Membership and workspace selection survived a browser reload and an explicit switch. Setup launch saves receptionist configuration before marking setup complete.

A separate local fixture passed configuration, a public guest handoff, a staff appointment persisted through the reservation contract, and calendar readback. PostgreSQL independently passed conflict, retry and tenant tests. The browser test used a disposable Supabase HTTP fixture and deterministic assistant behavior. Real signup, delivery, context-grounded inference, staff operations and external calendar confirmation remain staging gates.

Public booking now uses the verified workspace's hours, time zone and service duration. The dedicated fixture passed browser service selection, conflict and tenant checks, UTC persistence and idempotent replay after a schedule change. Unit checks cover the daylight-saving gap and repeated hour. Ambiguous starts and slots spanning a clock change are omitted because the public request identifies a slot by local HH:MM.

[Staging journey](../STAGING-JOURNEY.md) · [Checkpoint](../execution-state.json)
