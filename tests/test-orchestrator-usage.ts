import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { personalWorkspace, startFixture, tables } from './user-behavior/fixture.mjs';

process.env.SUPABASE_URL = 'http://127.0.0.1:3242';
process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-test-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';
const originalFetch = globalThis.fetch;
const fixture = await startFixture();
try {
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.origin, 'http://127.0.0.1:3242', 'Fixture allows loopback requests only');
    return originalFetch(input, init);
  };
  const { AIProvider } = await import('../src/lib/ai/provider');
  const { POST } = await import('../src/app/api/chat/route');
  AIProvider.executeAgent = async () => ({
    replyText: 'I’ll ask a staff member to help.',
    confidence: 0.8,
    requiresHumanHandoff: true,
    sources: [],
    model: 'local-fixture',
    provider: 'none',
  });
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
  console.log('Guest chat, AI requests, and AI conversations use the same verified workspace usage ledger.');
} finally {
  globalThis.fetch = originalFetch;
  fixture.closeAllConnections();
  await new Promise<void>(resolve => fixture.close(() => resolve()));
}
