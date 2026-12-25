import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';
process.env.CREDENTIAL_VAULT_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.WHATSAPP_WABA_ID = 'platform-global-waba';
process.env.WHATSAPP_AUTONOMOUS_REPLY = 'true';
(process.env as Record<string, string | undefined>).NODE_ENV = 'production';

const { supabaseAdmin, isSupabaseAdminConfigured } = await import('../src/lib/supabaseAdmin');
const { CredentialEncryption } = await import('../src/lib/security/encryption');
const { WhatsAppCloudProvider } = await import('../src/lib/integrations/whatsapp/whatsappCloudProvider');
const { enforceEntitlement } = await import('../src/lib/entitlements/enforceEntitlement');
const { runSchedulerRetention } = await import('../src/lib/jobs/schedulerRetention');

assert.equal(isSupabaseAdminConfigured, true);

const origFrom = supabaseAdmin.from;
const origRpc = supabaseAdmin.rpc;
const origFetch = globalThis.fetch;

const victimOrg = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherOrg = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const attackerUser = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const victimUser = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const victimRow = {
  organization_id: victimOrg,
  user_id: victimUser,
  status: 'connected',
  account_identifier: '15551234567',
  encrypted_credentials: CredentialEncryption.encrypt({
    phone_number_id: '15551234567',
    access_token: 'fixture_victim_token_00000000000000000000',
  }),
  metadata: { autonomous_ai_enabled: false },
};

let webhookRows: any[] = [];
const recordedOrgFilters: unknown[] = [];

try {
  globalThis.fetch = async () => { throw new Error('Unexpected network call'); };
  (supabaseAdmin as any).from = (table: string) => {
    const filters: Record<string, unknown> = {};
    const b: any = {
      select: () => b,
      eq: (col: string, val: unknown) => {
        filters[col] = val;
        if (table === 'connected_accounts' && col === 'organization_id') recordedOrgFilters.push(val);
        return b;
      },
      in: () => b,
      limit: () => b,
      maybeSingle: async () => {
        if (table === 'organization_members') {
          return {
            data: filters.organization_id === victimOrg && filters.user_id === victimUser
              ? { organization_id: victimOrg }
              : null,
            error: null,
          };
        }
        if (table === 'connected_accounts') {
          if (filters.organization_id && filters.organization_id !== victimOrg) {
            return { data: null, error: null };
          }
          return { data: victimRow, error: null };
        }
        return { data: null, error: null };
      },
      then: (resolve: any, reject: any) =>
        Promise.resolve({ data: table === 'connected_accounts' ? webhookRows : [], error: null }).then(resolve, reject),
    };
    return b;
  };

  // 1. Cross-tenant phoneNumberId lookup isolation
  assert.equal(await WhatsAppCloudProvider.resolveWorkspaceCredentials({ phoneNumberId: '15551234567' }), null);
  assert.equal(await WhatsAppCloudProvider.resolveWorkspaceCredentials({ phoneNumberId: '15551234567', userId: attackerUser }), null);
  assert.equal(await WhatsAppCloudProvider.resolveWorkspaceCredentials({ phoneNumberId: '15551234567', organizationId: otherOrg }), null);
  assert.ok(recordedOrgFilters.includes(otherOrg), 'phoneNumberId query must filter organization_id in Postgres');
  const own = await WhatsAppCloudProvider.resolveWorkspaceCredentials({ phoneNumberId: '15551234567', userId: victimUser });
  assert.equal(own?.organizationId, victimOrg);
  assert.equal(own?.wabaId, null, 'Customer workspace must not inherit global WHATSAPP_WABA_ID');

  // 2. Webhook ambiguity & autonomous AI opt-out preservation
  webhookRows = [victimRow];
  const single = await WhatsAppCloudProvider.resolveWebhookWorkspace('15551234567');
  assert.equal(single.organizationId, victimOrg);
  assert.equal(single.autonomousAiEnabled, false, 'DB opt-out must not be overridden by global env');
  webhookRows = [victimRow, { ...victimRow, organization_id: otherOrg }];
  const ambiguous = await WhatsAppCloudProvider.resolveWebhookWorkspace('15551234567');
  assert.equal(ambiguous.organizationId, null);
  assert.equal(ambiguous.autonomousAiEnabled, false);
  webhookRows = [];
  const missing = await WhatsAppCloudProvider.resolveWebhookWorkspace('15559999999');
  assert.equal(missing.organizationId, null);
  assert.equal(missing.autonomousAiEnabled, false);

  // 3. enforceEntitlement production default fail-closed when requireConfirmedRead is omitted
  (supabaseAdmin as any).rpc = async () => ({ data: null, error: { code: '57014', message: 'fixture outage' } });
  const ent = await enforceEntitlement({
    organizationId: victimOrg,
    userId: victimUser,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  assert.equal(ent.allowed, false);
  assert.equal(ent.response.status, 503);

  // 4. runSchedulerRetention drains receipts across batches and reports pruned=false if backlog remains
  const seenInclude: boolean[] = [];
  const script = [
    { busy: false, cronDeleted: 0, receiptsDeleted: 1000 },
    { busy: false, cronDeleted: 0, receiptsDeleted: 1000 },
    { busy: false, cronDeleted: 0, receiptsDeleted: 1000 },
  ];
  (supabaseAdmin as any).rpc = (_name: string, args: { p_include_receipts: boolean }) => ({
    abortSignal: async () => {
      seenInclude.push(args.p_include_receipts);
      return { data: script[seenInclude.length - 1], error: null };
    },
  });
  const pending = await runSchedulerRetention(Date.now() + 20000);
  assert.deepEqual(seenInclude, [true, true, true]);
  assert.equal(pending.receiptsDeleted, 3000);
  assert.equal(pending.pruned, false);

  const drained: boolean[] = [];
  const script2 = [
    { busy: false, cronDeleted: 0, receiptsDeleted: 1000 },
    { busy: false, cronDeleted: 0, receiptsDeleted: 250 },
  ];
  (supabaseAdmin as any).rpc = (_name: string, args: { p_include_receipts: boolean }) => ({
    abortSignal: async () => {
      drained.push(args.p_include_receipts);
      return { data: script2[drained.length - 1], error: null };
    },
  });
  const done = await runSchedulerRetention(Date.now() + 20000);
  assert.deepEqual(drained, [true, true]);
  assert.equal(done.receiptsDeleted, 1250);
  assert.equal(done.pruned, true);

  console.log('PASS: WhatsApp isolation, webhook ambiguity, fail-closed entitlement default, and retention backlog semantics');
} finally {
  (supabaseAdmin as any).from = origFrom;
  (supabaseAdmin as any).rpc = origRpc;
  globalThis.fetch = origFetch;
}
