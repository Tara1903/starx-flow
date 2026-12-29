import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { authenticateStaffRequest } from '../src/lib/auth/serverAuth';
import { supabaseAdmin } from '../src/lib/supabaseAdmin';
import { WebChatAdapter } from '../src/lib/ingestion/adapters/webChatAdapter';
import { GET as getInvite } from '../src/app/signup/invite/route';
import * as paymentRoute from '../src/app/api/payments/[token]/route';
import { POST as checkout } from '../src/app/api/billing/checkout/route';

async function run() {
  const originalGetUser = supabaseAdmin.auth.getUser;
  const originalFrom = supabaseAdmin.from;
  const originalRpc = supabaseAdmin.rpc;
  const memberships = [
    { organization_id: 'business-owned', role: 'owner' },
    { organization_id: 'business-staff', role: 'member' },
  ];
  supabaseAdmin.auth.getUser = (async () => ({ data: { user: { id: 'synthetic-user' } }, error: null })) as typeof originalGetUser;
  supabaseAdmin.rpc = (async () => ({ data: { ok: true, deviceId: null }, error: null })) as unknown as typeof originalRpc;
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
    for (const body of ['{', 'null', '{"planId":42}', '{"planId":"unknown"}']) {
      const invalid = await checkout(new Request('http://localhost/api/billing/checkout', {
        method: 'POST', headers: { authorization: 'Bearer synthetic-staff-session' }, body,
      }));
      assert.equal(invalid.status, 400);
    }
    const unverified = await checkout(new Request('http://localhost/api/billing/checkout', {
      method: 'POST',
      headers: { authorization: 'Bearer synthetic-staff-session' },
      body: '{"planId":"starter"}',
    }));
    assert.equal(unverified.status, 403);
  } finally {
    supabaseAdmin.auth.getUser = originalGetUser;
    supabaseAdmin.from = originalFrom;
    supabaseAdmin.rpc = originalRpc;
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
  const invitation = getInvite(new NextRequest('http://localhost/signup/invite?token=' + 'a'.repeat(48)));
  assert.equal(invitation.status, 303);
  assert.equal(invitation.headers.get('location'), '/signup?invited=1');
  assert.match(invitation.headers.get('set-cookie') || '', /HttpOnly/i);
  assert.equal(invitation.headers.get('referrer-policy'), 'no-referrer');
  console.log('Release auth containment contracts passed.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
