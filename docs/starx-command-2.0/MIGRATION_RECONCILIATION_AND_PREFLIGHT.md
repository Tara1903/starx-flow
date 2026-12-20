# StarX Command 2.0 — Migration Reconciliation & Hosted Preflight

**Status:** Preflight complete — **NO hosted migrations applied.**  
**Target Project:** `iotuxpcqewdzvqzncpad` (`PG 17.6`, `57` hosted ledger entries)

---

## 1. Exact Reconciliation: `97` → `106` Local vs `57` Hosted Ledger

| Segment | Count | Explanation |
|---|---:|---|
| Legacy un-timestamped local files (`001_initial_schema.sql` .. `013_auth_otps.sql`) | **13** | Original bootstrap SQL files written before `supabase_migrations.schema_migrations` ledger tracking. Not recorded as timestamped ledger rows. |
| Pre-Command 2.0 timestamped local files (`20261122214758` .. `20261219100000`) | **84** | Includes `23` shared baseline IDs, historically reconciled local-only batches (`38` pre-SXIE), `12` SXIE 3.x forward migrations (`34 → 46`), and `11` post-1.0 migrations (`46 → 57` hosted ledger entries). |
| **Subtotal before Command 2.0** | **97** | Matches Phase 0 audit baseline (`97` local / `57` hosted). |
| **New StarX Command 2.0 migrations (`20261220010000` .. `20261220090000`)** | **+9** | Additive Category A (`service_role`-only, strict RLS) migrations awaiting explicit owner push authorization. |
| **Total local SQL files** | **106** | **106 / 106** replayed cleanly on PGlite; **9 / 9** Command 2.0 verified on real local **PostgreSQL 17.12 TCP** (`70ms–135ms` each). |

*(Never run blanket `supabase db push` synchronizing legacy `001`–`013` or historical reconciled files. Apply strictly the 9 explicit Command 2.0 allowlisted files in exact order below after verifying a fresh backup.)*

---

## 2. Ordered 9-Migration Forward Allowlist (SHA-256 Verified)

| # | Migration File | SHA-256 | New Tables / Key Changes | Lock / Compatibility |
|---:|---|---|---|---|
| 1 | `20261220010000_starx_command_v2_foundation.sql` | `252d7b0411fd82c9afa3bccf3a2dc504ef0676c1ad530e5e28717a62fdaab535` | `platform_roles` (9 seeded), `platform_role_permissions`, `platform_user_roles` (backfills `super_admin`/`admin`), immutable `platform_audit_logs` (`BEFORE UPDATE/DELETE` trigger), `command_step_up_grants`, `support_access_grants`; additive `organizations` suspension cols; fixes `f100_campaigns_read` RLS | Low (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`) |
| 2 | `20261220020000_starx_command_v2_shell_and_ops.sql` | `611ab47d8214bb1810c2d960cfe9bfd23a6bc3aa0936d113f2330325f938a330` | `command_action_items`, `command_notifications`, `command_internal_notes`, `command_saved_views`, `get_command_overview_metrics(INT)` RPC | Zero locks on existing hot tables |
| 3 | `20261220030000_starx_command_v2_commercial.sql` | `d41e534dde26457207e71e22c3e0c066a3f04bf20f0eff461b94a159daa3c172` | `catalog_price_versions`, `commercial_offers`, `commercial_offer_redemptions`, `commercial_reconciliation_runs`; additive `subscription_addons`/`invoices`/`entitlement_overrides` cols & unique index; `set_manual_workspace_billing` allows `single_platform`; fixes `10→5 workspaces` text | Brief `SHARE` lock for unique index on `subscription_addons` (verify zero duplicate `creem_order_id` first!) |
| 4 | `20261220040000_starx_command_v2_vault.sql` | `1a6dd8d148696bd4653809d593f0d4a8d83a4699605bb170e407c568b819d581` | `platform_provider_credentials` (`enc:v1:`/`enc:v2:` check constraint, partial unique `active` index), `activate_provider_credential` atomic swap RPC | Zero locks on existing tables |
| 5 | `20261220050000_starx_command_v2_infra_dev.sql` | `7692fa7d187aec72cf2d82020d56574bc8e0b12daf718db0d381c2263eab3e2d` | `platform_incidents`, `platform_incident_events`, `developer_api_keys` (hashed-only) | Zero locks on existing tables |
| 6 | `20261220060000_starx_command_v2_website_growth.sql` | `c93f688d494254196048441638c60573f98ee5dcd9208ccea6e6c95c3c60b83e` | `website_content_entries`, `website_content_versions`, `website_media_assets`, `marketing_content_items` | Zero locks on existing tables |
| 7 | `20261220070000_starx_command_v2_config_flags.sql` | `f512731492fd6d5dc93aceb268c0698f346035e856014484681c443916719908` | `platform_config_entries`, `platform_config_versions`, `feature_flags` (seeds 3 baseline flags safely) | Zero locks on existing tables |
| 8 | `20261220080000_starx_command_v2_executive.sql` | `73a0f42cd6089a40816bca655d2365fd66b59fac8785801ef406d175901b8728` | `executive_threads`, `executive_messages`, `executive_reports`; additive `domain_scope`/`executive_class`/`requested_by_actor_type` on `sxie_action_executions` | Metadata-only `ADD COLUMN` in PG 17 |
| 9 | `20261220090000_starx_command_v2_prompts_and_scheduling.sql` | `53744a51193c9f7428f5a8293f4339a27beafecaf35c7123c1598dd7195327c3` | `platform_prompt_definitions` (3 seeded baseline prompts), `platform_prompt_versions`, `platform_prompt_evaluations`, `cms_publication_schedules` (`expires_at > publish_at`), `platform_config_distributions`, `internal_business_entitlements` (`is_non_revenue = true`) | Zero locks on existing tables |

## 3. Security Posture
- **Every single new table (34/34):** `ENABLE ROW LEVEL SECURITY`, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT ALL TO service_role`.
- **Zero destructive drops or rewrites.** Existing customer tables, data, and `auth.users` remain untouched.

## 4. Safe Forward Recovery Plan
1. Before applying: confirm Supabase automated backup / PITR snapshot timestamp, and verify zero duplicate `(organization_id, creem_order_id)` rows in `subscription_addons` (`SELECT organization_id, creem_order_id, count(*) FROM subscription_addons WHERE creem_order_id IS NOT NULL GROUP BY 1,2 HAVING count(*) > 1;`).
2. Apply migrations `20261220010000`–`20261220090000` sequentially inside individual transactions (`ON_ERROR_STOP=1`), recording each ledger version.
3. Verify RLS (`relrowsecurity = true`), `platform_roles` count (`9`), `feature_flags` count (`3`), `platform_prompt_definitions` count (`3`), and `platform_audit_logs` immutability trigger.
4. Rollback strategy: because all 9 migrations are additive, rolling back the application deploy leaves existing customer traffic 100% functional without dropping tables. Any failed migration stops cleanly via transaction rollback.
