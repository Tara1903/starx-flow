import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

// Load local env files strictly for isolated Creem Test Mode API checks (no production Supabase mutations)
for (const file of ['.env', '.env.local']) {
  if (fs.existsSync(file)) {
    fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line) => {
      const m = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
      }
    });
  }
}

import {
  cancelCreemSubscription,
  clearCreemProductCache,
  creemRequest,
  createCreemCheckoutSession,
  createCreemCustomerPortal,
  createCreemRefund,
  ensureAllCreemCatalogProducts,
  listCreemTransactions,
  resolveCreemConfig,
  searchCreemProducts,
  verifyCreemWebhookSignature,
} from '@/lib/billing/creemClient';
import { POST as checkoutPOST } from '@/app/api/billing/checkout/route';
import { POST as portalPOST } from '@/app/api/billing/portal/route';
import { POST as subscriptionPOST } from '@/app/api/billing/subscription/route';
import { GET as invoicesGET } from '@/app/api/billing/invoices/route';
import { POST as webhookPOST } from '@/app/api/billing/webhook/route';

async function runCreemTests() {
  console.log('================================================================');
  console.log(' STARX FLOW: CREEM BILLING & TEST MODE INTEGRATION SUITE');
  console.log('================================================================\n');

  // 1. Mode & Key Isolation
  const origKey = process.env.CREEM_API_KEY;
  const origMode = process.env.CREEM_MODE;
  process.env.CREEM_API_KEY = 'creem_test_placeholder_unit_key';
  process.env.CREEM_MODE = 'test';
  assert.equal(resolveCreemConfig().baseUrl, 'https://test-api.creem.io', 'Test key selects test-api.creem.io');
  process.env.CREEM_MODE = 'live';
  assert.throws(() => resolveCreemConfig(), /environment mismatch/i, 'Mismatched CREEM_MODE and test key fails closed');

  if (origKey !== undefined) process.env.CREEM_API_KEY = origKey;
  else delete process.env.CREEM_API_KEY;
  if (origMode !== undefined) process.env.CREEM_MODE = origMode;
  else delete process.env.CREEM_MODE;
  console.log('  ✓ Creem mode & key isolation checks passed');

  // 2. Webhook Signature Verification
  const secret = 'local-disposable-creem-signing-secret';
  const payload = JSON.stringify({ id: 'evt_1', eventType: 'checkout.completed', object: { id: 'ch_1' } });
  const validSig = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');

  assert.equal(verifyCreemWebhookSignature(payload, validSig, secret), true, 'Valid creem-signature verifies');
  assert.equal(verifyCreemWebhookSignature(payload, `sha256=${validSig.toUpperCase()}`, secret), true, 'Normalized signature verifies');
  assert.equal(verifyCreemWebhookSignature(payload, 'deadbeef', secret), false, 'Malformed signature fails');
  assert.equal(verifyCreemWebhookSignature(payload, validSig.replace(/^./, validSig[0] === 'a' ? 'b' : 'a'), secret), false, 'Tampered signature fails');

  const prevWhsec = process.env.CREEM_WEBHOOK_SECRET;
  process.env.CREEM_WEBHOOK_SECRET = secret;
  const badSigRes = await webhookPOST(
    new Request('http://localhost:3000/api/billing/webhook', {
      method: 'POST',
      headers: { 'creem-signature': '0'.repeat(64) },
      body: payload,
    }),
  );
  assert.equal(badSigRes.status, 403, 'Signed webhook route rejects forged signature with HTTP 403');
  if (prevWhsec !== undefined) process.env.CREEM_WEBHOOK_SECRET = prevWhsec;
  else delete process.env.CREEM_WEBHOOK_SECRET;
  console.log('  ✓ Webhook HMAC-SHA256 verification passed');

  // 3. Unauthenticated Route Security Boundaries
  assert.equal(
    (await checkoutPOST(new Request('http://localhost:3000/api/billing/checkout', { method: 'POST', body: '{}' }))).status,
    401,
    'Unauthenticated checkout rejected (401)',
  );
  assert.equal(
    (await portalPOST(new Request('http://localhost:3000/api/billing/portal', { method: 'POST' }))).status,
    401,
    'Unauthenticated portal rejected (401)',
  );
  assert.equal(
    (await subscriptionPOST(new Request('http://localhost:3000/api/billing/subscription', { method: 'POST', body: '{}' }))).status,
    401,
    'Unauthenticated subscription mutation rejected (401)',
  );
  assert.equal(
    (await invoicesGET(new Request('http://localhost:3000/api/billing/invoices', { method: 'GET' }))).status,
    401,
    'Unauthenticated invoice listing rejected (401)',
  );
  console.log('  ✓ Route auth boundaries returned 401 across checkout/portal/subscription/invoices');

  // 4. Live Creem Test Mode Catalog & Hosted Checkout E2E (when CREEM_API_KEY test key is present locally)
  const activeKey = (process.env.CREEM_API_KEY || '').trim();
  if (activeKey.startsWith('creem_test_')) {
    clearCreemProductCache();
    const firstCatalog = await ensureAllCreemCatalogProducts();
    assert.equal(Object.keys(firstCatalog).length, 6, 'Provisioned all 6 Creem monthly & annual subscription SKUs');

    // Clear cache and re-run to verify idempotent product lookup returns identical Creem IDs
    clearCreemProductCache();
    const secondCatalog = await ensureAllCreemCatalogProducts();
    for (const extId of Object.keys(firstCatalog)) {
      assert.equal(
        secondCatalog[extId].id,
        firstCatalog[extId].id,
        `Idempotent Creem product lookup preserved product ID for ${extId}`,
      );
    }

    const monthlyCheckout = await createCreemCheckoutSession({
      planId: 'growth',
      billingCycle: 'monthly',
      actor: {
        userId: '11111111-1111-4111-8111-111111111111',
        email: 'billing-test@starx-flow.runs-on.dev',
        organizationId: '22222222-2222-4222-8222-222222222222',
        role: 'owner',
      },
      originUrl: 'https://starx-flow.runs-on.dev',
    });
    assert.ok(monthlyCheckout.url.startsWith('https://'), 'Creem Test Mode generated hosted monthly checkout URL');

    const annualCheckout = await createCreemCheckoutSession({
      planId: 'pro',
      billingCycle: 'annual',
      actor: {
        userId: '11111111-1111-4111-8111-111111111111',
        email: 'billing-test@starx-flow.runs-on.dev',
        organizationId: '22222222-2222-4222-8222-222222222222',
        role: 'owner',
      },
      originUrl: 'https://starx-flow.runs-on.dev',
    });
    assert.ok(annualCheckout.url.startsWith('https://'), 'Creem Test Mode generated hosted annual checkout URL');

    // Verify checkout readback + product search + transactions search directly against real Creem Test Mode
    const readback = await creemRequest<{ id: string; status: string; metadata?: Record<string, string> }>(
      `/v1/checkouts?checkout_id=${encodeURIComponent(monthlyCheckout.checkoutId)}`,
    );
    assert.equal(readback.id, monthlyCheckout.checkoutId, 'Creem Test Mode checkout readback matches checkoutId');
    assert.equal(readback.metadata?.organization_id, '22222222-2222-4222-8222-222222222222', 'Checkout metadata persisted in Test Mode');

    const catalogList = await searchCreemProducts(1, 20);
    assert.ok(catalogList.length >= 6, 'Creem Test Mode product search lists all 6 catalog SKUs');
    const txList = await listCreemTransactions({ pageSize: 5 });
    assert.ok(Array.isArray(txList), 'Creem Test Mode transaction search returns array cleanly');
    console.log('  ✓ Live Creem Test Mode 6-SKU catalog, monthly/annual checkouts, readback, and transaction search passed');
  } else {
    console.log('  - Live Creem Test Mode network checks skipped (CREEM_API_KEY creem_test_* not configured)');
  }

  // 5. Customer Portal, Cancel, Refund & Unconfigured Fail-Closed Contract Checks (always offline-safe)
  const prevKeyForFailClosed = process.env.CREEM_API_KEY;
  delete process.env.CREEM_API_KEY;
  assert.throws(
    () => resolveCreemConfig(),
    (err: unknown) => (err as { status?: number })?.status === 503,
    'Unconfigured CREEM_API_KEY fails closed with HTTP 503',
  );
  if (prevKeyForFailClosed !== undefined) process.env.CREEM_API_KEY = prevKeyForFailClosed;

  const origFetch = globalThis.fetch;
  process.env.CREEM_API_KEY = 'creem_test_placeholder_contract_key';
  process.env.CREEM_MODE = 'test';
  try {
    await assert.rejects(() => createCreemCustomerPortal('   '), /Customer ID is required/i);
    globalThis.fetch = async (url, init) => {
      const u = new URL(String(url));
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (u.pathname === '/v1/customers/billing') {
        assert.equal(body.customer_id, 'cust_test_portal_1');
        return Response.json({ customer_portal_link: 'https://creem.io/test/portal/sess_123' });
      }
      if (u.pathname === '/v1/refunds') {
        assert.equal(body.transaction_id, 'tx_test_refund_1');
        return Response.json({ id: 'ref_test_1', status: 'succeeded', amount: 5900 });
      }
      if (u.pathname === '/v1/subscriptions/sub_test_cancel_1/cancel') {
        assert.ok(body.mode === 'immediate' || body.mode === 'scheduled');
        assert.equal(body.onExecute, 'cancel', 'Creem cancel payload must send onExecute=cancel');
        return Response.json({ id: 'sub_test_cancel_1', status: body.mode === 'immediate' ? 'canceled' : 'scheduled_cancel' });
      }
      throw new Error(`Unexpected path in contract test: ${u.pathname}`);
    };
    const portal = await createCreemCustomerPortal('cust_test_portal_1');
    assert.equal(portal.url, 'https://creem.io/test/portal/sess_123');
    const refund = await createCreemRefund('tx_test_refund_1');
    assert.equal(refund.status, 'succeeded');
    const immediateCancel = await cancelCreemSubscription('sub_test_cancel_1', 'immediate');
    assert.equal(immediateCancel.status, 'canceled');
    const scheduledCancel = await cancelCreemSubscription('sub_test_cancel_1', 'scheduled');
    assert.equal(scheduledCancel.status, 'scheduled_cancel');
    console.log('  ✓ Creem customer portal, cancel (onExecute=cancel), refund & fail-closed client contracts passed');
  } finally {
    globalThis.fetch = origFetch;
    if (origKey !== undefined) process.env.CREEM_API_KEY = origKey;
    else delete process.env.CREEM_API_KEY;
    if (origMode !== undefined) process.env.CREEM_MODE = origMode;
    else delete process.env.CREEM_MODE;
  }

  console.log('\n================================================================');
  console.log('CREEM BILLING & TEST MODE SUITE PASSED');
  console.log('================================================================');
}

runCreemTests().catch((err) => {
  console.error('Creem billing test failed:', err);
  process.exit(1);
});
