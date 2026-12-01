import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-disposable-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';

const workspace = randomUUID();
const owner = randomUUID();
const appointmentId = randomUUID();
const leadId = randomUUID();
const optedLead = randomUUID();
const optedOutLead = randomUUID();
const emailFallbackLead = randomUUID();
let status = 'scheduled';
const jobs: Array<Record<string, unknown>> = [];
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  assert.equal(url.origin, 'http://127.0.0.1:9');
  const table = url.pathname.split('/').at(-1);
  if (table === 'appointments') {
    if (url.searchParams.get('id') !== `eq.${appointmentId}` ||
      url.searchParams.get('organization_id') !== `eq.${workspace}`) return Response.json(null, { status: 406 });
    if (init?.method === 'PATCH') {
      if (url.searchParams.get('status') !== `eq.${status}`) return Response.json(null, { status: 406 });
      status = JSON.parse(String(init.body)).status;
    }
    return Response.json({ id: appointmentId, status, customer_name: 'Real Customer',
      customer_phone: null, customer_email: 'real@example.test', service_name: 'Consultation', lead_id: leadId });
  }
  if (table === 'organizations') return Response.json({ id: workspace, settings: {} });
  if (table === 'organization_members') return Response.json({ user_id: owner });
  if (table === 'conversations') return Response.json(null, { status: 406 });
  if (table === 'business_receptionist_profiles') return Response.json(null, { status: 406 });
  if (table === 'profiles') return Response.json({ business_name: 'Fixture Studio' });
  if (table === 'leads') {
    assert.equal(url.searchParams.get('organization_id'), `eq.${workspace}`);
    return Response.json([
      { id: optedLead, name: 'Consenting Guest', phone: null, email: 'consent@example.test' },
      { id: optedOutLead, name: 'Opted Out Guest', phone: '+15550000000', email: 'optout@example.test' },
      { id: emailFallbackLead, name: 'Email Fallback', phone: '+15550000001', email: 'fallback@example.test' },
    ]);
  }
  if (table === 'consent_logs') {
    const lead = url.searchParams.get('lead_id');
    assert.equal(url.searchParams.get('consent_type'), 'eq.marketing');
    if (lead === `eq.${optedLead}`) {
      assert.equal(url.searchParams.get('channel'), 'eq.email');
      return Response.json({ status: 'opt_in' });
    }
    if (lead === `eq.${emailFallbackLead}`) {
      return Response.json({ status: url.searchParams.get('channel') === 'eq.email' ? 'opt_in' : 'opt_out' });
    }
    assert.equal(lead, `eq.${optedOutLead}`);
    assert.ok(['eq.whatsapp', 'eq.email'].includes(url.searchParams.get('channel') || ''));
    return Response.json({ status: 'opt_out' });
  }
  if (table === 'receptionist_jobs') {
    const body = JSON.parse(String(init?.body));
    jobs.push(body);
    return Response.json({ id: randomUUID(), ...body });
  }
  throw new Error(`Unexpected fixture request ${init?.method || 'GET'} ${url}`);
};

try {
  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const { POST } = await import('../src/app/api/automation/recovery/route');
  const { PATCH } = await import('../src/app/api/appointments/[id]/route');
  setTestStaffSession({ user: { id: owner, email: 'owner@example.test' }, organizationId: workspace, role: 'owner' });
  const request = (mode: string, id = appointmentId) => POST(new NextRequest('http://127.0.0.1/api/automation/recovery', {
    method: 'POST', body: JSON.stringify({ mode, appointmentId: id,
      customerName: 'Forged Customer', customerEmail: 'wrong@example.test', serviceName: 'Forged Service' }),
  }));
  const changeStatus = (id: string, next: string) => PATCH(new NextRequest(`http://127.0.0.1/api/appointments/${id}`, {
    method: 'PATCH', body: JSON.stringify({ status: next }),
  }), { params: Promise.resolve({ id }) });
  const sweep = () => POST(new NextRequest('http://127.0.0.1/api/automation/recovery', {
    method: 'POST', body: JSON.stringify({ mode: 'winback_sweep' }),
  }));
  try {
    assert.equal((await request('review_request', randomUUID())).status, 404);
    assert.equal((await request('review_request')).status, 409);
    assert.equal(jobs.length, 0);
    assert.equal((await changeStatus(randomUUID(), 'completed')).status, 404);
    assert.equal((await changeStatus(appointmentId, 'completed')).status, 200);
    assert.equal((await changeStatus(appointmentId, 'confirmed')).status, 409);
    const review = await request('review_request');
    assert.equal(review.status, 200);
    assert.equal((await review.json()).result.action, 'review_scheduled');
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].recipient, 'real@example.test');
    assert.equal(jobs[0].channel, 'email');
    assert.match(String((jobs[0].payload as Record<string, unknown>).messageText), /Real Customer/);
    assert.doesNotMatch(String((jobs[0].payload as Record<string, unknown>).messageText), /Forged Customer/);
    assert.equal((await request('noshow_recovery')).status, 409);
    status = 'scheduled';
    assert.equal((await changeStatus(appointmentId, 'no_show')).status, 200);
    const noShow = await request('noshow_recovery');
    assert.equal(noShow.status, 200);
    assert.equal((await noShow.json()).result.scheduled, true);
    assert.equal(jobs[1].recipient, 'real@example.test');

    setTestStaffSession({ user: { id: owner, email: 'agent@example.test' }, organizationId: workspace, role: 'agent' });
    assert.equal((await sweep()).status, 403);
    setTestStaffSession({ user: { id: owner, email: 'owner@example.test' }, organizationId: workspace, role: 'owner' });
    const winBack = await sweep();
    assert.equal(winBack.status, 200);
    assert.deepEqual((await winBack.json()).result, { queued: 2, candidatesChecked: 3, withoutConsent: 1 });
    assert.equal(jobs[2].recipient, 'consent@example.test');
    assert.equal(jobs[3].recipient, 'fallback@example.test');
  } finally {
    setTestStaffSession(null);
  }
  console.log('Post-visit workflow passed: workspace and status binding, trusted recipient, review and no-show jobs.');
} finally {
  globalThis.fetch = originalFetch;
}
