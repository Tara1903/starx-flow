import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { authenticateStaffRequest } from '../src/lib/auth/serverAuth';
import { supabaseAdmin } from '../src/lib/supabaseAdmin';
import { WebChatAdapter } from '../src/lib/ingestion/adapters/webChatAdapter';
import * as paymentRoute from '../src/app/api/payments/[token]/route';

async function run() {
  const originalGetUser = supabaseAdmin.auth.getUser;
  const originalFrom = supabaseAdmin.from;
  const memberships = [
    { organization_id: 'business-owned', role: 'owner' },
    { organization_id: 'business-staff', role: 'member' },
  ];
  supabaseAdmin.auth.getUser = (async () => ({ data: { user: { id: 'synthetic-user' } }, error: null })) as typeof originalGetUser;
  supabaseAdmin.from = (() => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      then: (resolve: (value: unknown) => void) => Promise.resolve({ data: memberships, error: null }).then(resolve),
    };
    return query;
  }) as unknown as typeof originalFrom;
  try {
    const request = new NextRequest('http://localhost/api/settings/profile', {
      headers: { authorization: 'Bearer synthetic-staff-session' },
    });
    const staff = await authenticateStaffRequest(request, { targetOrganizationId: 'business-staff' });
    assert.equal(staff.authenticated && staff.session.role, 'agent');
    const owner = await authenticateStaffRequest(request, { targetOrganizationId: 'business-owned' });
    assert.equal(owner.authenticated && owner.session.role, 'owner');
    const restricted = await authenticateStaffRequest(request, { targetOrganizationId: 'business-staff', requiredRole: 'admin' });
    assert.equal(!restricted.authenticated && restricted.status, 403);
  } finally {
    supabaseAdmin.auth.getUser = originalGetUser;
    supabaseAdmin.from = originalFrom;
  }

  const adapter = new WebChatAdapter();
  const visitor = { message: 'What are your hours?', visitorEmail: 'guest@example.test', visitorPhone: '+12025550101', sessionId: 'guest-local' };
  const first = await adapter.normalize(visitor);
  const second = await adapter.normalize(visitor);
  assert.ok(first && second);
  assert.equal(first.sender.email, null);
  assert.equal(first.sender.phone, null);
  assert.notEqual(first.sender.identifier, second.sender.identifier);
  assert.equal('POST' in paymentRoute, false);
  console.log('Release auth containment contracts passed.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
