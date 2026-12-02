import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';
delete process.env.ENABLE_HEALTH_INTAKE;

const organizationId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f24';
const templateId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f25';
const userId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f26';
const token = 'local-intake-fixture-reference';
let category = 'health_intake';
let includesHealthData = false;
let submission;
let auditError = false;
let auditCalls = 0;

globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  assert.equal(url.origin, 'http://127.0.0.1:9');
  if (url.pathname.endsWith('/intake_audit_logs')) {
    assert.equal(options.method, 'POST');
    const audit = JSON.parse(options.body);
    assert.equal(audit.organization_id, organizationId);
    assert.equal(audit.action, 'submission_viewed');
    assert.equal(audit.actor_id, userId);
    auditCalls++;
    return auditError ? Response.json({ message: 'simulated audit failure' }, { status: 503 }) : new Response(null, { status: 204 });
  }
  assert.equal(options.method, 'GET');
  if (url.pathname.endsWith('/intake_submissions')) {
    assert.equal(url.searchParams.get('organization_id'), 'eq.' + organizationId);
    return Response.json([submission]);
  }
  if (url.pathname.endsWith('/intake_requests')) {
    return Response.json([{
      id: 'fixture-request', organization_id: organizationId, template_id: templateId, template_version: 1,
      status: 'pending', expires_at: new Date(Date.now() + 600_000).toISOString(),
    }]);
  }
  assert.ok(url.pathname.endsWith('/intake_templates'));
  assert.equal(url.searchParams.get('organization_id'), 'eq.' + organizationId);
  return Response.json([{ id: templateId, version: 1, category, contains_health_data: includesHealthData }]);
};

const { HealthIntakeDisabledError, IntakeService } = await import('../src/lib/intake/intakeService.ts');
const issue = () => IntakeService.createRequest({ organizationId, userId, templateId, customerName: 'Fixture Guest' });
const submit = () => IntakeService.submitPublicIntake({
  rawToken: token, responses: {}, consentAcknowledged: true, signatureValue: 'Fixture Guest',
});
await assert.rejects(issue(), HealthIntakeDisabledError);
await assert.rejects(IntakeService.getPublicRequestByToken(token), HealthIntakeDisabledError);
await assert.rejects(submit(), HealthIntakeDisabledError);
category = 'waiver';
includesHealthData = true;
await assert.rejects(issue(), HealthIntakeDisabledError);
await assert.rejects(IntakeService.getPublicRequestByToken(token), HealthIntakeDisabledError);
includesHealthData = false;
assert.equal((await IntakeService.getPublicRequestByToken(token)).template.category, 'waiver');

const { CredentialEncryption } = await import('../src/lib/security/encryption.ts');
submission = {
  id: 'fixture-submission', request_id: 'fixture-request', template_version: 1,
  contains_health_data: true, retain_until: new Date(Date.now() + 600_000).toISOString(),
  template: { organization_id: organizationId, version: 1 }, request: { organization_id: organizationId },
  encrypted_responses: CredentialEncryption.encrypt({ payload: JSON.stringify({ synthetic: 'fixture' }) }),
  signature_value: CredentialEncryption.encrypt({ signature: 'Fixture Signature' }),
};
const read = () => IntakeService.getDecryptedSubmission({ organizationId, actorId: userId, submissionId: submission.id });
auditError = true;
await assert.rejects(read(), /Could not audit/);
auditError = false;
const authorized = await read();
assert.deepEqual(authorized.responses, { synthetic: 'fixture' });
assert.equal(authorized.signatureValue, 'Fixture Signature');
submission.request.organization_id = userId;
assert.equal(await read(), null);
assert.equal(auditCalls, 2);
console.log('Intake fixture verified default-off health collection, waiver access and audited tenant-bound disclosure.');
