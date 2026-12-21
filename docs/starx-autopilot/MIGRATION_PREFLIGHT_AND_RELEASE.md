# StarX Autopilot — Migration Preflight & Safe Production Release Runbook (Phase 3)

## 1. Hosted Ledger Reconciliation (Verified Read-Only via `supabase db query --linked`)
- Hosted Supabase project: `iotuxpcqewdzvqzncpad`.
- Current hosted ledger count: **`66`** (Phase 2 baseline; `max_ver = 20261220090000`, `starx_command_v2_prompts_and_scheduling`).
- Current hosted `autopilot_*` tables: **`0`** (zero Phase 3 mutations applied to production).

## 2. Exact Allowlisted Additive Migrations (Category A — RLS ON, `service_role` Only)
Do **NOT** run blanket `supabase db push` (legacy `001`–`013` are un-ledgered). Apply ONLY these **three** exact files in order inside individual transactions upon explicit owner authorization:

| Order | Migration File | Tables Added | SHA-256 (Verified via `Get-FileHash`) |
| --- | --- | --- | --- |
| 1 | `supabase/migrations/20261221010000_starx_autopilot_v1_core.sql` | 15 (`autopilot_policies` w/ 2 seeded safe defaults, `autopilot_conversations`, `autopilot_messages`, `autopilot_objectives`, `autopilot_objective_observations`, `autopilot_plans`, `autopilot_executions`, `autopilot_execution_events`, `autopilot_approvals`, `autopilot_detection_policies`, `autopilot_detections`, `autopilot_recovery_records`, `autopilot_role_profiles`, `autopilot_budget_reservations`, `autopilot_usage_attribution`) | `D45189E0260E6110407AA82229B9D07DA796607D3DB829F4B75EED402C4F8E4E` |
| 2 | `supabase/migrations/20261221020000_starx_autopilot_v1_quotations_waitlist_impact.sql` | 3 (`autopilot_quotations`, `autopilot_waitlist_entries`, `autopilot_impact_events`) | `405EE132213DEE83C2E469962BFED173AA2D2FBBFD83EC72C6FD43B827B3F467` |
| 3 | `supabase/migrations/20261221030000_starx_autopilot_v1_fair_scheduler_and_controls.sql` | 3 (`autopilot_scheduler_state` w/ seeded `proactive_tick` cursor row, `autopilot_notifications`, `autopilot_budget_limits` w/ seeded `global_background` + `default_workspace_background` safe non-billable limits) | `D5691866FDF69C08B914E06018F7C3EBFCB9E318D0A8FC75C8D4C8E8F12EFE5F` |

- Total new tables: **21** (explicit `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT ALL TO service_role` on every table).
- Destructive statements (`DROP TABLE`, `TRUNCATE`, column drops): **0**.
- Total local repository migrations: **109** (hosted ledger currently **66** since Phase 2 `35af507`).
- Commercial billing defaults: All new metering tables record `billable_to_customer = false` by default (`global_background`: `10000` credits / `1000` investigations / `10` concurrent; `default_workspace_background`: `500` credits / `100` investigations / `5` concurrent) until explicitly changed by an owner-approved commercial policy.

## 3. Backup & Rollback Posture (₹0 Budget)
- Supabase Free Tier: `walg_enabled: true`, `pitr_enabled: false` (no paid backup upgrades permitted under ₹0 directive).
- Rollback strategy: Application code is strictly additive and fails closed/gracefully if migrations are absent; disabling Autopilot mutations platform-wide is instantaneous via `executive.autonomy_paused` or `autopilot_policies.emergency_paused = true`.

## 4. Release Sequence (After Explicit Owner Authorization)
1. Confirm owner approval of: (a) interim non-billable proactive commercial policy (preserving flat `1 credit/turn`), (b) applying `20261221010000`, `20261221020000`, and `20261221030000` to `iotuxpcqewdzvqzncpad`, (c) merging `feat/starx-autopilot-v1` → `main` for automated GitHub Actions release.
2. Re-verify all three file SHA-256 hashes immediately before applying.
3. Apply all three migrations in individual transactions and record them in `supabase_migrations.schema_migrations`.
4. Confirm hosted post-check: `TABLE_COUNT=21`, `RLS_MISSING=0`, `ANON_AUTH_GRANTS=0`, `SEEDED_POLICIES=2`, `SCHED_ROWS=1`, `BUDGET_ROWS=2`, `LEDGER_COUNT=69`.
5. Fast-forward/merge `feat/starx-autopilot-v1` into `main` and let GitHub Actions (`Vercel Production Release`) run full CI/CD gates and auto-promote.
6. Run live hosted unauth `401` smoke on `/api/autopilot/*` (16 endpoints) + `/api/command/autopilot`, authenticated founder browser spot-check on `/dashboard/autopilot` and `/command/autopilot`, and confirm live NVIDIA/Gemini SSE streaming + cron proactive tick execution.
