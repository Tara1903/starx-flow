import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';
process.env.META_APP_SECRET = 'fixture_meta_secret_12345';
(process.env as Record<string, string | undefined>).NODE_ENV = 'production';

const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
const { enforceEntitlement } = await import('../src/lib/entitlements/enforceEntitlement');
const { InstagramAdapter } = await import('../src/lib/integrations/instagram/instagramAdapter');
const { FacebookMessengerAdapter } = await import('../src/lib/ingestion/adapters/facebookMessengerAdapter');

const origFrom = supabaseAdmin.from;
const origRpc = supabaseAdmin.rpc;

const orgA = '11111111-1111-4111-8111-111111111111';
const orgB = '22222222-2222-4222-8222-222222222222';
const userA = '33333333-3333-4333-8333-333333333333';
const userB = '44444444-4444-4444-8444-444444444444';

try {
  // 1. Invalid / empty organizationId with omitted requireConfirmedRead must fail closed (503) in production.
  const badOrg = await enforceEntitlement({
    organizationId: 'not-a-uuid',
    userId: userA,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  assert.equal(badOrg.allowed, false);
  assert.equal(badOrg.response.status, 503);

  const emptyOrg = await enforceEntitlement({
    organizationId: '',
    userId: userA,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  assert.equal(emptyOrg.allowed, false);
  assert.equal(emptyOrg.response.status, 503);

  // 2. Instagram: Org A matches primary ID, Org B matches secondaryAccountIds -> must reject ambiguity
  //    AND must NOT fall back to inMemoryConnectedAccounts.
  const quarantined: any[] = [];
  (supabaseAdmin as any).from = (table: string) => {
    let isContains = false;
    const b: any = {
      select: () => b,
      eq: () => b,
      or: () => b,
      contains: () => { isContains = true; return b; },
      limit: () => b,
      insert: async (payload: any) => {
        if (table === 'integration_sync_logs') quarantined.push(payload);
        return { error: null };
      },
      then: (resolve: any, reject: any) => {
        if (table !== 'connected_accounts') return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        const rows = isContains
          ? [{ organization_id: orgB, user_id: userB, account_identifier: '900002', metadata: { secondaryAccountIds: ['900001'] } }]
          : [{ organization_id: orgA, user_id: userA, account_identifier: '900001', metadata: { pageId: '900001' } }];
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
      },
    };
    return b;
  };
  (supabaseAdmin as any).rpc = async () => ({ data: [{ claimed: false }], error: null });

  InstagramAdapter.clearSimulated();
  InstagramAdapter.registerConnectedAccount({
    organizationId: orgA,
    accountIdentifier: '900001',
    pageAccessToken: 'fixture_tok_ig_000000000000',
  });
  const igAdapter = new InstagramAdapter();
  const igRes = await igAdapter.processWebhookEvent({
    object: 'instagram',
    entry: [{
      id: '900001',
      time: Date.now(),
      messaging: [{ sender: { id: 'ig_sender_1' }, recipient: { id: '900001' }, timestamp: Date.now(), message: { mid: 'm_1', text: 'hi' } }],
    }],
  });
  assert.equal(igRes.processedCount, 0);
  assert.equal(igRes.quarantinedCount, 1);
  assert.equal(quarantined.length, 1);

  // 3. Messenger: DB ambiguity rejects even when in-memory page is registered.
  (supabaseAdmin as any).from = () => {
    const b: any = {
      select: () => b,
      eq: () => b,
      limit: () => b,
      then: (resolve: any, reject: any) => Promise.resolve({
        data: [
          { organization_id: orgA, user_id: userA },
          { organization_id: orgB, user_id: userB },
        ],
        error: null,
      }).then(resolve, reject),
    };
    return b;
  };
  FacebookMessengerAdapter.clearSimulated();
  FacebookMessengerAdapter.registerConnectedPage({
    organizationId: orgA,
    userId: userA,
    pageId: '700001',
    pageAccessToken: 'fixture_tok_fb_000000000000',
  });
  const fbAdapter = new FacebookMessengerAdapter();
  const fbEvent = await fbAdapter.normalize({
    object: 'page',
    entry: [{
      id: '700001',
      messaging: [{ sender: { id: 'psid_1' }, recipient: { id: '700001' }, timestamp: Date.now(), message: { mid: 'fb_m1', text: 'hello' } }],
    }],
  });
  assert.ok(fbEvent);
  assert.equal(fbEvent.organizationId, null);
  assert.equal(fbEvent.userId, null);

  // 4. Instagram in-memory ambiguity fails closed when two orgs register candidate IDs.
  InstagramAdapter.clearSimulated();
  InstagramAdapter.registerConnectedAccount({ organizationId: orgA, accountIdentifier: '800001', pageAccessToken: 'fixture_a' });
  InstagramAdapter.registerConnectedAccount({ organizationId: orgB, accountIdentifier: '800002', pageAccessToken: 'fixture_b' });
  (supabaseAdmin as any).from = (table: string) => {
    const b: any = {
      select: () => b, eq: () => b, or: () => b, contains: () => b, limit: () => b,
      insert: async () => ({ error: null }),
      then: (resolve: any, reject: any) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return b;
  };
  const igMemAmb = await igAdapter.processWebhookEvent({
    object: 'instagram',
    entry: [{
      id: '800001',
      time: Date.now(),
      messaging: [{ sender: { id: 'ig_sender_2' }, recipient: { id: '800002' }, timestamp: Date.now(), message: { mid: 'm_2', text: 'hi' } }],
    }],
  });
  assert.equal(igMemAmb.processedCount, 0);
  assert.equal(igMemAmb.quarantinedCount, 1);

  console.log('PASS: invalid-UUID fail-closed entitlement, IG secondaryAccountIds ambiguity, Messenger ambiguity, and IG in-memory ambiguity');
} finally {
  (supabaseAdmin as any).from = origFrom;
  (supabaseAdmin as any).rpc = origRpc;
}
