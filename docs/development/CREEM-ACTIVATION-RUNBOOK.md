# Live Creem Billing Activation Runbook

Creem confirmed approval of StarX Flow on December 2, 2026. Product and webhook setup must use the approved store in Live Mode.

## Activation

1. In the existing Creem store, confirm the six live recurring products and their USD prices. Reuse the approved SKUs from the table. Record the live product IDs for the corresponding Vercel production variables.
2. Register `https://starx-flow.runs-on.dev/api/billing/webhook` in Creem Live Mode and subscribe to the events below.
3. In the existing Vercel project's Production environment, set the live `CREEM_API_KEY`, the live endpoint's `CREEM_WEBHOOK_SECRET`, and `CREEM_MODE=live`. Set the six product variables if the catalog products do not carry the canonical external IDs. The server checks the price, currency, recurring cadence, and archive status.
4. After verifying the catalog and webhook configuration, set `CREEM_LIVE_ENABLED=true` in Production and redeploy the verified billing commit. Keep sandbox credentials in Test Mode. Only authorized operators should verify a live purchase.
5. Confirm payout setup in Creem under **Balance → Payout Account** if a payout method is still missing.

| Plan | Cycle | Canonical Creem external ID | Vercel product variable | USD |
|---|---|---|---|---:|
| Starter | Monthly | `starx-flow-starter-monthly` | `CREEM_PRODUCT_STARTER_MONTHLY` | $29 |
| Starter | Annual | `starx-flow-starter-annual` | `CREEM_PRODUCT_STARTER_ANNUAL` | $290 |
| Growth | Monthly | `starx-flow-growth-monthly` | `CREEM_PRODUCT_GROWTH_MONTHLY` | $59 |
| Growth | Annual | `starx-flow-growth-annual` | `CREEM_PRODUCT_GROWTH_ANNUAL` | $590 |
| Pro | Monthly | `starx-flow-pro-monthly` | `CREEM_PRODUCT_PRO_MONTHLY` | $99 |
| Pro | Annual | `starx-flow-pro-annual` | `CREEM_PRODUCT_PRO_ANNUAL` | $990 |

Subscribe to `checkout.completed`, `subscription.active`, `subscription.trialing`, `subscription.paid`, `subscription.update`, `subscription.scheduled_cancel`, `subscription.canceled`, `subscription.expired`, `subscription.paused`, `subscription.past_due`, `subscription.unpaid`, `refund.created`, and `dispute.created` as available in the Creem dashboard.

Verify that the signed checkout and payment events update the selected workspace plan and produce a single invoice. Use Creem's webhook delivery history to redeliver a failed event after addressing its recorded error. A payment failure can be recovered through the Creem customer portal. Creem subscription state determines entitlement changes, while refunds and disputes update the original invoice.

---

## Verified Test Mode End-to-End Checkout Evidence (Synthetic Workspace + Local Supabase)
- Executed a full Creem Test Mode purchase in headless Chromium against local Next.js (`http://localhost:3099`), local Supabase, and live `creem listen` forwarding (`wh_test_4XxbYuChZfEtwarS1JM94F`), using test card `4111 1111 1111 1111` on `https://creem.io/test/checkout/prod_3sVc8sFcofooAFXo7Cp3VD/ch_6YOmLh4ygpikteJx2gqORG`:
  - Paid order `ord_28fY2z5HJJqPwppf3EyNa9` (`ORD-1A232F90A32471A9`) delivered signed `subscription.paid` (`evt_4GqU8dxHvN1jqUtbOP1tks` → `200`) and `checkout.completed` (`evt_5p0DIUuR5hsRwPXPfE3izS` → `200`), activating workspace plan `growth` and writing 1 `USD` invoice.
  - `POST /api/billing/portal` returned a real Creem portal link (`https://creem.io/test/my-orders/login/...`).
  - `POST /api/billing/subscription` (`action: "cancel", cancelMode: "immediate"`) cancelled the subscription at Creem (`subscription.canceled` `evt_NEOGPa7TxzvPFvOcidfiW` → `200`) and reverted `organizations.plan` to `'free'`.
- Real integration defects surfaced and fixed during live Test Mode checkout testing:
  1. `cancelCreemSubscription()` (`src/lib/billing/creemClient.ts`) sent `onExecute: mode`, rejected by Creem `/v1/subscriptions/{id}/cancel` (`400 onExecute must be one of the following values: cancel, pause`); fixed to send `onExecute: 'cancel'`.
  2. `mutateWorkspaceSubscription()` (`src/lib/billing/billingService.ts`) used a pre-call local timestamp and ignored `'stale'` RPC returns when remote webhook timestamps slightly led local wall clocks; replaced with monotonic `syncMutatedSubscriptionState()` that reads latest `provider_event_at` post-API and verifies `rpcResult === 'applied'`.
  3. Creem checkout creation validates `success_url` as a hostname (`http://localhost:...` or domain) and rejects raw `127.0.0.1`; production `https://starx-flow.runs-on.dev` is unaffected, and local Test Mode runs must use `http://localhost:<port>`.

---
