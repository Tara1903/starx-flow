import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';

const userId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f25';
const workspace = '20850ef4-53a1-4056-adcf-ccc0dc3d1f26';
const scopeTables = ['conversations', 'appointments', 'orders', 'tasks', 'leads'];
let expectedScope = workspace;
let failOrders = false;
const requests = [];

globalThis.fetch = async input => {
  const url = new URL(input);
  assert.equal(url.origin, 'http://127.0.0.1:9');
  const table = url.pathname.split('/').at(-1);
  requests.push(table);
  const organizationFilter = expectedScope ? `eq.${expectedScope}` : 'is.null';
  if (scopeTables.includes(table)) assert.equal(url.searchParams.get('organization_id'), organizationFilter);
  if (table === 'orders' && failOrders) return Response.json({ message: 'fixture failure' }, { status: 503 });
  if (table === 'consent_logs') {
    assert.equal(url.searchParams.get('leads.organization_id'), organizationFilter);
    return Response.json([{ status: 'opt_in', leads: { organization_id: expectedScope } }]);
  }
  if (table === 'conversations') return Response.json([{
    messages: [{ content: 'Exportable' }, { content: 'Private', is_internal: true }],
  }]);
  return Response.json([]);
};

const { GET } = await import('../src/app/api/gdpr/export/route.ts');
const { setTestStaffSession } = await import('../src/lib/auth/serverAuth.ts');
const request = new Request('http://127.0.0.1:9/api/gdpr/export');
const user = { id: userId };
setTestStaffSession({ user, organizationId: workspace, role: 'agent' });
assert.equal((await GET(request)).status, 403);
assert.deepEqual(requests, []);
setTestStaffSession({ user, organizationId: workspace, role: 'admin' });
const result = await GET(request);
assert.equal(result.status, 200);
assert.equal(result.headers.get('cache-control'), 'private, no-store');
const data = await result.json();
assert.deepEqual(data.consent_logs, [{ status: 'opt_in' }]);
assert.deepEqual(data.conversations[0].messages, [{ content: 'Exportable' }]);
failOrders = true;
assert.equal((await GET(request)).status, 503);
failOrders = false;
expectedScope = null;
setTestStaffSession({ user, organizationId: userId, role: 'owner' });
assert.equal((await GET(request)).status, 200);
console.log('Privacy export fixture passed: workspace roles, personal scope, no caching and read failure.');
