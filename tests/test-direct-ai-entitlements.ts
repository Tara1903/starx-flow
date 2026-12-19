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
  const { getOrGenerateConversationSummary } = await import('../src/lib/inbox/conversationIntelligence');
  const previousFrom = supabaseAdmin.from;
  const previousFetch = globalThis.fetch;
  const previousProvider = AIProvider.executeAgent;
  const previousAccess = InboxService.verifyConversationAccess;
  const previousMessages = InboxService.fetchMessages;
  let status = 'expired';
  let workspaceReadFailed = false;
  let providerCalls = 0;
  let cacheWrites = 0;
  globalThis.fetch = async () => { throw new Error('Unexpected network access'); };
  (supabaseAdmin as any).from = (table: string) => {
    const builder: any = {
      select: () => builder, eq: () => builder, is: () => builder, order: () => builder, limit: () => builder,
      update: () => { cacheWrites++; return builder; },
      maybeSingle: async () => ({ data: table === 'organizations' ? (workspaceReadFailed ? null : { settings: {} }) : table === 'subscriptions' ? { plan_id: 'growth', status } : null, error: table === 'organizations' && workspaceReadFailed ? { message: 'fixture unavailable' } : null }),
      then: (resolve: any, reject: any) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return builder;
  };
  (AIProvider as any).executeAgent = async () => { providerCalls++; return { replyText: 'Synthetic reply.', provider: 'fallback', requiresHumanHandoff: false, sources: [] }; };
  (InboxService as any).verifyConversationAccess = async () => ({ authorized: true, conversation: { organization_id: '22222222-2222-4222-8222-222222222222', channel: 'Web' } });
  (InboxService as any).fetchMessages = async () => [{ role: 'user', content: 'Synthetic request' }, { role: 'ai', content: 'Synthetic reply' }];
  setTestStaffSession({ user: { id: '11111111-1111-4111-8111-111111111111', email: 'fixture@example.test' }, organizationId: '22222222-2222-4222-8222-222222222222', role: 'owner' });
  const voiceRequest = () => new NextRequest('http://localhost/api/voice/simulate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Synthetic request' }) });
  const sandboxRequest = () => new NextRequest('http://localhost/api/ai/sandbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Synthetic request', enableTools: false }) });
  const suggestRequest = () => new NextRequest('http://localhost/api/conversations/33333333-3333-4333-8333-333333333333/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  try {
    const voiceExpired = await voice.POST(voiceRequest());
    const suggestExpired = await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) });
    assert.equal(voiceExpired.status, 403);
    assert.equal((await sandbox.POST(sandboxRequest())).status, 403);
    assert.equal(suggestExpired.status, 403);
    await getOrGenerateConversationSummary({ conversationId: '33333333-3333-4333-8333-333333333333', userId: '11111111-1111-4111-8111-111111111111', organizationId: '22222222-2222-4222-8222-222222222222', conversation: {} });
    assert.equal(providerCalls, 0, 'expired workspace must not reach the AI provider');
    assert.equal(cacheWrites, 0, 'read-only summary must not persist');
    status = 'active';
    workspaceReadFailed = true;
    assert.equal((await voice.POST(voiceRequest())).status, 503);
    assert.equal((await sandbox.POST(sandboxRequest())).status, 503);
    assert.equal((await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) })).status, 503);
    await getOrGenerateConversationSummary({ conversationId: '33333333-3333-4333-8333-333333333333', userId: '11111111-1111-4111-8111-111111111111', organizationId: '22222222-2222-4222-8222-222222222222', conversation: {} });
    assert.equal(providerCalls, 0, 'unverifiable entitlement must fail closed');
    assert.equal(cacheWrites, 0, 'unverifiable entitlement must not persist');
    workspaceReadFailed = false;
    assert.equal((await voice.POST(voiceRequest())).status, 200);
    assert.equal((await suggest.POST(suggestRequest(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) })).status, 200);
    assert.equal(providerCalls, 2);
    await getOrGenerateConversationSummary({ conversationId: '33333333-3333-4333-8333-333333333333', userId: '11111111-1111-4111-8111-111111111111', organizationId: '22222222-2222-4222-8222-222222222222', conversation: {} });
    assert.equal(providerCalls, 3, 'active workspace can generate a summary');
    assert.equal(cacheWrites, 1, 'active workspace can cache its summary');
    console.log('PASS: direct AI entry points block expired or unverifiable workspaces and allow active fixture sessions');
  } finally {
    setTestStaffSession(null);
    (supabaseAdmin as any).from = previousFrom;
    (AIProvider as any).executeAgent = previousProvider;
    (InboxService as any).verifyConversationAccess = previousAccess;
    (InboxService as any).fetchMessages = previousMessages;
    globalThis.fetch = previousFetch;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
