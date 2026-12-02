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

globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  assert.equal(url.origin, 'http://127.0.0.1:9');
  assert.equal(options.method, 'GET');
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
console.log('Health intake fixture verified default-off issuance, read and submission, plus ordinary waiver availability.');
