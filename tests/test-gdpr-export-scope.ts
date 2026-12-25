import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';

const workspace = randomUUID();
const user = randomUUID();
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
const previousFetch = globalThis.fetch;
let failMemories = false;
let exportScope = workspace;
const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
const { GET } = await import('../src/app/api/gdpr/export/route');
function request() {
  setTestStaffSession({ user: { id: user }, organizationId: exportScope, role: 'owner' });
  return GET(new NextRequest('http://localhost/api/gdpr/export'));
}
try {
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.origin, 'http://127.0.0.1:9');
    const table = url.pathname.split('/').at(-1);
    if (table === 'profiles') return Response.json({ id: user });
    if (table === 'execution_logs') {
      if (url.searchParams.get('organization_id') === 'eq.' + workspace) {
        assert.equal(exportScope, workspace);
        return Response.json([{ id: 'direct-log' }]);
      }
      assert.equal(url.searchParams.get('select'), '*,workflows!inner(organization_id)');
      assert.equal(url.searchParams.get('organization_id'), 'is.null');
      assert.equal(url.searchParams.get('workflows.organization_id'), exportScope === workspace ? 'eq.' + workspace : 'is.null');
      if (exportScope === user) {
        assert.equal(url.searchParams.get('user_id'), 'eq.' + user);
        assert.equal(url.searchParams.get('workflows.user_id'), 'eq.' + user);
      }
      return Response.json([{ id: 'scoped-log', workflows: { organization_id: exportScope === workspace ? workspace : null } }]);
    }
    if (table === 'conversations') return Response.json([{ messages: [{ content: 'public' }, { content: 'private', is_internal: true }] }]);
    if (table === 'sxie_memories' && failMemories) return Response.json({ message: 'Fixture read failed' }, { status: 503 });
    return Response.json([]);
  };
  const response = await request();
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.organization_id, workspace);
  assert.deepEqual(data.execution_logs, [{ id: 'direct-log' }, { id: 'scoped-log' }]);
  assert.deepEqual(data.conversations[0].messages, [{ content: 'public' }]);
  failMemories = true;
  assert.equal((await request()).status, 503);
  failMemories = false;
  exportScope = user;
  const personal = await request();
  assert.equal(personal.status, 200);
  assert.deepEqual((await personal.json()).execution_logs, [{ id: 'scoped-log' }]);
  console.log('GDPR export passed: workspace and personal workflow scope, note isolation, and fail-closed memory read.');
} finally {
  setTestStaffSession(null);
  globalThis.fetch = previousFetch;
}
