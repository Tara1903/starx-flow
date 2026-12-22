---
name: starx-crm-appointments
description: Query and update StarX Flow CRM leads, quotations, follow-up tasks, and conflict-protected appointments safely via Connect tools.
---
1. Start with `get_pipeline_summary` or `list_leads` (minimal projections only).
2. Before creating a booking, always run `check_availability` to respect `btree_gist` conflict rules and synced calendar windows.
3. Pass explicit `idempotencyKey` values on `create_lead`, `create_appointment`, and `create_quotation_draft`.
4. Never fabricate customer approval for `cancel_appointment`; link the user to `https://starx-flow.runs-on.dev/dashboard/connect` or `list_pending_approvals`.
