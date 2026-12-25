import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';

async function main() {
  const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const { InboxService } = await import('../src/lib/inbox/inboxService');
  const { AIProvider } = await import('../src/lib/ai/provider');
  const voice = await import('../src/app/api/voice/simulate/route');
  const sandbox = await import('../src/app/api/ai/sandbox/route');
  const suggest = await import('../src/app/api/conversations/[id]/suggest/route');
  const wallet = await import('../src/app/api/entitlements/route');
  const tasks = await import('../src/app/api/tasks/route');
  const task = await import('../src/app/api/tasks/[id]/route');
  const { getOrGenerateConversationSummary } = await import('../src/lib/inbox/conversationIntelligence');
  const previousFrom = supabaseAdmin.from;
  const previousRpc = supabaseAdmin.rpc;
  const previousFetch = globalThis.fetch;
  const previousProvider = AIProvider.executeAgent;
  const previousAccess = InboxService.verifyConversationAccess;
  const previousMessages = InboxService.fetchMessages;
  let status = 'expired';
  let workspaceReadFailed = false;
  let brokenBillingLink = false;
  let providerCalls = 0;
  let admission = 'admitted';
  let admissionCalls = 0;
  const admittedOperations = new Set<string>();
  const settledOperations = new Set<string>();
  let cacheWrites = 0;
  let walletReadFailed = false;
  globalThis.fetch = async () => { throw new Error('Unexpected network access'); };
  (supabaseAdmin as any).from = (table: string) => {
    const builder: any = {
      select: () => builder, eq: () => builder, is: () => builder, order: () => builder, limit: () => builder, gte: () => builder, or: () => builder,
      update: () => { cacheWrites++; return builder; },
      insert: () => { throw new Error('Read-only task mutation reached storage'); },
      maybeSingle: async () => ({ data: table === 'organizations' ? (workspaceReadFailed ? null : { plan: 'growth', settings: brokenBillingLink ? { billingOrganizationId: '44444444-4444-4444-8444-444444444444' } : {} }) : table === 'subscriptions' ? { plan_id: 'growth', status } : table === 'tasks' ? { id:'33333333-3333-4333-8333-333333333333',user_id:'11111111-1111-4111-8111-111111111111',organization_id:'22222222-2222-4222-8222-222222222222' } : null, error: table === 'organizations' && workspaceReadFailed ? { message: 'fixture unavailable' } : null }),
      then: (resolve: any, reject: any) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return builder;
  };
  (supabaseAdmin as any).rpc = async (name: string, args: any) => {
    if (name === 'get_organization_entitlements_snapshot') {
      return { data: null, error: { code: 'PGRST202', message: 'not implemented in unit stub' } };
    }
    if (name === 'get_usage_period_totals') return { data: [{ metric_type: 'ai_requests', total: 3 }], error: null };
    if (name === 'get_billed_ai_reservation_totals') return { data: [{ reserved_total: 2, reserved_included: 2, legacy_unmetered: 0 }], error: null };
    if (name === 'begin_billed_ai_execution') {
      assert.ok(admittedOperations.has(args.p_operation_id));
      return { data: 'started', error: null };
    }
    if (name === 'settle_billed_ai_turn') {
      assert.ok(admittedOperations.has(args.p_operation_id));
      assert.equal(args.p_outcome, 'fallback');
      assert.ok(!settledOperations.has(args.p_operation_id));
      settledOperations.add(args.p_operation_id);
      return { data: 'settled', error: null };
    }
    if (name === 'get_billed_ai_period_totals') {
      assert.equal(args.p_billing_id, '22222222-2222-4222-8222-222222222222');
      return walletReadFailed ? { data: null, error: { message: 'fixture outage' } } : { data: [{ metric_type: 'ai_requests', total: 8 }], error: null };
    }
    assert.equal(name, 'admit_billed_ai_turn');
    assert.equal(args.p_staff, true);
    assert.equal(args.p_expected_plan, 'growth');
    admissionCalls++;
    if (admission === 'admitted') admittedOperations.add(args.p_operation_id);
    return { data: admission, error: null };
  };
  (AIProvider as any).executeAgent = async () => { providerCalls++; return { replyText: 'Synthetic reply.', provider: 'fallback', requiresHumanHandoff: false, sources: [] }; };
  (InboxService as any).verifyConversationAccess = async () => ({ authorized: true, conversation: { organization_id: '22222222-2222-4222-8222-222222222222', channel: 'Web' } });
  (InboxService as any).fetchMessages = async () => [{ role: 'user', content: 'Synthetic request' }, { role: 'ai', content: 'Synthetic reply' }];
  setTestStaffSession({ user: { id: '11111111-1111-4111-8111-111111111111', email: 'fixture@example.test' }, organizationId: '22222222-2222-4222-8222-222222222222', role: 'owner' });
  const voiceRequest = () => new NextRequest('http://localhost/api/voice/simulate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Synthetic request' }) });
  const sandboxRequest = () => new NextRequest('http://localhost/api/ai/sandbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Synthetic request', enableTools: false }) });
  const suggestRequest = () => new NextRequest('http://localhost/api/conversations/33333333-3333-4333-8333-333333333333/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  const previousVoiceFlag = process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION;
  try {
    // Verify D-603 default-off containment before exercising enabled voice entitlements.
    delete process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION;
    const voiceDisabled = await voice.POST(voiceRequest());
    assert.equal(voiceDisabled.status, 403);
    assert.equal((await voiceDisabled.json()).error?.code, 'FEATURE_DISABLED');
    assert.equal(providerCalls, 0, 'disabled voice simulator must not invoke AI');
    process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION = 'true';
    const voiceExpired = await voice.POST(voiceRequest());
    const suggestExpired = await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) });
    assert.equal(voiceExpired.status, 403);
    assert.equal((await sandbox.POST(sandboxRequest())).status, 403);
    assert.equal(suggestExpired.status, 403);
    await getOrGenerateConversationSummary({ conversationId: '33333333-3333-4333-8333-333333333333', userId: '11111111-1111-4111-8111-111111111111', organizationId: '22222222-2222-4222-8222-222222222222', conversation: {} });
    assert.equal(providerCalls, 0, 'expired workspace must not reach the AI provider');
    assert.equal(cacheWrites, 0, 'read-only summary must not persist');
    const taskCreate=()=>new NextRequest('http://localhost/api/tasks',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:'Synthetic read-only test'})});
    const taskUpdate=()=>new NextRequest('http://localhost/api/tasks/33333333-3333-4333-8333-333333333333',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({status:'completed'})});
    for (const closed of ['cancelled','paused','unpaid','past_due','incomplete']) {
      status = closed;
      assert.equal((await tasks.POST(taskCreate())).status,403);
      assert.equal((await task.PATCH(taskUpdate(),{params:Promise.resolve({id:'33333333-3333-4333-8333-333333333333'})})).status,403);
      assert.equal((await task.DELETE(new NextRequest('http://localhost/api/tasks/33333333-3333-4333-8333-333333333333',{method:'DELETE'}),{params:Promise.resolve({id:'33333333-3333-4333-8333-333333333333'})})).status,403);
      assert.equal((await voice.POST(voiceRequest())).status,403);
      assert.equal((await sandbox.POST(sandboxRequest())).status,403);
      assert.equal((await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) })).status,403);
    }
    assert.equal(providerCalls,0,'Closed paid subscriptions must never invoke AI');
    status = 'active';
    workspaceReadFailed = true;
    assert.equal((await voice.POST(voiceRequest())).status, 503);
    assert.equal((await sandbox.POST(sandboxRequest())).status, 503);
    assert.equal((await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) })).status, 503);
    await getOrGenerateConversationSummary({ conversationId: '33333333-3333-4333-8333-333333333333', userId: '11111111-1111-4111-8111-111111111111', organizationId: '22222222-2222-4222-8222-222222222222', conversation: {} });
    assert.equal(providerCalls, 0, 'unverifiable entitlement must fail closed');
    assert.equal(cacheWrites, 0, 'unverifiable entitlement must not persist');
    workspaceReadFailed = false;
    brokenBillingLink = true;
    assert.equal((await voice.POST(voiceRequest())).status, 503);
    assert.equal((await sandbox.POST(sandboxRequest())).status, 503);
    assert.equal(providerCalls, 0, 'unverified billing inheritance must fail closed');
    brokenBillingLink = false;
    admission = 'limit_reached';
    assert.equal((await voice.POST(voiceRequest())).status, 402);
    assert.equal((await sandbox.POST(sandboxRequest())).status, 402);
    assert.equal((await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) })).status, 402);
    assert.equal(providerCalls, 0);
    admission = 'unavailable';
    assert.equal((await voice.POST(voiceRequest())).status, 503);
    assert.equal(providerCalls, 0);
    admission = 'admitted';
    assert.equal((await voice.POST(voiceRequest())).status, 200);
    assert.equal((await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) })).status, 200);
    assert.equal(providerCalls, 2);
    await getOrGenerateConversationSummary({ conversationId: '33333333-3333-4333-8333-333333333333', userId: '11111111-1111-4111-8111-111111111111', organizationId: '22222222-2222-4222-8222-222222222222', conversation: {} });
    assert.equal(admissionCalls, 7);
    assert.equal(providerCalls, 3, 'active workspace can generate a summary');
    assert.equal(cacheWrites, 1, 'active workspace can cache its summary');
    const walletRequest = new NextRequest('http://localhost/api/entitlements');
    const walletResponse = await wallet.GET(walletRequest);
    assert.equal(walletResponse.status, 200);
    const creditWallet = (await walletResponse.json()).creditWallet;
    assert.equal(creditWallet.includedUsed, 6);
    assert.equal(creditWallet.reservedCredits, 2);
    assert.equal(creditWallet.availableTotal, 9992);
    assert.equal(settledOperations.size, 3);
    walletReadFailed = true;
    assert.equal((await wallet.GET(walletRequest)).status, 503);
    console.log('PASS: direct AI entry points block expired or unverifiable workspaces and allow active fixture sessions');
  } finally {
    if (previousVoiceFlag === undefined) delete process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION;
    else process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION = previousVoiceFlag;
    setTestStaffSession(null);
    (supabaseAdmin as any).from = previousFrom;
    (supabaseAdmin as any).rpc = previousRpc;
    (AIProvider as any).executeAgent = previousProvider;
    (InboxService as any).verifyConversationAccess = previousAccess;
    (InboxService as any).fetchMessages = previousMessages;
    globalThis.fetch = previousFetch;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
