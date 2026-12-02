import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';

const organizationId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f24';
const entityId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f25';
const now = new Date().toISOString();
const sent = [];
let revoked;
let deny = false;

globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (url.toString() === 'https://oauth2.googleapis.com/token') {
    const [, encoded] = options.body.get('assertion').split('.');
    const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString());
    assert.equal(claims.scope, 'https://www.googleapis.com/auth/firebase.messaging');
    return Response.json({ access_token: 'fixture-oauth', expires_in: 3600 });
  }
  if (url.toString() === 'https://fcm.googleapis.com/v1/projects/starx-fixture/messages:send') {
    const message = JSON.parse(options.body).message;
    assert.equal(message.data.organizationId, organizationId);
    assert.equal(message.data.route, 'starxflow://inbox/' + entityId);
    assert.equal(message.notification, undefined);
    assert.ok(!JSON.stringify(message).includes('Sensitive customer'));
    sent.push(message.token);
    if (message.token === 'expired') return Response.json({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 });
    if (deny) return Response.json({ error: { status: 'UNAVAILABLE' } }, { status: 503 });
    return Response.json({ name: 'projects/starx-fixture/messages/fixture-message' });
  }
  assert.equal(url.origin, 'http://127.0.0.1:9');
  assert.equal(url.searchParams.get('organization_id'), 'eq.' + organizationId);
  if (url.pathname.endsWith('/mobile_push_devices') && options.method === 'GET') {
    assert.equal(url.searchParams.get('enabled'), 'eq.true');
    assert.equal(url.searchParams.get('notify_handoffs'), 'eq.true');
    assert.equal(url.searchParams.get('revoked_at'), 'is.null');
    return Response.json([
      { token: 'eligible', user_id: 'member', updated_at: now },
      { token: 'expired', user_id: 'member', updated_at: now },
      { token: 'no-longer-member', user_id: 'removed', updated_at: now },
    ]);
  }
  if (url.pathname.endsWith('/mobile_push_devices') && options.method === 'PATCH') {
    assert.equal(url.searchParams.get('updated_at'), 'eq.' + now);
    assert.equal(JSON.parse(options.body).enabled, false);
    revoked = url.searchParams.get('token');
    return new Response(null, { status: 204 });
  }
  if (url.pathname.endsWith('/organization_members')) return Response.json([{ user_id: 'member' }]);
  assert.fail('Unexpected Android push fixture request');
};

const { sendAndroidAlert } = await import('../src/lib/mobile/androidPushDelivery.ts');
const job = {
  id: 'demo-id', organizationId, targetId: entityId,
  claimExpiresAt: new Date(Date.now() + 60_000).toISOString(),
  payload: { androidAlertType: 'human_handoff', customerName: 'Sensitive customer' },
};
delete process.env.FCM_SERVICE_ACCOUNT_JSON;
assert.equal((await sendAndroidAlert(job)).success, false);
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({
  project_id: 'starx-fixture',
  client_email: 'fixture@example.test',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
});
assert.equal((await sendAndroidAlert(job)).success, true);
assert.deepEqual(sent, ['eligible', 'expired']);
assert.equal(revoked, 'eq.expired');
deny = true;
assert.equal((await sendAndroidAlert(job)).success, false);
assert.equal((await sendAndroidAlert({ ...job, claimExpiresAt: now })).success, false);
console.log('Android push fixture verified current membership, private payloads, receipts, retry and token revocation.');
