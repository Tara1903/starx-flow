import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-disposable-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';

const admin = randomUUID();
const workspace = randomUUID();
let profileRole = 'member';
let logReads = 0;
const previousFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  assert.equal(url.origin, 'http://127.0.0.1:9');
  if (url.pathname === '/auth/v1/user') {
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer local-disposable-token');
    return Response.json({ id: admin, email: 'operator@example.test', aud: 'authenticated', role: 'authenticated' });
  }
  if (url.pathname.endsWith('/profiles')) return Response.json({ role: profileRole });
  if (url.pathname.endsWith('/audit_logs')) {
    logReads++;
    assert.equal(url.searchParams.get('limit'), '50');
    assert.match(url.searchParams.get('select') || '', /organization_id,actor_id,actor_type,action/);
    assert.doesNotMatch(url.searchParams.get('select') || '', /changes|ip_address|user_agent/);
    return Response.json([{ id: randomUUID(), organization_id: workspace, actor_id: admin,
      actor_type: 'user', action: 'appointment.updated', target_type: 'appointment', target_id: 'fixture',
      created_at: '2026-12-01T00:00:00Z' }]);
  }
  throw new Error(`Unexpected fixture request ${url}`);
};

try {
  const { GET } = await import('../src/app/api/admin/audit/route');
  const get = (authorized = true) => GET(new NextRequest('http://127.0.0.1/api/admin/audit', {
    headers: authorized ? { Authorization: 'Bearer local-disposable-token' } : {},
  }));
  assert.equal((await get(false)).status, 401);
  assert.equal((await get()).status, 403);
  assert.equal(logReads, 0);
  profileRole = 'super_admin';
  const result = await get();
  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.administrator, 'operator@example.test');
  assert.equal(body.events.length, 1);
  assert.equal(body.events[0].organization_id, workspace);
  assert.equal(logReads, 1);
  console.log('Admin audit passed: role gate, bounded real event query, no sensitive payload exposure.');
} finally {
  globalThis.fetch = previousFetch;
}
