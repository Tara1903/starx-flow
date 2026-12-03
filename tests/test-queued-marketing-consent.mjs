import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';

const organizationId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f24';
const targetId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f25';
const enrollmentId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f26';
const job = { organizationId, targetId, jobType: 'lead_followup', channel: 'email', recipient: 'guest@example.test', payload: { enrollmentId, sequenceId: enrollmentId } };
let consentStatus = 'opt_in';
let enrollmentStatus = 'active';
let sequenceActive = true;
let backendFailure = false;

globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  assert.equal(url.origin, 'http://127.0.0.1:9');
  if (url.pathname.endsWith('/leads')) {
    assert.equal(url.searchParams.get('organization_id'), `eq.${organizationId}`);
    assert.equal(url.searchParams.get('id'), `eq.${targetId}`);
    return Response.json([{ id: targetId, email: 'guest@example.test' }]);
  }
  if (url.pathname.endsWith('/crm_sequence_enrollments')) {
    assert.equal(url.searchParams.get('organization_id'), `eq.${organizationId}`);
    assert.equal(url.searchParams.get('lead_id'), `eq.${targetId}`);
    assert.equal(url.searchParams.get('id'), `eq.${enrollmentId}`);
    if (options.method === 'PATCH') {
      assert.equal(url.searchParams.get('status'), 'eq.active');
      enrollmentStatus = JSON.parse(options.body).status;
      return new Response(null, { status: 204 });
    }
    return Response.json([{ status: enrollmentStatus }]);
  }
  if (url.pathname.endsWith('/crm_sequences')) {
    assert.equal(url.searchParams.get('organization_id'), `eq.${organizationId}`);
    assert.equal(url.searchParams.get('id'), `eq.${enrollmentId}`);
    return Response.json([{ is_active: sequenceActive, archived_at: null }]);
  }
  if (url.pathname.endsWith('/consent_logs')) {
    assert.equal(url.searchParams.get('channel'), 'eq.email');
    assert.equal(url.searchParams.get('consent_type'), 'eq.marketing');
    assert.equal(url.searchParams.get('order'), 'timestamp.desc');
    if (backendFailure) return Response.json({ message: 'fixture error' }, { status: 503 });
    return Response.json(consentStatus ? [{ status: consentStatus }] : []);
  }
  assert.fail(`Unexpected fixture request ${url.pathname}`);
};

const { canDispatchQueuedMarketing } = await import('../src/lib/jobs/queuedMarketingConsent.ts');
assert.equal(await canDispatchQueuedMarketing(job), true);
sequenceActive = false;
assert.equal(await canDispatchQueuedMarketing(job), false);
assert.equal(enrollmentStatus, 'paused');
sequenceActive = true;
enrollmentStatus = 'active';
consentStatus = 'opt_out';
assert.equal(await canDispatchQueuedMarketing(job), false);
assert.equal(enrollmentStatus, 'paused');
consentStatus = 'opt_in';
assert.equal(await canDispatchQueuedMarketing(job), false);
enrollmentStatus = 'active';
assert.equal(await canDispatchQueuedMarketing({ ...job, recipient: 'old@example.test' }), false);
assert.equal(enrollmentStatus, 'paused');
consentStatus = null;
assert.equal(await canDispatchQueuedMarketing({ ...job, jobType: 'winback_followup' }), false);
backendFailure = true;
await assert.rejects(canDispatchQueuedMarketing({ ...job, jobType: 'winback_followup' }), /verify current marketing consent/);
assert.equal(await canDispatchQueuedMarketing({ ...job, payload: {} }), true);
console.log('Queued marketing consent fixture passed.');
