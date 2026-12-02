import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';

const orgId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f24';
const userId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f25';
const leadId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f26';
let failMemories = true;
const mutations = [];
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  assert.equal(url.origin, 'http://127.0.0.1:9');
  const table = url.pathname.split('/').at(-1);
  if (table === 'organization_members') {
    assert.equal(url.searchParams.get('organization_id'), `in.(${orgId})`);
    assert.equal(url.searchParams.get('user_id'), `neq.${userId}`);
    return Response.json([{ organization_id: orgId }]);
  }
  if (table !== 'consent_logs') assert.equal(url.searchParams.get('organization_id'), `eq.${orgId}`);
  assert.equal(url.searchParams.get(table === 'leads' ? 'id' : 'lead_id'), `eq.${leadId}`);
  if (options.method === 'GET') {
    assert.equal(table, 'leads');
    return Response.json([{ id: leadId, organization_id: orgId }]);
  }
  mutations.push(table);
  if (table === 'agent_memories' && failMemories) {
    return Response.json({ code: 'fixture_failure' }, { status: 503 });
  }
  if (table === 'orders') assert.equal(JSON.parse(options.body).customer_email, null);
  return new Response(null, { status: 204 });
};

const { setTestStaffSession } = await import('../src/lib/auth/serverAuth.ts');
const { POST } = await import('../src/app/api/gdpr/delete/route.ts');
const request = () => new Request('http://127.0.0.1:9/api/gdpr/delete', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ confirmErasure: true, scope: 'customer', leadId }),
});

setTestStaffSession({ organizationId: orgId, user: { id: userId }, role: 'agent' });
assert.equal((await POST(request())).status, 403);
assert.deepEqual(mutations, []);
setTestStaffSession({ organizationId: orgId, user: { id: userId }, role: 'admin' });
const incomplete = await POST(request());
assert.equal(incomplete.status, 503);
assert.match((await incomplete.json()).error, /Retry from the same workspace/);
assert.equal(mutations.at(-1), 'agent_memories');
assert.ok(!mutations.includes('leads'));
failMemories = false;
const retried = await POST(request());
assert.equal(retried.status, 200);
assert.equal((await retried.json()).success, true);
assert.equal(mutations.at(-1), 'leads');
const beforeAccountRequest = mutations.length;
setTestStaffSession({ organizationId: orgId, user: { id: userId }, role: 'owner',
  memberships: [{ organization_id: orgId, role: 'owner' }] });
const accountRequest = new Request('http://127.0.0.1:9/api/gdpr/delete', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ confirmErasure: true, scope: 'account' }),
});
assert.equal((await POST(accountRequest)).status, 409);
assert.equal(mutations.length, beforeAccountRequest);
console.log('Customer erasure permission and retry fixture passed.');
