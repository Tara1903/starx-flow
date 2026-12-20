# StarX Command 2.0 — Production Release Runbook

**Status:** `AWAITING_FOUNDER_AUTHORIZATION` — Zero production writes, merges, or deployments have been executed.  
**Branch:** `feat/starx-command-2.0` (source of release)  
**Target Production:** `https://starx-flow.runs-on.dev/` (currently untouched at `f7a52a1` / Vercel `dpl_nytxTj4nU6ZkxdVUknscojmNM9MV`)  
**Target Supabase Project:** `iotuxpcqewdzvqzncpad` (`PG 17.6`, `57` hosted ledger entries)  
**Additional Expenditure:** `₹0`

---

## 1. Consolidated Owner Authorization Actions (3 Steps)

1. **Configure Vault v2 Key Separation in Vercel Production Env** *(recommended before first Vault write)*  
   - Add `VAULT_ENCRYPTION_KEY` (dedicated 32-byte base64 random key, distinct from `ENCRYPTION_KEY`)  
   - Set `VAULT_KEY_VERSION=v2`  
   - Reference: [VAULT_CONFIGURATION_GUIDE.md](VAULT_CONFIGURATION_GUIDE.md)
2. **Authorize Exact 9 Additive Forward Migrations (`20261220010000`–`20261220090000`)**  
   - **Never** run blanket `supabase db push` (legacy `001`–`013` and reconciled historical files must not be replayed).  
   - Reference: [MIGRATION_RECONCILIATION_AND_PREFLIGHT.md](MIGRATION_RECONCILIATION_AND_PREFLIGHT.md)
3. **Authorize Merge `feat/starx-command-2.0` → `main` & Automated GitHub Actions Release**  
   - Existing GitHub Actions CI/CD deploys, runs smoke checks, and promotes automatically (no manual Vercel promotion needed).

---

## 2. Pre-Migration Safety Checklist (Mandatory)

1. Confirm latest Supabase automated backup / PITR snapshot timestamp.
2. Run read-only duplicate check before Migration `030000` (unique index on `subscription_addons`):
   ```sql
   SELECT organization_id, creem_order_id, count(*)
   FROM public.subscription_addons
   WHERE creem_order_id IS NOT NULL
   GROUP BY 1, 2
   HAVING count(*) > 1;
   ```
   **Must return 0 rows.**
3. Verify zero pending secret leaks locally (`npm run scan:secrets` already verified clean).
4. Verify SHA-256 checksums of all 9 SQL files match [MIGRATION_RECONCILIATION_AND_PREFLIGHT.md](MIGRATION_RECONCILIATION_AND_PREFLIGHT.md).

---

## 3. Ordered 9-Migration Execution Sequence

Apply strictly in order, each inside an explicit transaction with `ON_ERROR_STOP=1`, recording each version in `supabase_migrations.schema_migrations`:

1. `20261220010000_starx_command_v2_foundation.sql`
2. `20261220020000_starx_command_v2_shell_and_ops.sql`
3. `20261220030000_starx_command_v2_commercial.sql`
4. `20261220040000_starx_command_v2_vault.sql`
5. `20261220050000_starx_command_v2_infra_dev.sql`
6. `20261220060000_starx_command_v2_website_growth.sql`
7. `20261220070000_starx_command_v2_config_flags.sql`
8. `20261220080000_starx_command_v2_executive.sql`
9. `20261220090000_starx_command_v2_prompts_and_scheduling.sql`

### Immediate Post-Migration SQL Verification
```sql
SELECT count(*) AS role_count FROM public.platform_roles;               -- expect 9
SELECT count(*) AS flag_count FROM public.feature_flags;                -- expect 3
SELECT count(*) AS prompt_defs FROM public.platform_prompt_definitions; -- expect 3
SELECT count(*) AS rls_missing FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname IN (
    'platform_roles','platform_role_permissions','platform_user_roles','platform_audit_logs',
    'command_step_up_grants','support_access_grants','command_action_items','command_notifications',
    'command_internal_notes','command_saved_views','catalog_price_versions','commercial_offers',
    'commercial_offer_redemptions','commercial_reconciliation_runs','platform_provider_credentials',
    'platform_incidents','platform_incident_events','developer_api_keys','website_content_entries',
    'website_content_versions','website_media_assets','marketing_content_items','platform_config_entries',
    'platform_config_versions','feature_flags','executive_threads','executive_messages','executive_reports',
    'platform_prompt_definitions','platform_prompt_versions','platform_prompt_evaluations',
    'cms_publication_schedules','platform_config_distributions','internal_business_entitlements'
  )
  AND NOT c.relrowsecurity;                                              -- expect 0
```
Also verify `platform_audit_logs` rejects `UPDATE`/`DELETE` via trigger `tr_platform_audit_logs_immutable`.

---

## 4. Merge & Automated Release Gates

1. Ensure working tree excludes owner-owned untracked/dirty files (`.idea/`, `docs/audit/`, `docs/release/starx-flow-1.0/*`, etc.).
2. Merge `feat/starx-command-2.0` → `main` with `--no-ff` (no force push).
3. Push `main` and monitor GitHub Actions stages:
   - `npm ci`
   - `npm run lint` (`tsc --noEmit` + design consistency audit)
   - `npm run scan:secrets`
   - `npm run test:integrity`
   - Commercial & Command 2.0 regression suites
   - `npm run build` + `npm run test:seo:build`
   - Vercel candidate deploy → smoke verification → automatic canonical promotion

---

## 5. Post-Deploy Production Smoke Checklist

1. Unauthenticated requests to all `/api/command/*` endpoints return `401` with `Cache-Control: no-store`.
2. Ordinary customer account gets `403` on `/command` and `/api/command/*` (zero privilege leak).
3. Public site (`/`, `/pricing`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`) returns `200`, `X-Robots-Tag: noindex` applied strictly to `/command/**`.
4. Authenticated founder checks across all 12 divisions:
   - Div 01: overview KPIs + Widget Editor save/switch/delete (`command_saved_views`).
   - Div 02: Prompt Registry catalog loads (`3` seeded prompts) + non-billed live SSE eval.
   - Div 03: Vault v2 metadata renders fingerprints/last4 only; zero plaintext leakage.
   - Div 04: CMS slot preview modal + schedule creation window validation.
   - Div 10: 9-stage config stepper + optimistic concurrency (`409` on stale version) + distribution receipt.
   - Div 11: Shared Action Contracts table + immutable audit log readback.
   - Div 12: Executive Intelligence briefing consumes `executive.briefing.system` + Digital-Twin disclaimer.
5. Verify existing customer Auth (`8-char OTP`), Google/Outlook calendars, Creem webhook endpoint, and Star's restricted CRM scope remain intact.

---

## 6. Safe Failure Recovery & Rollback

- **Application rollback:** Promote previous Vercel deployment (`dpl_nytxTj4nU6ZkxdVUknscojmNM9MV` / `f7a52a1`). Because all 9 migrations are purely additive (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, zero drops/rewrites), the previous release runs unaffected with all new tables simply idle.
- **Migration failure:** Each migration executes inside a single transaction with `ON_ERROR_STOP=1`. Any failure aborts cleanly without partial state. Restore from the confirmed PITR/backup only if an operator runs out-of-band DDL.
- **Vault rotation rollback:** Previous active credential automatically enters `grace` (7 days) inside `activate_provider_credential`; re-activate the `grace` row atomically if a new key regresses.
- **Config / Prompt / CMS rollback:** Every versioned record retains prior versions; restore previous published prompt, CMS version, or transition config entry to `rolled_back` with immediate in-process cache invalidation.
