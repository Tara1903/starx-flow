import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { CANONICAL_PLANS } from '../src/lib/plans';
import { localizeSystemNotice } from '../src/lib/ai/personality';
import { personalWorkspace, startFixture, tables } from './user-behavior/fixture.mjs';

process.env.SUPABASE_URL = 'http://127.0.0.1:3262';
process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-test-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';
const originalFetch = globalThis.fetch;
const fixture = await startFixture(3262);
try {
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.origin, 'http://127.0.0.1:3262', 'Fixture allows loopback requests only');
    return originalFetch(input, init);
  };
  const { AIProvider } = await import('../src/lib/ai/provider');
  const { POST } = await import('../src/app/api/chat/route');
  let providerCalls = 0;
  AIProvider.executeAgent = async () => {
    providerCalls++;
    return ({
    replyText: 'I’ll ask a staff member to help.',
    confidence: 0.8,
    requiresHumanHandoff: true,
    sources: [],
    model: 'local-fixture',
    provider: 'none',
    });
  };
  const response = await POST(new NextRequest('http://127.0.0.1:3243/api/chat', {
    method: 'POST', body: JSON.stringify({
      organizationId: personalWorkspace.id, message: 'Please let me speak to a human.',
    }),
  }));
  assert.equal(response.status, 200);
  const usage = tables.get('usage_records') || [];
  assert.ok(usage.length >= 3);
  for (const metric of ['web_chat_messages', 'ai_requests', 'ai_conversations']) {
    const events = usage.filter(row => row.metric_type === metric);
    assert.equal(events.length, 1, metric);
    assert.equal(events[0].organization_id, personalWorkspace.id, metric);
    assert.equal(events[0].quantity, 1, metric);
  }
  assert.equal(providerCalls, 1);
  const filled = tables.get('usage_records') || [];
  const limit = CANONICAL_PLANS.starter.limits.ai_conversations;
  const used = filled.filter(row => row.metric_type === 'ai_conversations')
    .reduce((total, row) => total + row.quantity, 0);
  assert.ok(limit > used);
  filled.push({
    user_id: filled[0].user_id, organization_id: personalWorkspace.id,
    metric_type: 'ai_conversations', quantity: limit - used, recorded_at: new Date().toISOString(),
  });
  tables.set('usage_records', filled);
  const limited = await POST(new NextRequest('http://127.0.0.1:3243/api/chat', {
    method: 'POST', body: JSON.stringify({
      organizationId: personalWorkspace.id, message: 'Can you answer another question?',
    }),
  }));
  assert.equal(limited.status, 200);
  const limitedBody = await limited.json();
  assert.equal(limitedBody.requiresHandoff, true);
  assert.equal(limitedBody.reply, localizeSystemNotice('handoff_suffix', 'en'));
  assert.equal(providerCalls, 1, 'Quota handoff must not invoke AI provider');
  assert.equal((tables.get('usage_records') || []).filter(row => row.metric_type === 'ai_requests').length, 1);
  console.log('Guest chat and AI usage share a workspace ledger; exhausted AI quota hands off without provider execution.');
} finally {
  globalThis.fetch = originalFetch;
  fixture.closeAllConnections();
  await new Promise<void>(resolve => fixture.close(() => resolve()));
}
