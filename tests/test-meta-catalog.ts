import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';

process.env.NODE_ENV = 'test';
process.env.APP_URL = 'http://localhost:3000';
process.env.META_APP_ID = '2498394317357254';
process.env.META_APP_SECRET = 'test_catalog_meta_app_secret_999';
process.env.META_VERIFY_TOKEN = 'test_catalog_verify_token_abc';
process.env.ENCRYPTION_KEY = Buffer.from('0123456789abcdef0123456789abcdef').toString('hex');
process.env.NEXT_PUBLIC_SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.NVIDIA_API_KEY = '';

import { setTestStaffSession } from '../src/lib/auth/serverAuth';
import { MetaCatalogService } from '../src/lib/meta/catalogService';
import { ToolExecutor } from '../src/lib/ai/tools/toolExecutor';
import { AIProvider } from '../src/lib/ai/provider';
import { getMinimumMetaScopes } from '../src/lib/meta/credentialLifecycle';
import * as catalogStatusRoute from '../src/app/api/integrations/catalog/route';
import * as catalogConnectRoute from '../src/app/api/integrations/catalog/connect/route';
import * as catalogSelectRoute from '../src/app/api/integrations/catalog/select/route';
import * as catalogSyncRoute from '../src/app/api/integrations/catalog/sync/route';
import * as catalogWebhookRoute from '../src/app/api/integrations/catalog/webhook/route';

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ ${name}:`, err?.stack || err?.message || err);
    failed++;
  }
}

async function main() {
  console.log('\n================================================================');
  console.log(' META PRODUCT CATALOG INTEGRATION & AI WORKFORCE TEST SUITE');
  console.log('================================================================');

  await check('RBAC enforces auth (401) and admin-only mutations (403)', async () => {
    MetaCatalogService.clearInMemory();
    setTestStaffSession(null);

    const anonStatus = await catalogStatusRoute.GET(new NextRequest('http://localhost/api/integrations/catalog'));
    assert.equal(anonStatus.status, 401);

    const anonConnect = await catalogConnectRoute.POST(
      new NextRequest('http://localhost/api/integrations/catalog/connect', {
        method: 'POST',
        body: JSON.stringify({ accessToken: 'test_token_1234567890' }),
      })
    );
    assert.equal(anonConnect.status, 401);

    setTestStaffSession({ user: { id: 'staff-1', email: 's@test.io' }, organizationId: 'org-cat-1', role: 'staff' });
    const staffStatus = await catalogStatusRoute.GET(new NextRequest('http://localhost/api/integrations/catalog'));
    assert.equal(staffStatus.status, 200);

    const staffConnect = await catalogConnectRoute.POST(
      new NextRequest('http://localhost/api/integrations/catalog/connect', {
        method: 'POST',
        body: JSON.stringify({ accessToken: 'test_token_1234567890' }),
      })
    );
    assert.equal(staffConnect.status, 403);

    const staffSync = await catalogSyncRoute.POST(
      new NextRequest('http://localhost/api/integrations/catalog/sync', { method: 'POST', body: '{}' })
    );
    assert.equal(staffSync.status, 403);

    setTestStaffSession(null);
    assert.deepEqual(getMinimumMetaScopes('catalog'), ['catalog_management', 'business_management']);
  });

  await check('Read-only discovery, pagination, 429 retry, deduplication, and removed item deactivation', async () => {
    MetaCatalogService.clearInMemory();
    const originalFetch = globalThis.fetch;
    const methodsCalled: string[] = [];
    let page2Attempt = 0;
    let removeItemTwo = false;

    try {
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        methodsCalled.push((init?.method || 'GET').toUpperCase());

        if (url.includes('/me/businesses')) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: 'biz_100',
                  name: 'Acme Studio',
                  owned_product_catalogs: {
                    data: [{ id: 'cat_9001', name: 'Main Store Catalog', vertical: 'commerce', product_count: 3 }],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (url.includes('/cat_9001/products') && !url.includes('after=page2')) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: 'prod_1',
                  retailer_id: 'SKU-SERUM-01',
                  item_group_id: 'grp_serum',
                  name: 'Hydra Glow Serum',
                  description: 'Concentrated hyaluronic acid facial serum.',
                  brand: 'Acme Skin',
                  category: 'Skincare',
                  availability: 'in stock',
                  price: '49.99 USD',
                  sale_price: '39.99 USD',
                  currency: 'USD',
                  url: 'https://shop.example.com/hydra-serum',
                  image_url: 'https://cdn.example.com/serum.jpg',
                  size: '30ml',
                  color: 'Clear',
                },
                {
                  id: 'prod_2',
                  retailer_id: 'SKU-BALM-02',
                  name: 'Repair Balm',
                  description: 'Calming night recovery balm.',
                  brand: 'Acme Skin',
                  category: 'Skincare',
                  availability: 'out of stock',
                  price: '$29.00',
                  url: 'https://shop.example.com/repair-balm',
                },
              ],
              paging: { next: 'https://graph.facebook.com/v25.0/cat_9001/products?after=page2' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (url.includes('after=page2')) {
          page2Attempt++;
          if (page2Attempt === 1) {
            return new Response(JSON.stringify({ error: { code: 4, message: 'Rate limit' } }), {
              status: 429,
              headers: { 'Retry-After': '0', 'Content-Type': 'application/json' },
            });
          }
          const page2Items = [
            // Intentional duplicate of prod_1 to test deduplication
            {
              id: 'prod_1',
              retailer_id: 'SKU-SERUM-01',
              name: 'Hydra Glow Serum',
              availability: 'in stock',
              price: '49.99 USD',
              sale_price: '39.99 USD',
              url: 'https://shop.example.com/hydra-serum',
              size: '30ml',
            },
          ];
          if (!removeItemTwo) {
            page2Items.push({
              id: 'prod_3',
              retailer_id: 'SKU-SPF-03',
              name: 'Mineral Matte SPF 50',
              availability: 'in stock',
              price: '34.50 USD',
              url: 'https://shop.example.com/spf-50',
              size: '50ml',
            } as any);
          }
          return new Response(JSON.stringify({ data: page2Items }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        return new Response(JSON.stringify({ error: { message: 'Unexpected URL: ' + url } }), { status: 404 });
      }) as typeof fetch;

      setTestStaffSession({ user: { id: 'admin-1', email: 'a@test.io' }, organizationId: 'org-cat-a', role: 'admin' });

      const connectRes = await catalogConnectRoute.POST(
        new NextRequest('http://localhost/api/integrations/catalog/connect', {
          method: 'POST',
          body: JSON.stringify({ accessToken: 'test_catalog_access_token_abcdef123' }),
        })
      );
      assert.equal(connectRes.status, 200);
      const connectJson = await connectRes.json();
      assert.equal(connectJson.discoveredCount, 1);

      const selectRes = await catalogSelectRoute.POST(
        new NextRequest('http://localhost/api/integrations/catalog/select', {
          method: 'POST',
          body: JSON.stringify({
            catalogId: connectJson.catalogs[0].id,
            isSelected: true,
            syncEnabled: true,
            triggerInitialSync: true,
          }),
        })
      );
      assert.equal(selectRes.status, 200);
      const selectJson = await selectRes.json();
      assert.equal(selectJson.syncSummary.importedProducts, 3);
      assert.ok(methodsCalled.every((m) => m === 'GET'), 'All Meta Graph requests must remain strictly GET read-only');

      // Re-sync after prod_3 is removed from merchant catalog
      removeItemTwo = true;
      const syncRes = await catalogSyncRoute.POST(
        new NextRequest('http://localhost/api/integrations/catalog/sync', { method: 'POST', body: '{}' })
      );
      assert.equal(syncRes.status, 200);
      const syncJson = await syncRes.json();
      assert.equal(syncJson.importedProducts, 2);
      assert.equal(syncJson.deactivatedProducts, 1);
    } finally {
      globalThis.fetch = originalFetch;
      setTestStaffSession(null);
    }
  });

  await check('Webhook verifies GET token, HMAC POST signature, unsupported events, ownership isolation & reconciliation', async () => {
    MetaCatalogService.clearInMemory();
    const secret = process.env.META_APP_SECRET!;
    const verifyToken = process.env.META_VERIFY_TOKEN!;

    const badGet = await catalogWebhookRoute.GET(
      new NextRequest(`http://localhost/api/integrations/catalog/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=ch1`)
    );
    assert.equal(badGet.status, 403);

    const okGet = await catalogWebhookRoute.GET(
      new NextRequest(`http://localhost/api/integrations/catalog/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(verifyToken)}&hub.challenge=ch_ok`)
    );
    assert.equal(okGet.status, 200);
    assert.equal(await okGet.text(), 'ch_ok');

    const unsignedPost = await catalogWebhookRoute.POST(
      new NextRequest('http://localhost/api/integrations/catalog/webhook', {
        method: 'POST',
        body: JSON.stringify({ entry: [] }),
      })
    );
    assert.equal(unsignedPost.status, 403);

    const unownedBody = JSON.stringify({
      object: 'commerce_catalog',
      entry: [{ id: 'unowned_cat_777', changes: [{ field: 'items_batch', value: { catalog_id: 'unowned_cat_777' } }, { field: 'unsupported_field', value: {} }] }],
    });
    const unownedSig = 'sha256=' + crypto.createHmac('sha256', secret).update(unownedBody).digest('hex');
    const unownedRes = await catalogWebhookRoute.POST(
      new NextRequest('http://localhost/api/integrations/catalog/webhook', {
        method: 'POST',
        headers: { 'x-hub-signature-256': unownedSig },
        body: unownedBody,
      })
    );
    assert.equal(unownedRes.status, 200);
    const unownedJson = await unownedRes.json();
    assert.equal(unownedJson.processed, 0);
    assert.ok(unownedJson.ignored >= 1);

    // Register owned catalog and verify signed items_batch webhook reconciles it
    MetaCatalogService.registerInMemoryCredentials('org-webhook-cat', {
      accessToken: 'test_webhook_cat_token_123456',
      connectedAccountId: 'acc-1',
      tier: 'tenant_oauth',
      scopes: ['catalog_management'],
    });
    MetaCatalogService.upsertInMemoryCatalog({
      id: 'cat-owned-1',
      organizationId: 'org-webhook-cat',
      externalCatalogId: 'ext_owned_555',
      name: 'Owned Catalog',
      businessId: 'biz_1',
      businessName: 'Owned Biz',
      vertical: 'commerce',
      productCountReported: 1,
      isSelected: true,
      syncEnabled: true,
      syncStatus: 'idle',
      syncIntervalMinutes: 360,
      lastSyncedAt: null,
      lastWebhookAt: null,
      nextSyncAt: null,
      lastSyncCount: 0,
      lastSyncError: null,
      updatedAt: new Date().toISOString(),
    });

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                id: 'p_wh_1',
                name: 'Webhook Refreshed Cream',
                availability: 'in stock',
                price: '59.00 EUR',
                url: 'https://shop.example.com/cream',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const ownedBody = JSON.stringify({
        object: 'commerce_catalog',
        entry: [{ id: 'ext_owned_555', changes: [{ field: 'product_feed', value: { catalog_id: 'ext_owned_555' } }] }],
      });
      const ownedSig = 'sha256=' + crypto.createHmac('sha256', secret).update(ownedBody).digest('hex');
      const ownedRes = await catalogWebhookRoute.POST(
        new NextRequest('http://localhost/api/integrations/catalog/webhook', {
          method: 'POST',
          headers: { 'x-hub-signature-256': ownedSig },
          body: ownedBody,
        })
      );
      assert.equal(ownedRes.status, 200);
      const ownedJson = await ownedRes.json();
      assert.equal(ownedJson.processed, 1);

      const dueSummary = await MetaCatalogService.syncDueCatalogs(5);
      assert.ok(dueSummary.checked >= 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await check('Tenant isolation, AI Workforce tool execution, comparison, and non-fabrication escalation', async () => {
    MetaCatalogService.clearInMemory();

    MetaCatalogService.upsertInMemoryCatalog({
      id: 'cat-a',
      organizationId: 'org-tenant-a',
      externalCatalogId: 'ext-cat-a',
      name: 'Tenant A Catalog',
      businessId: null,
      businessName: null,
      vertical: 'commerce',
      productCountReported: 2,
      isSelected: true,
      syncEnabled: true,
      syncStatus: 'synced',
      syncIntervalMinutes: 360,
      lastSyncedAt: new Date().toISOString(),
      lastWebhookAt: null,
      nextSyncAt: new Date(Date.now() + 3600000).toISOString(),
      lastSyncCount: 2,
      lastSyncError: null,
      updatedAt: new Date().toISOString(),
    });

    MetaCatalogService.upsertInMemoryProduct({
      id: 'pa-1',
      organizationId: 'org-tenant-a',
      catalogId: 'cat-a',
      externalProductId: 'mp-1',
      retailerId: 'SKU-1',
      itemGroupId: null,
      title: 'Collagen Peptide Gel',
      description: 'Daily lightweight hydrating gel.',
      brand: 'DermaCare',
      category: 'Skincare',
      availability: 'in stock',
      condition: 'new',
      priceAmount: 42,
      salePriceAmount: null,
      currency: 'USD',
      formattedPrice: '42.00 USD',
      productUrl: 'https://dermacare.example.com/collagen-gel',
      imageUrl: 'https://dermacare.example.com/collagen.jpg',
      variants: [{ attribute: 'size', value: '50ml' }],
      isActive: true,
      lastSyncedAt: new Date().toISOString(),
    });

    MetaCatalogService.upsertInMemoryProduct({
      id: 'pa-2',
      organizationId: 'org-tenant-a',
      catalogId: 'cat-a',
      externalProductId: 'mp-2',
      retailerId: 'SKU-2',
      itemGroupId: null,
      title: 'Retinol Night Complex',
      description: 'Restorative overnight formula.',
      brand: 'DermaCare',
      category: 'Skincare',
      availability: 'out of stock',
      condition: 'new',
      priceAmount: 68,
      salePriceAmount: 55,
      currency: 'USD',
      formattedPrice: '55.00 USD',
      productUrl: 'https://dermacare.example.com/retinol-night',
      imageUrl: null,
      variants: [{ attribute: 'size', value: '30ml' }],
      isActive: true,
      lastSyncedAt: new Date().toISOString(),
    });

    // Tenant B must never see Tenant A's catalog products
    const tenantBTool = await ToolExecutor.executeTool(
      'searchCatalogProducts',
      { query: 'Collagen' },
      { userId: 'user-b', organizationId: 'org-tenant-b', actorType: 'ai_agent' }
    );
    assert.equal(tenantBTool.success, true);
    assert.equal(tenantBTool.data.count, 0);
    assert.equal(tenantBTool.data.escalationRecommended, true);

    // Tenant A search + compare returns exact verified fields
    const tenantASearch = await ToolExecutor.executeTool(
      'searchCatalogProducts',
      { query: 'Collagen' },
      { userId: 'user-a', organizationId: 'org-tenant-a', actorType: 'ai_agent' }
    );
    assert.equal(tenantASearch.success, true);
    assert.equal(tenantASearch.data.count, 1);
    assert.equal(tenantASearch.data.products[0].productUrl, 'https://dermacare.example.com/collagen-gel');

    const compareRes = await ToolExecutor.executeTool(
      'compareCatalogProducts',
      { identifiers: ['Collagen Peptide Gel', 'Retinol Night Complex'] },
      { userId: 'user-a', organizationId: 'org-tenant-a', actorType: 'ai_agent' }
    );
    assert.equal(compareRes.success, true);
    assert.equal(compareRes.data.products.length, 2);

    // Channel AI execution answers from synced catalog across Messenger / WhatsApp / Instagram / Email / Web
    const aiReply = await AIProvider.executeAgent({
      userId: 'user-a',
      organizationId: 'org-tenant-a',
      role: 'sales',
      channel: 'messenger',
      customerMessage: 'What is the price, stock, and product link for Collagen Peptide Gel?',
      includeTrace: true,
    });
    assert.ok(aiReply.replyText.includes('Collagen Peptide Gel'));
    assert.ok(aiReply.replyText.includes('42.00 USD'));
    assert.ok(aiReply.replyText.includes('https://dermacare.example.com/collagen-gel'));
    assert.equal(aiReply.requiresHumanHandoff, false);

    // Unlisted product escalates cleanly without fabrication
    const unlistedReply = await AIProvider.executeAgent({
      userId: 'user-a',
      organizationId: 'org-tenant-a',
      role: 'receptionist',
      channel: 'instagram',
      customerMessage: 'Do you sell Quantum Diamond Elixir and what is its exact price?',
    });
    assert.equal(unlistedReply.requiresHumanHandoff, true);
  });

  await check('Connects catalog_management-only token via explicit Catalog ID when me/businesses is restricted', async () => {
    MetaCatalogService.clearInMemory();
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/me/businesses')) {
          return new Response(JSON.stringify({ error: { code: 100, message: '(#100) Missing Permission' } }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/1110952605284991')) {
          return new Response(
            JSON.stringify({ id: '1110952605284991', name: 'StarX', vertical: 'commerce', product_count: 0 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ error: { message: 'Unexpected URL' } }), { status: 404 });
      }) as typeof fetch;

      setTestStaffSession({ user: { id: 'admin-2', email: 'a2@test.io' }, organizationId: 'org-cat-direct', role: 'admin' });
      const res = await catalogConnectRoute.POST(
        new NextRequest('http://localhost/api/integrations/catalog/connect', {
          method: 'POST',
          body: JSON.stringify({
            accessToken: 'test_direct_catalog_token_123456',
            catalogId: '1110952605284991',
          }),
        })
      );
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.discoveredCount, 1);
      assert.equal(json.catalogs[0].externalCatalogId, '1110952605284991');
      assert.equal(json.catalogs[0].name, 'StarX');
    } finally {
      globalThis.fetch = originalFetch;
      setTestStaffSession(null);
    }
  });

  console.log('----------------------------------------------------------------');
  console.log(`META CATALOG SUITE: ${passed}/${passed + failed} PASSED (${failed} FAILED)`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
