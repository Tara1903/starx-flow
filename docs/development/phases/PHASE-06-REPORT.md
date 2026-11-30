# Phase 06 report

**PARTIALLY COMPLETE.** The current workspace controls booking, conversation and usage reads. Monthly usage aggregation runs inside PostgreSQL with UTC month boundaries and separates workspace and personal history. The fixture returned complete totals across 6,200 chat events and excluded a sibling workspace belonging to the same staff member. Usage retrieval errors are visible in settings and in the guest chat endpoint.

The usage ledger records service-owned events once per workspace, metric and idempotency key when an operation supplies a key. Existing background attribution resolves the workspace owner. A failed write returns a failure and leaves the ledger unchanged. Cross-worker replay and invalid scope were covered in local PostgreSQL. Reservation of consumable quotas before parallel operations and handling of historical writes remain open.

Team invitations reserve a seat for the current workspace plan. The database counts current members and unexpired pending invitations together, serializes invitation creation and validates administrator membership. Tests cover the last seat, expiry and separate workspaces. Bringing organization plans into reconciliation with Polar subscription lifecycle changes is separate.
