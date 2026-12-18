# Commercial Enforcement & Creem Sandbox Verification Report

## 1. Enforced Commercial Routes
Entitlement guards via [`enforceEntitlement`](../../src/lib/entitlements/enforceEntitlement.ts) were verified and expanded across premium features, resource quotas, channels, and expired read-only write locks:
- `POST /api/addons/checkout` (`entitlements.canPurchaseAddons` — blocks Trial `403`, allows Starter+, enforces read-only lockout)
- `GET/POST /api/intake/templates`, `POST /api/intake/requests` (`health_intake_forms` / `digital_waivers` + `intake_form_templates` / `digital_waiver_templates` limits — blocks `< Starter`)
- `POST/PATCH /api/workflows`, `POST /api/workflows/[id]` (`cross_platform_automation` + `active_workflows` limit + channel gating)
- `POST /api/agents`, `POST /api/agents/[id]/execute` (`ai_agents` limit, `ai_credits` balance, `requireWriteAccess: true`)
- `POST /api/crm/leads`, `PATCH/DELETE /api/crm/leads/[id]` (`crm_contacts` quota + read-only write block + `leadWorkspaceFilter` isolation)
- `POST /api/crm/sequences`, `POST /api/crm/sequences/[id]/enroll` (`crm_sequences`, channel selection on Single Platform, `cross_platform_automation` for `'multi'`, `active_crm_sequences` quota)
- `POST /api/knowledge/ingest` (`ai_knowledge_base` + `ai_knowledge_sources` limit + read-only write block)
- `GET /api/analytics/summary` (`analytics_history_days` window clamping; `?scope=advanced` gated on `advanced_analytics` / Growth+, `?scope=custom` gated on `custom_reporting` / Pro)
- `POST /api/integrations/calendar`, `PUT /api/settings/profile`, `GET /api/gdpr/export` (strict org filter across `workflows` and `execution_logs`)

## 2. Creem Configuration Hardening & Webhook Add-on Provisioning
- `resolveCreemConfig()` in [`src/lib/billing/creemClient.ts`](../../src/lib/billing/creemClient.ts) now throws `CreemApiError(500, 'CREEM_INVALID_MODE')` on invalid non-empty `CREEM_MODE` values (fixed local `.env.local` `CREEM_MODE="luve"` typo -> `"live"`), and `ensureCreemProduct` restricts pre-configured live product ID reuse strictly to `config.mode === 'live'`.
- [`src/lib/billing/creemWebhookHandler.ts`](../../src/lib/billing/creemWebhookHandler.ts) now provisions one-time (`consumption_pack`) and recurring (`recurring_capacity`) add-ons idempotently into `subscription_addons` on `checkout.completed` (`metadata.addon_id`) and cancels/expires `recurring_capacity` add-ons when a parent subscription is cancelled or expired.

## 3. Executed Verification Evidence
- **Live Creem Sandbox API (`scratch/phase3-creem-sandbox-live.mjs`, isolated `CREEM_TEST_API_KEY` against `https://test-api.creem.io`):** Exit `0`. Discovered `6` existing test products (`starter`, `growth`, `pro` monthly/annual), idempotently provisioned `$19` `single_platform` test product (`prod_5neN390k7hQkmppeLLAtNd`), created live test checkout session (`ch_7D6aYcDgxcwD0TbDq84kee`, `hostedUrlValid: true`, `status: "pending"`), retrieved checkout via `getCreemCheckout`, and verified `404` fail-closed handling on missing subscription IDs. *(Interactive card completion cannot be clicked via REST alone; webhook state transitions are verified via signed webhook fixtures.)*
- **Automated & Live Closure Suites After Final Edits:**
  - `tests/test-backend-commercial-multiworkspace-rbac.ts`: `7/7 PASS` (includes `getSettingsPlanActionMeta` UI Upgrade/Downgrade/Current/Channel verification)
  - Live authenticated non-admin Supabase JWT 6-plan matrix (`trial`, `single_platform_web`, `starter`, `growth`, `pro`, `expired`): verified real route `200`/`201` vs `402`/`403` enforcement, Creem test checkout `ch_61XRzZEWGFxqHGasnKPhPq`, signed Creem webhook `trial` -> `starter` + `ai_credits_1000` add-on reconciliation, and live Growth multi-workspace/RBAC invite-accept-promote-revoke lifecycle.
  - `tests/test-billing-entitlements.ts`: `27/27 PASS`
  - `tests/commercial-architecture.test.mjs`: `12/12 PASS`
  - `tests/commercial-db-pglite.test.mjs`: `1/1 PASS`
  - `tests/test-creem-webhooks-and-lifecycle.ts`: `PASS`
  - `tests/test-creem-compliance.ts`: `25/25 PASS`
  - `tests/test-durable-usage-events.ts`: `PASS`
  - `tests/test-scoped-usage-totals.ts`: `PASS`
