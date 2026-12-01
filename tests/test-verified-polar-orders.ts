import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const secret = 'local-disposable-polar-signing-secret';
const product = randomUUID();
process.env.POLAR_WEBHOOK_SECRET = secret;
process.env.POLAR_PRODUCT_STARTER = product;
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
const user = randomUUID();
const workspace = randomUUID();
const order = randomUUID();
const subscription = randomUUID();
const now = new Date().toISOString();
const oldFetch = globalThis.fetch;
const db = new PGlite();
let failedStorage = false;
let rpcCalls = 0;
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table organizations(id uuid primary key);
    create table organization_members(organization_id uuid, user_id uuid, role text);
    create table polar_webhook_events (
      id uuid default gen_random_uuid() primary key, event_id text not null unique, event_type text,
      status text, received_at timestamptz, processed_at timestamptz, error_message text
    );
    create table subscriptions (id uuid default gen_random_uuid() primary key, user_id uuid, organization_id uuid, polar_subscription_id text);
    create table invoices (
      id uuid default gen_random_uuid() primary key, user_id uuid, subscription_id uuid, billing_provider text,
      polar_order_id text, amount numeric, currency text, status text, paid_at timestamptz,
      created_at timestamptz default now()
    );
    create unique index invoices_order_id on invoices(polar_order_id) where polar_order_id is not null;
  `);
  await db.query('insert into organizations(id) values ($1)', [workspace]);
  await db.query("insert into organization_members values ($1,$2,'owner')", [workspace, user]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261130170800_record_verified_polar_paid_orders.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261201063916_bind_polar_order_receipts_to_workspaces.sql', import.meta.url), 'utf8'));

  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.href, 'http://127.0.0.1:9/rest/v1/rpc/record_verified_polar_workspace_order');
    rpcCalls++;
    if (failedStorage) return Response.json({ message: 'Fixture storage unavailable' }, { status: 503 });
    const args = JSON.parse(String(init?.body));
    try {
      const { rows } = await db.query<{ result: Record<string, string> }>(
        'select public.record_verified_polar_workspace_order($1, $2, $3, $4, $5, $6, $7, $8) as result',
        [args.p_event_id, args.p_order_id, args.p_user_id, args.p_organization_id, args.p_subscription_id, args.p_total_minor, args.p_currency, args.p_paid_at],
      );
      return Response.json(rows[0].result);
    } catch {
      return Response.json({ message: 'Fixture rejected order' }, { status: 400 });
    }
  };
  const { processPolarWebhook } = await import('../src/lib/polarWebhookHandler');
  const event = {
    id: order, paid: true, status: 'paid', product_id: product, subscription_id: subscription,
    total_amount: 2768, currency: 'usd', customer: { external_id: user }, metadata: { user_id: user, tenant_id: workspace },
  };
  const send = (eventId: string, attributes: object = {}, signed = true) => {
    const body = JSON.stringify({ type: 'order.paid', timestamp: now, data: { ...event, ...attributes } });
    const seconds = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', secret).update(`${eventId}.${seconds}.${body}`).digest('base64');
    return processPolarWebhook(new Request('http://127.0.0.1/api/billing/webhook', {
      method: 'POST', body, headers: {
        'webhook-id': eventId, 'webhook-timestamp': seconds, 'webhook-signature': signed ? 'v1,' + signature : '',
      },
    }));
  };
  assert.equal((await send('unsigned', {}, false)).status, 403);
  assert.equal((await send('unpaid', { paid: false })).status, 422);
  assert.equal((await send('missing-total', { total_amount: undefined })).status, 422);
  assert.equal((await send('wrong-currency', { currency: 'eur' })).status, 422);
  assert.equal((await send('other-buyer', { metadata: { user_id: randomUUID() } })).status, 422);
  assert.equal((await send('missing-workspace', { metadata: { user_id: user } })).status, 422);
  assert.equal((await send('other-workspace', { metadata: { user_id: user, tenant_id: randomUUID() } })).status, 500);
  assert.equal((await send('other-product', { product_id: randomUUID() })).status, 202);
  assert.equal(rpcCalls, 1);

  assert.deepEqual(await (await send('first-delivery')).json(), { received: true, duplicate: false });
  assert.deepEqual(await (await send('first-delivery')).json(), { received: true, duplicate: true });
  assert.deepEqual(await (await send('redelivery-new-id')).json(), { received: true, duplicate: true });
  assert.equal((await send('mismatch', { total_amount: 2770 })).status, 500);
  assert.deepEqual((await db.query('select user_id, organization_id, amount::text, currency, status from invoices')).rows, [
    { user_id: user, organization_id: workspace, amount: '27.6800000000000000', currency: 'USD', status: 'paid' },
  ]);
  assert.equal((await db.query("select id from polar_webhook_events where event_id = 'mismatch'")).rows.length, 0);
  assert.equal((await db.query('select id from subscriptions')).rows.length, 0);

  const secondOrder = randomUUID();
  failedStorage = true;
  assert.equal((await send('retry', { id: secondOrder, total_amount: 0 })).status, 500);
  failedStorage = false;
  assert.deepEqual(await (await send('retry', { id: secondOrder, total_amount: 0 })).json(), { received: true, duplicate: false });
  const { rows: [free] } = await db.query('select amount = 0 as exact_zero from invoices where polar_order_id = $1', [secondOrder]);
  assert.deepEqual(free, { exact_zero: true });
  await db.query('insert into subscriptions(user_id, organization_id, polar_subscription_id) values ($1,$2,$3)',
    [user, workspace, subscription]);
  assert.equal((await db.query('select id from invoices where subscription_id is not null')).rows.length, 2);
  console.log('Polar paid order passed: signed fixture, exact workspace total, order-first linking, durable replay, rollback and retry.');
} finally {
  globalThis.fetch = oldFetch;
  await db.close();
}
