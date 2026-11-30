# Phase 06 report

**PARTIALLY COMPLETE.** The current workspace controls booking, conversation and usage reads. Monthly usage aggregation runs inside PostgreSQL with UTC month boundaries and separates workspace and personal history. The fixture returned complete totals across 6,200 chat events and excluded a sibling workspace belonging to the same staff member. Usage retrieval errors are visible in settings and in the guest chat endpoint.

The usage ledger records service-owned events once per workspace, metric and idempotency key when an operation supplies a key. Existing background attribution resolves the workspace owner. A failed write returns a failure and leaves the ledger unchanged. Database replay and invalid scope were covered in local PostgreSQL. Guest chat consumes one monthly allowance atomically before processing. An admitted request counts even when processing fails downstream. Other consumable quotas and historical records remain open.

Team invitations reserve a seat for the current workspace plan. The database counts current members and unexpired pending invitations together, serializes invitation creation and validates administrator membership. Tests cover the last seat, expiry and separate workspaces. Bringing organization plans into reconciliation with Polar subscription lifecycle changes is separate.

Workspace analytics reads only rows associated with the verified workspace and distinguishes a failed database query from a genuine zero. Appointment and sequence counts use the database and appointments are filtered to future starts. Personal workflows, tasks and execution logs have no workspace attribution and remain available only in personal reporting. Trace and revenue aggregates still need scale and currency checks.

The guest-chat route and AI orchestration now record chat, AI requests and AI conversations under the same workspace. A loopback fixture verified all three ledger writes with a deterministic assistant result.
