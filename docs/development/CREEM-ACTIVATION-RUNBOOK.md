# Live Creem Billing Activation Runbook

**Status:** Pre-staged in Test Mode (`creem_test_*`). **Do NOT activate live payments** until Creem Merchant KYC/KYB approval is complete, production SQL migrations are authorized on `iotuxpcqewdzvqzncpad`, and the owner explicitly authorizes live switchover.

---

## 1. Environment & Mode Isolation
`src/lib/billing/creemClient.ts` strictly enforces environment parity:
- `CREEM_API_KEY` starting with `creem_test_` routes exclusively to `https://test-api.creem.io`.
- Non-test live `CREEM_API_KEY` (`creem_*`) routes exclusively to `https://api.creem.io`.
- Setting `CREEM_MODE=live` with a `creem_test_` key (or `CREEM_MODE=test` with a live key) fails closed before any API request is made.

Never commit `CREEM_API_KEY` or `CREEM_WEBHOOK_SECRET` into Git or `.env.example`.

---

## 2. Pre-Activation Database Requirements (`iotuxpcqewdzvqzncpad`)
1. Capture and verify a fresh encrypted production database backup.
2. Execute the reconciled SQL sequence (`supabase/reconciliation/20261202000001..7`) stopping on any error (Batch `004` safely binds the two unbound legacy active `pro` rows as `legacy_manual` without fabricating external provider IDs).
3. Apply forward-only migration `supabase/migrations/20261202100000_creem_billing_architecture.sql` to enable `billing_webhook_events`, Creem `provider_*` columns, `claim_billing_webhook_event`, `apply_verified_billing_subscription`, `record_verified_billing_order`, and `link_billing_workspace_invoices`.

---

## 3. Live Creem Catalog Provisioning
StarX Flow provisions recurring USD SaaS products idempotently using deterministic `external_id` values (`tax_category: 'saas'`, `tax_mode: 'exclusive'`):

| Plan Tier | Billing Cycle | `external_id` | Amount (USD) | Billing Period |
|---|---|---|---|---|
| Starter | Monthly | `starx-flow-starter-monthly` | `$29` (`2900` cents) | `every-month` |
| Starter | Annual | `starx-flow-starter-annual` | `$290` (`29000` cents) | `every-year` |
| Growth | Monthly | `starx-flow-growth-monthly` | `$59` (`5900` cents) | `every-month` |
| Growth | Annual | `starx-flow-growth-annual` | `$590` (`59000` cents) | `every-year` |
| Pro | Monthly | `starx-flow-pro-monthly` | `$99` (`9900` cents) | `every-month` |
| Pro | Annual | `starx-flow-pro-annual` | `$990` (`99000` cents) | `every-year` |

Once the live `CREEM_API_KEY` is active, either:
- Let `ensureAllCreemCatalogProducts()` auto-provision/resolve products cleanly by `external_id` on first request (or via a one-off authorized CLI/Node script), **or**
- Set optional `CREEM_PRODUCT_{STARTER,GROWTH,PRO}_{MONTHLY,ANNUAL}` environment variables explicitly with the live Creem product IDs.

---

## 4. Webhook Endpoint Registration
Register one webhook endpoint in the Creem Dashboard (Live Mode):
- **Endpoint URL:** `https://starx-flow.runs-on.dev/api/billing/webhook` (alias: `https://starx-flow.runs-on.dev/api/webhook/creem`)
- **Signing Header:** `creem-signature` (HMAC-SHA256 hex verified via `crypto.timingSafeEqual`)
- **Required Events:**
  - `checkout.completed`
  - `subscription.active`, `subscription.trialing`, `subscription.paid`, `subscription.update`
  - `subscription.scheduled_cancel`, `subscription.canceled`, `subscription.expired`, `subscription.paused`
  - `subscription.past_due`, `subscription.unpaid`
  - `refund.created`, `dispute.created`

Copy the generated Creem signing secret into Vercel as `CREEM_WEBHOOK_SECRET`.

---

## 5. Vercel Production Variables & Verification
1. Set `CREEM_API_KEY` (live key), `CREEM_WEBHOOK_SECRET`, `CREEM_MODE=live`, a dedicated `WEB_CHAT_SESSION_SECRET`, and `RESEND_RECEIVING_API_KEY` (when inbound email is enabled) in Vercel Production (never in public repo files). Keep `ALLOW_GLOBAL_WHATSAPP_ENV_FALLBACK` unset/false.
2. Remove legacy `POLAR_*` environment variables (`POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_SERVER`, `POLAR_PRODUCT_STARTER`, `POLAR_PRODUCT_PRO`, `POLAR_PRODUCT_ENTERPRISE`, plus any `Preview` `POLAR_WEBHOOK_SECRET`) and obsolete `STRIPE_WEBHOOK_SECRET` **after** promoting off `e235f93`.
3. Deploy the verified clean-history release candidate (`codex/starx-flow-release-creem-publication`) and run one controlled low-value/refundable smoke checkout on an owner-authorized test workspace:
   - Confirm `POST /api/billing/checkout` opens a live `creem.io` hosted session with workspace `organization_id` / `user_id` metadata.
   - Confirm `checkout.completed` + `subscription.paid` webhooks activate `organizations.plan`, write a `subscriptions` row (`billing_provider='creem'`), and record an `invoices` row (`currency='USD'`).
   - Confirm `POST /api/billing/portal` returns a valid `customer_portal_link`.
   - Confirm refund + cancellation revoke workspace paid entitlements cleanly.

---

## 6. Verified Test Mode End-to-End Checkout Evidence (Synthetic Workspace + Local Supabase)
- Executed a full Creem Test Mode purchase in headless Chromium against local Next.js (`http://localhost:3099`), local Supabase, and live `creem listen` forwarding (`wh_test_4XxbYuChZfEtwarS1JM94F`), using test card `4111 1111 1111 1111` on `https://creem.io/test/checkout/prod_3sVc8sFcofooAFXo7Cp3VD/ch_6YOmLh4ygpikteJx2gqORG`:
  - Paid order `ord_28fY2z5HJJqPwppf3EyNa9` (`ORD-1A232F90A32471A9`) delivered signed `subscription.paid` (`evt_4GqU8dxHvN1jqUtbOP1tks` → `200`) and `checkout.completed` (`evt_5p0DIUuR5hsRwPXPfE3izS` → `200`), activating workspace plan `growth` and writing 1 `USD` invoice.
  - `POST /api/billing/portal` returned a real Creem portal link (`https://creem.io/test/my-orders/login/...`).
  - `POST /api/billing/subscription` (`action: "cancel", cancelMode: "immediate"`) cancelled the subscription at Creem (`subscription.canceled` `evt_NEOGPa7TxzvPFvOcidfiW` → `200`) and reverted `organizations.plan` to `'free'`.
- Real integration defects surfaced and fixed during live Test Mode checkout testing:
  1. `cancelCreemSubscription()` (`src/lib/billing/creemClient.ts`) sent `onExecute: mode`, rejected by Creem `/v1/subscriptions/{id}/cancel` (`400 onExecute must be one of the following values: cancel, pause`); fixed to send `onExecute: 'cancel'`.
  2. `mutateWorkspaceSubscription()` (`src/lib/billing/billingService.ts`) used a pre-call local timestamp and ignored `'stale'` RPC returns when remote webhook timestamps slightly led local wall clocks; replaced with monotonic `syncMutatedSubscriptionState()` that reads latest `provider_event_at` post-API and verifies `rpcResult === 'applied'`.
  3. Creem checkout creation validates `success_url` as a hostname (`http://localhost:...` or domain) and rejects raw `127.0.0.1`; production `https://starx-flow.runs-on.dev` is unaffected, and local Test Mode runs must use `http://localhost:<port>`.

---

## 7. Production Preflight Snapshot (`iotuxpcqewdzvqzncpad`, Read-Only)
Checked via Supabase Management API `read-only` query endpoint before any production write:
- Applied migration ledger: `["20261111203000"]`
- `organizations`: `1` row (`215ae89e-80bc-40f8-89e4-5dfd1254ddbe`, `plan = 'pro'`)
- `subscriptions`: `3` rows (`1` `free` / `trial`, `2` `pro` / `active`), all with `billing_provider = 'polar'` and null `polar_subscription_id` / `stripe_subscription_id`
- `invoices`: `0` rows; `polar_webhook_events`: `0` rows
- `appointments`: `[]` conflicting scheduled/confirmed overlap pairs (`no_overlapping_workspace_appointments` exclusion constraint is safe to apply)
- Table ownership: `invoices`, `organizations`, and `subscriptions` are all owned by `postgres` (execute production SQL batches as `postgres`)
- Meta channel credential hygiene: `connected_channels` (`3` active rows: `WhatsApp` + `2` `Instagram`) hold masked metadata (`token_masked`, `encrypted_vault`, `remediated_at`) with zero plaintext access tokens; `connected_accounts` (`3` rows: `whatsapp`, `google_calendar`, `instagram`) all have `encrypted_credentials` and `organization_id` populated
- Reconciliation prerequisites: batch `003` (`20261202000003_reconcile_atomic_workspace_booking.sql`: `booking_request_key`, `no_overlapping_workspace_appointments`, 14-param `book_appointment_atomic`) is **already applied** on `iotuxpcqewdzvqzncpad`. Remaining batch markers (`01_mobile_push`, `01_onboarding`, `02_agent_org_col`, `04_polar_rpc`, `05_resend_rpc`, `06_invite_rpc`, `07_usage_rpc`) returned `false`.
- Backup posture: `walg_enabled: true`, `pitr_enabled: false`, `backups: []` (take an explicit logical export before executing any SQL in the authorized maintenance window).

---

## 8. Ordered Production SQL Sequence (`iotuxpcqewdzvqzncpad`)
Execute in one authorized maintenance window as role `postgres` with `ON_ERROR_STOP=1`, stopping on any error (skipping already-applied Batch `003`):

| Order | Script Path | SHA-256 | Status on `iotuxpcqewdzvqzncpad` |
|---|---|---|---|
| 1 | `supabase/reconciliation/20261202000001_reconcile_intake_mobile_onboarding.sql` | `d9bafed22f051a9ba139ea2b5fa682ab8b5ffa5a04b0f7a2da6db92622732850` | Pending |
| 2 | `supabase/reconciliation/20261202000002_reconcile_agent_fleet_and_quota.sql` | `55cda7646325bd9865f85fa989f3399165886cc1d4230896c7d5ddb6b1283020` | Pending |
| — | `supabase/reconciliation/20261202000003_reconcile_atomic_workspace_booking.sql` | `051bb8c270081ae02c3999720b17053c47a9caabc9173dfc2fd55888cbbb03f8` | **Already Applied** (Skip) |
| 3 | `supabase/reconciliation/20261202000004_reconcile_verified_polar_workspaces.sql` | `291cbba6dffec3f572a5d7073c851214a576fecc500fae45c6b86602c2ae9088` | Pending |
| 4 | `supabase/reconciliation/20261202000005_reconcile_workspace_jobs_and_resend.sql` | `ade33ca4354a0d8e4da8a7eb2533755eb426d644f7ddf3870e5c5235244688c0` | Pending |
| 5 | `supabase/reconciliation/20261202000006_reconcile_workflow_invitations_and_workspace_data.sql` | `890ddf842030746744f50ae88614300c77755dbe02fa377cbe663daf96ff6c82` | Pending |
| 6 | `supabase/reconciliation/20261202000007_reconcile_crm_and_usage_guards.sql` | `567ca5c6971ed93e50e7d9b4b06a68d02e5fc27bb50ab0e4ced20e16f14397e2` | Pending |
| 7 | `supabase/migrations/20261202100000_creem_billing_architecture.sql` | `1d3006e5e6f5d61b238b851ffa2a28757181d4b41203f55e577b739b855979c1` | Pending |
| 8 | `supabase/migrations/20261202110000_retire_polar_provider_paths.sql` | `e7a5cc3da0628c5c30e219c424abab06cf1215151189e039a594ef15d32c9638` | Pending |

---

## 9. Live Deployment Compatibility & Coordinated Cutover Sequence
Comparing current live Vercel production (`dpl_HVrRkHGFexfRBTEBf4yJ4xeoQNgt`, compliance release `5c2c459`, serving `200 OK` on `/api/health` and `52` `<loc>` URLs on `/sitemap.xml`) against batches `001,002,004..007` + `20261202100000` + `20261202110000`:
- **Backward-compatible schema elements**: All `polar_*` columns on `subscriptions`/`invoices`, `organizations.plan = 'pro'`, `polar_webhook_events` historical ledger, and active `legacy_manual` Pro entitlements are preserved; historical reads continue working cleanly while all Polar write/execution RPCs are revoked.
- **Lockstep cutover behavior**: Batch `004` + `20261202100000` + `20261202110000` cleanly re-tag the two unbound active `pro` rows to `billing_provider = 'legacy_manual'` and the unbound `free/trial` row to `billing_provider = 'none'` (preserving active `'pro'` workspace entitlement without fabricating external provider IDs). Note that while `CREEM_API_KEY` is unset in Vercel Production, `/api/billing/checkout`, `/api/billing/portal`, and `/api/billing/subscription` fail closed with HTTP `503`.
- **Coordinated release sequence**:
  1. Take an explicit logical backup/snapshot of `iotuxpcqewdzvqzncpad` (`pitr_enabled: false`) and re-verify read-only preflight.
  2. Execute ordered SQL scripts `1..8` above as `postgres` (`ON_ERROR_STOP=1`, skipping already-applied Batch `003`).
  3. Remove obsolete `POLAR_*` (Production & Preview) and `STRIPE_WEBHOOK_SECRET` (Production) Vercel env vars; configure live `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_MODE=live`, `WEB_CHAT_SESSION_SECRET`, and `RESEND_RECEIVING_API_KEY` in Vercel Production once Creem merchant approval is complete; register `https://starx-flow.runs-on.dev/api/billing/webhook` in Creem Live Dashboard.
  4. Push the consolidated release branch and promote Vercel Production upon owner authorization.
  5. Verify `/api/health`, `/api/webhook/polar` (`410`), `sitemap.xml` (`52` URLs), `/terms`, and one refundable live Creem billing transaction once live keys are active.
