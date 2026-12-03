import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';

// Set disposable configuration before importing the clients. Never load .env files here.
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-disposable-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
process.env.RESEND_API_KEY = 'local-disposable-resend';

const organizationId = randomUUID();
const ownerId = randomUUID();
const conversationId = randomUUID();
const leadId = randomUUID();
const recipient = 'customer@example.test';
let providerStatus = 200;
let rejectMessageWrite = false;
let providerCalls = 0;
let providerRecipient = '';
let messageStatus = '';
let savedMessage = false;
let retryJobs = 0;
let emailAdmission: 'admitted' | 'limit_reached' = 'admitted';

const oldFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init?.method || 'GET';
  if (url.hostname === 'api.resend.com') {
    providerCalls++;
    assert.equal(method, 'POST');
    const body = JSON.parse(String(init?.body));
    providerRecipient = body.to[0];
    assert.match(body.subject, /^Re: Appointment request$/);
    assert.equal(body.text, 'We have a time available.');
    assert.match(new Headers(init?.headers).get('Idempotency-Key') || '', /^staff-email:/);
    return Response.json(providerStatus === 200 ? { id: 'provider-receipt-1' } : { message: 'Unavailable' }, { status: providerStatus });
  }
  assert.equal(url.origin, 'http://127.0.0.1:9');
  const table = url.pathname.split('/').at(-1);
  if (table === 'conversations' && method === 'GET') return Response.json({
    id: conversationId, user_id: ownerId, organization_id: organizationId, lead_id: leadId,
    customer_name: 'Customer', customer_email: recipient, customer_phone: '+15555550101',
    channel: 'Email', status: 'needs_attention', last_message: 'Appointment request\n\nPlease call.',
    metadata: { emailSubject: 'Appointment request' },
  });
  if (table === 'messages' && method === 'POST') {
    if (rejectMessageWrite) return Response.json({ code: '23514', message: 'Fixture write rejected' }, { status: 400 });
    savedMessage = true;
    messageStatus = JSON.parse(String(init?.body)).status;
    return Response.json(null, { status: 201 });
  }
  if (table === 'messages' && method === 'PATCH') {
    messageStatus = JSON.parse(String(init?.body)).status;
    return Response.json(null);
  }
  if (table === 'conversations' && method === 'PATCH') return Response.json(null);
  if (table === 'email_threads' && method === 'POST') return Response.json(null, { status: 201 });
  if (table === 'email_threads' && method === 'GET') return Response.json([]);
  if (table === 'organization_members' && method === 'GET') return Response.json({ user_id: ownerId });
  if (table === 'organizations' && method === 'GET') return Response.json({ plan: 'starter' });
  if (table === 'admit_workspace_outbound_message' && method === 'POST') return Response.json(emailAdmission);
  if (table === 'record_usage_event' && method === 'POST') return Response.json(true);
  if (table === 'receptionist_jobs' && method === 'POST') {
    retryJobs++;
    return Response.json({ id: randomUUID(), organization_id: organizationId,
      job_type: 'delivery_retry', target_id: conversationId, channel: 'email',
      recipient, payload: JSON.parse(String(init?.body)).payload, status: 'pending' });
  }
  throw new Error(`Unexpected fixture request: ${method} ${url}`);
};

try {
  const { InboxService } = await import('../src/lib/inbox/inboxService');
  const post = () => InboxService.postMessage({
    conversationId, userId: ownerId, organizationId, role: 'human', content: 'We have a time available.',
  });

  rejectMessageWrite = true;
  await assert.rejects(post(), /persist conversation message/);
  assert.equal(providerCalls, 0, 'No external email before durable message write');

  rejectMessageWrite = false;
  providerStatus = 503;
  const failed = await post();
  assert.equal(savedMessage, true);
  assert.equal(failed.delivery?.success, false);
  assert.equal(failed.message.status, 'failed');
  assert.equal(messageStatus, 'failed');
  assert.equal(retryJobs, 1);
  assert.equal(providerRecipient, recipient, 'The verified email wins over a phone field');

  providerStatus = 200;
  const sent = await post();
  assert.equal(sent.delivery?.success, true);
  assert.equal(sent.message.status, 'sent');
  assert.equal(messageStatus, 'sent');
  assert.equal(providerCalls, 2);

  emailAdmission = 'limit_reached';
  const limited = await post();
  assert.equal(limited.delivery?.success, false);
  assert.equal(providerCalls, 2, 'Exhausted email quota must stop before the provider');
  assert.equal(retryJobs, 1, 'Monthly limit is not a transient delivery failure');

  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const { POST: directSend } = await import('../src/app/api/integrations/email/send/route');
  setTestStaffSession({ user: { id: ownerId, email: 'owner@example.test' }, organizationId, role: 'owner' });
  try {
    const request = (to: string) => new NextRequest('http://127.0.0.1/api/integrations/email/send', {
      method: 'POST', body: JSON.stringify({ to, subject: 'Appointment request', text: 'Follow-up', conversationId }),
    });
    assert.equal((await directSend(request('other@example.test'))).status, 403);
    assert.equal(providerCalls, 2, 'A mismatched conversation recipient cannot trigger provider delivery');
    delete process.env.RESEND_API_KEY;
    assert.equal((await directSend(request(recipient))).status, 502);
    assert.equal(providerCalls, 2, 'Missing provider must not report simulated delivery');
  } finally {
    setTestStaffSession(null);
  }
  console.log('Staff email reply passed: durable write gate, provider failure and retry, verified recipient, provider receipt.');
} finally {
  globalThis.fetch = oldFetch;
}
