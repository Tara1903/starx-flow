# StarX Autopilot — Migration Preflight & Safe Production Release Runbook (Phase 3)

## 1. Exact Allowlisted Additive Migrations (Category A — RLS ON, `service_role` Only)
Do **NOT** run blanket `supabase db push` (legacy `001`–`013` are un-ledgered). Apply ONLY these two exact files in order inside individual transactions upon owner authorization:

| Order | Migration File | Tables Added | SHA-256 (Verified Post-Edit) |
| --- | --- | --- | --- |
| 1 | `supabase/migrations/20261221010000_starx_autopilot_v1_core.sql` | 15 (`autopilot_policies` w/ 2 seeded safe defaults, `autopilot_conversations`, `autopilot_messages`, `autopilot_objectives`, `autopilot_objective_observations`, `autopilot_plans`, `autopilot_executions`, `autopilot_execution_events`, `autopilot_approvals`, `autopilot_detection_policies`, `autopilot_detections`, `autopilot_recovery_records`, `autopilot_role_profiles`, `autopilot_budget_reservations`, `autopilot_usage_attribution`) | `D45189E0260E6110407AA82229B9D07DA796607D3DB829F4B75EED402C4F8E4E` |
| 2 | `supabase/migrations/20261221020000_starx_autopilot_v1_quotations_waitlist_impact.sql` | 3 (`autopilot_quotations`, `autopilot_waitlist_entries`, `autopilot_impact_events`) | `405EE132213DEE83C2E469962BFED173AA2D2FBBFD83EC72C6FD43B827B3F467` |

- Total new tables: **18** (explicit `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT ALL TO service_role` on every table).
- Destructive statements (`DROP TABLE`, `TRUNCATE`, column drops): **0**.
- Total local repository migrations: **108** (hosted ledger currently **66** since Phase 2 `35af507`).
- Commercial billing defaults: All new metering tables record `billable_to_customer = false` by default unless explicitly enabled by an owner-approved commercial policy.

## 2. Backup & Rollback Posture (₹0 Budget)
- Supabase Free Tier: `walg_enabled: true`, `pitr_enabled: false` (no paid backup upgrades permitted under ₹0 directive).
- Rollback strategy: Application code is strictly additive and fails closed/gracefully if migrations are absent; disabling Autopilot mutations platform-wide is instantaneous via `executive.autonomy_paused` or `autopilot_policies.emergency_paused = true`.

## 3. Release Sequence (After Explicit Owner Authorization)
1. Confirm owner approval of: (a) proactive commercial policy (currently non-billable metering preserving flat `1 credit/turn`), (b) applying `20261221010000`–`20261221020000` to `iotuxpcqewdzvqzncpad`, (c) merging `feat/starx-autopilot-v1` → `main` for automated GitHub Actions release.
2. Re-verify file SHA-256 hashes immediately before applying.
3. Apply both migrations in individual transactions and record them in `supabase_migrations.schema_migrations`.
4. Confirm hosted post-check: `TABLE_COUNT=18`, `RLS_MISSING=0`, `ANON_AUTH_GRANTS=0`, `SEEDED_POLICIES=2`, `LEDGER_COUNT=68`.
5. Fast-forward/merge `feat/starx-autopilot-v1` into `main` and let GitHub Actions (`Vercel Production Release`) run full CI/CD gates and auto-promote.
6. Run live hosted unauth `401` smoke on `/api/autopilot/*` + `/api/command/autopilot`, authenticated browser smoke on `/dashboard/autopilot` and `/command/autopilot`, and confirm `executive_autonomy_paused` toggle behavior.
