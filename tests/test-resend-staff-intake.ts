import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { NextRequest } from 'next/server';

const key = Buffer.from('local disposable signing bytes');
process.env.RESEND_WEBHOOK_SECRET = 'whsec_' + key.toString('base64');
process.env.RESEND_RECEIVING_API_KEY = 'local-disposable-receive';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-disposable-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';

const org = randomUUID();
const sibling = randomUUID();
const owner = randomUUID();
const recipient = 'intake@example.test';
const sender = 'customer@example.test';
let providerRecipients = [recipient];
let providerStatus = 200;
let providerReads = 0;
let receivedBody = 'Please call about an appointment.';
const db = new PGlite();
const oldFetch = globalThis.fetch;
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table connected_accounts (organization_id uuid, provider text, status text, account_identifier text);
    create table organization_members (organization_id uuid, user_id uuid, role text, created_at timestamptz default now());
    create table provider_webhook_events (id uuid default gen_random_uuid(), provider text, event_id text, event_type text,
      payload_hash text, organization_id uuid, status text, unique(provider, event_id));
    create table conversations (id uuid primary key default gen_random_uuid(), user_id uuid, organization_id uuid,
      customer_name text, customer_email text, channel text, status text, control_mode text, handoff_reason text,
      unread_count integer, last_message text, last_message_at timestamptz, metadata jsonb default '{}'::jsonb);
    create table messages (conversation_id uuid references conversations(id), direction text, role text, content text, status text,
      constraint fixture_write_failure check (content not like '%reject this write%'));
  `);
  await db.query("insert into organization_members values ($1, $2, 'owner'), ($3, $2, 'owner')", [org, owner, sibling]);
  await db.query("insert into connected_accounts values ($1, 'resend_email', 'connected', $2)", [org, recipient]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261130163100_receive_resend_email_for_staff.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261201063343_preserve_inbound_email_subject.sql', import.meta.url), 'utf8'));

  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname === 'api.resend.com') {
      providerReads++;
      assert.equal(init?.method || 'GET', 'GET');
      assert.equal(url.searchParams.get('html_format'), 'cid');
      assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer local-disposable-receive');
      return Response.json({
        id: url.pathname.split('/').at(-1), from: `Customer <${sender}>`, to: providerRecipients,
        subject: 'Appointment', text: receivedBody, headers: { 'in-reply-to': '<unverified-thread@example.test>' },
      }, { status: providerStatus });
    }
    assert.equal(url.href, 'http://127.0.0.1:9/rest/v1/rpc/receive_resend_email_for_staff');
    assert.equal(init?.method, 'POST');
    const args = JSON.parse(String(init?.body));
    try {
      const { rows } = await db.query<{ result: Record<string, string> }>(
        'select public.receive_resend_email_for_staff($1, $2, $3, $4, $5) as result',
        [args.p_email_id, args.p_payload_hash, args.p_recipients, args.p_sender_email, args.p_content],
      );
      return Response.json(rows[0].result);
    } catch {
      return Response.json({ message: 'Fixture write rejected', code: '23514' }, { status: 400 });
    }
  };

  const { POST } = await import('../src/app/api/integrations/email/webhook/route');
  const send = (type: string, id = randomUUID(), to = [recipient], signed = true, text = 'Webhook metadata only') => {
    const raw = JSON.stringify({ type, data: { email_id: id, to, from: sender, text } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const eventId = 'local-fixture';
    const signature = createHmac('sha256', key).update(`${eventId}.${timestamp}.${raw}`).digest('base64');
    return POST(new NextRequest('http://127.0.0.1/api/integrations/email/webhook', {
      method: 'POST', body: raw,
      headers: signed ? { 'svix-id': eventId, 'svix-timestamp': timestamp, 'svix-signature': 'v1,' + signature } : {},
    }));
  };
  assert.equal((await send('email.received', undefined, [recipient], false)).status, 401);
  assert.equal((await send('email.received', undefined, [recipient], true, 'x'.repeat(256 * 1024))).status, 413);
  assert.equal((await send('email.sent')).status, 200);
  assert.equal(providerReads, 0);

  const id = randomUUID();
  assert.deepEqual(await (await send('email.received', id, [recipient.toUpperCase()])).json(), { status: 'processed' });
  assert.deepEqual(await (await send('email.received', id)).json(), { status: 'duplicate_ignored' });
  const inbox = await db.query(`select organization_id, user_id, control_mode, metadata->>'emailSubject' as subject, direction, content
    from conversations join messages on messages.conversation_id = conversations.id`);
  assert.deepEqual(inbox.rows, [{
    organization_id: org, user_id: owner, control_mode: 'human', subject: 'Appointment', direction: 'inbound',
    content: 'Appointment\n\nPlease call about an appointment.',
  }]);

  assert.equal((await send('email.received', undefined, ['unmapped@example.test'])).status, 202);
  providerRecipients = ['unmapped@example.test'];
  assert.equal((await send('email.received', undefined, providerRecipients)).status, 202);
  await db.query("insert into connected_accounts values ($1, 'resend_email', 'connected', $2)", [sibling, 'second@example.test']);
  providerRecipients = [recipient, 'second@example.test'];
  assert.equal((await send('email.received', undefined, providerRecipients)).status, 202);
  providerRecipients = [recipient];

  providerStatus = 503;
  assert.equal((await send('email.received')).status, 500);
  providerStatus = 200;
  const retryId = randomUUID();
  receivedBody = 'reject this write';
  assert.equal((await send('email.received', retryId)).status, 500);
  assert.equal((await db.query('select event_id from provider_webhook_events')).rows.length, 1);
  assert.equal((await db.query('select id from conversations')).rows.length, 1);
  receivedBody = 'Retry after transaction failure.';
  assert.equal((await send('email.received', retryId)).status, 200);

  const privileges = await db.query(`select has_function_privilege('anon', oid, 'execute') as anon,
    has_function_privilege('authenticated', oid, 'execute') as authenticated,
    has_function_privilege('service_role', oid, 'execute') as service
    from pg_proc where proname = 'receive_resend_email_for_staff'`);
  assert.deepEqual(privileges.rows, [{ anon: false, authenticated: false, service: true }]);
  console.log('Resend staff intake passed: signed fixture, fetched content, exact tenant, deduplication, rollback, retry and grants.');
} finally {
  globalThis.fetch = oldFetch;
  await db.close();
}
