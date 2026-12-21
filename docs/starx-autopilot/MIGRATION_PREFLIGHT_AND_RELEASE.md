# StarX Autopilot — Migration Preflight & Safe Production Release Runbook (Phase 3)

## 1. Hosted Ledger Reconciliation (Verified Read-Only via `supabase db query --linked`)
- Hosted Supabase project: `iotuxpcqewdzvqzncpad`.
- Current hosted ledger count: **`66`** (Phase 2 baseline; `max_ver = 20261220090000`, `starx_command_v2_prompts_and_scheduling`).
- Current hosted `autopilot_*` tables: **`0`** (zero Phase 3 mutations applied to production).

## 2. Exact Allowlisted Additive Migrations (Category A — RLS ON, `service_role` Only)
Do **NOT** run blanket `supabase db push` (legacy `001`–`013` are un-ledgered). Apply ONLY these **four** exact files in order inside individual transactions upon explicit owner authorization:

| Order | Migration File | Objects Added | SHA-256 (Verified via `Get-FileHash`) |
| --- | --- | --- | --- |
| 1 | `supabase/migrations/20261221010000_starx_autopilot_v1_core.sql` | 15 tables + 2 seeded safe default policies (`UNCHANGED`) | `D45189E0260E6110407AA82229B9D07DA796607D3DB829F4B75EED402C4F8E4E` |
| 2 | `supabase/migrations/20261221020000_starx_autopilot_v1_quotations_waitlist_impact.sql` | 3 tables (`UNCHANGED`) | `405EE132213DEE83C2E469962BFED173AA2D2FBBFD83EC72C6FD43B827B3F467` |
| 3 | `supabase/migrations/20261221030000_starx_autopilot_v1_fair_scheduler_and_controls.sql` | 3 tables + `proactive_tick` cursor + 2 non-billable limits (`UNCHANGED`) | `D5691866FDF69C08B914E06018F7C3EBFCB9E318D0A8FC75C8D4C8E8F12EFE5F` |
| 4 | `supabase/migrations/20261221040000_starx_autopilot_v1_atomic_investigation_caps.sql` | 2 tables (`autopilot_investigation_counters`, `autopilot_investigation_events`) + 2 cols on `autopilot_budget_limits` (`monthly_provider_requests`, `monthly_provider_tokens`) + 4 `service_role`-only `SECURITY DEFINER` RPCs (`SET search_path = ''`) | `9C69DC7C2A962A867051985E4B68B3874A6A80553CA8B3DC1170C564E4FA35FE` |

- Total new tables: **23** (explicit `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT ALL TO service_role` on every table and RPC).
- Destructive statements (`DROP TABLE`, `TRUNCATE`, column drops): **0**.
- Total local repository migrations: **110** (hosted ledger currently **66**, `max_ver = 20261220090000`, `0` `autopilot_*` tables).
- Commercial billing defaults (founder-approved interim policy): `billable_proactive_enabled = false`, flat `1 credit/turn` interactive billing preserved (`global_background`: `10000` credits / `1000` investigations / `20000` provider requests / `20000000` tokens / `10` concurrent; `default_workspace_background`: `500` credits / `100` investigations / `2000` provider requests / `2000000` tokens / `5` concurrent).

## 3. Backup & Rollback Posture (₹0 Budget)
- Supabase Free Tier: `walg_enabled: true`, `pitr_enabled: false` (no paid backup upgrades permitted under ₹0 directive).
- Rollback strategy: Application code is strictly additive and fails closed/gracefully if migrations are absent; disabling Autopilot mutations platform-wide is instantaneous via `executive.autonomy_paused` or `autopilot_policies.emergency_paused = true`.

## 4. Release Sequence (After Explicit Owner Authorization)
1. Confirm owner authorization to apply exact allowlisted migrations `20261221010000`, `20261221020000`, `20261221030000`, and `20261221040000` to `iotuxpcqewdzvqzncpad` and merge `feat/starx-autopilot-v1` → `main` for automated GitHub Actions release. (Interim non-billable metering policy approved in Decision 1.)
2. Re-verify all four file SHA-256 hashes immediately before applying.
3. Apply all four migrations in individual transactions and record them in `supabase_migrations.schema_migrations`.
4. Confirm hosted post-check: `TABLE_COUNT=23`, `RLS_MISSING=0`, `ANON_AUTH_GRANTS=0`, `ANON_RPC_GRANTS=0`, `SEEDED_POLICIES=2`, `SCHED_ROWS=1`, `BUDGET_ROWS=2`, `LEDGER_COUNT=70`.
5. Fast-forward/merge `feat/starx-autopilot-v1` into `main` and let GitHub Actions (`Vercel Production Release`) run full CI/CD gates and auto-promote.
6. Run the 20-item hosted synthetic acceptance suite (including live NVIDIA Lightning + Gemini fallback + SSE streaming + `/api/cron/process-jobs` health + cleanup of all synthetic rows).
