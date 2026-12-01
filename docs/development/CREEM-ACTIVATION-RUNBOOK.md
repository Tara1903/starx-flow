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
1. Set `CREEM_API_KEY` (live key), `CREEM_WEBHOOK_SECRET`, and `CREEM_MODE=live` in Vercel Production (never in public repo files).
2. Remove any legacy `POLAR_*` environment variables from Vercel once verified.
3. Deploy the verified release candidate and run one controlled low-value/refundable smoke checkout on an owner-authorized test workspace:
   - Confirm `POST /api/billing/checkout` opens a live `creem.io` hosted session with workspace `organization_id` / `user_id` metadata.
   - Confirm `checkout.completed` + `subscription.paid` webhooks activate `organizations.plan`, write a `subscriptions` row (`billing_provider='creem'`), and record an `invoices` row (`currency='USD'`).
   - Confirm `POST /api/billing/portal` returns a valid `customer_portal_link`.
   - Confirm refund + cancellation revoke workspace paid entitlements cleanly.
