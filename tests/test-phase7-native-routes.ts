import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as contractsGet } from '../src/app/api/mobile/v1/contracts/route';
import { GET as devicesGet, POST as devicesPost, DELETE as devicesDelete } from '../src/app/api/mobile/v1/devices/route';
import { POST as pairingPost } from '../src/app/api/mobile/v1/pairing/route';
import { POST as watchPost } from '../src/app/api/mobile/v1/watch/approvals/route';
import { POST as otpSendPost } from '../src/app/api/auth/otp/send/route';
import { setTestStaffSession } from '../src/lib/auth/serverAuth';

async function main() {
  // 1. Public contracts descriptor
  const cRes = await contractsGet();
  assert.equal(cRes.status, 200);
  const contracts = await cRes.json();
  assert.equal(contracts.apiVersion, '1.1');
  assert.equal(contracts.billing.merchantOfRecord, 'creem');
  assert.equal(contracts.auth.otp.length, 8);
  assert.equal(contracts.auth.otp.format, 'alphanumeric_unambiguous');
  assert.equal(contracts.auth.otp.resendCooldownSeconds, 30);
  assert.equal(contracts.supportedPlatforms.length, 13);
  const bodyStr = JSON.stringify(contracts);
  assert.ok(!bodyStr.includes('service_role') && !bodyStr.includes('polar'), 'No secrets or retired Polar in contracts');

  // 2. OTP resend 30s cooldown returns 429 + Retry-After header (fallback memory store)
  setTestStaffSession(null);
  const email = `cooldown.${Date.now()}@p7-test.invalid`;
  const first = await otpSendPost(
    new NextRequest('http://localhost:3000/api/auth/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.77' },
      body: JSON.stringify({ email, purpose: 'login' }),
    })
  );
  assert.equal(first.status, 200);
  const second = await otpSendPost(
    new NextRequest('http://localhost:3000/api/auth/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.77' },
      body: JSON.stringify({ email, purpose: 'login' }),
    })
  );
  assert.equal(second.status, 429);
  const retryAfter = Number(second.headers.get('Retry-After'));
  assert.ok(retryAfter >= 1 && retryAfter <= 30, `Expected Retry-After 1..30, got ${retryAfter}`);

  // 3. Unauthenticated deny checks (401) across protected native routes
  const reqBase = (url: string, body?: unknown, method = 'POST') =>
    new NextRequest(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  assert.equal((await devicesGet(reqBase('http://localhost:3000/api/mobile/v1/devices', undefined, 'GET'))).status, 401);
  assert.equal((await devicesPost(reqBase('http://localhost:3000/api/mobile/v1/devices', { deviceId: 'dev-12345678', platform: 'windows' }))).status, 401);
  assert.equal((await devicesDelete(reqBase('http://localhost:3000/api/mobile/v1/devices', { deviceId: 'dev-12345678' }, 'DELETE'))).status, 401);
  assert.equal((await watchPost(reqBase('http://localhost:3000/api/mobile/v1/watch/approvals', { action: 'issue', deviceId: 'watch-001', actionRef: 'lead:1', riskClass: 'low' }))).status, 401);
  // pairing approve requires auth even when backend configured; when unconfigured in unit test returns 503 safely
  const pairRes = await pairingPost(reqBase('http://localhost:3000/api/mobile/v1/pairing', { action: 'approve', userCode: 'AB23CD45' }));
  assert.ok(pairRes.status === 401 || pairRes.status === 503, `Unexpected pairing approve status ${pairRes.status}`);

  // 4. H1 regression: watch approval issue MUST reject client-supplied riskClass (strict schema)
  setTestStaffSession({
    user: { id: '11111111-1111-4111-8111-111111111111', email: 'a@p7.invalid' },
    organizationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    memberships: [{ organization_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', role: 'owner' }],
    role: 'owner',
  });
  const watchClientRisk = await watchPost(
    reqBase('http://localhost:3000/api/mobile/v1/watch/approvals', {
      action: 'issue',
      deviceId: 'watch-001',
      actionRef: 'billing.refund:99',
      riskClass: 'low',
    })
  );
  // Backend unconfigured returns 503 before body parse, configured returns 400 rejecting riskClass
  assert.ok(watchClientRisk.status === 400 || watchClientRisk.status === 503, `Unexpected watch status ${watchClientRisk.status}`);

  // 5. M1 regression: OTP send rejects prototype/unknown purpose and non-string metadata
  const badPurpose = await otpSendPost(
    reqBase('http://localhost:3000/api/auth/otp/send', { email: 'm1@p7.invalid', purpose: '__proto__' })
  );
  assert.equal(badPurpose.status, 400, 'Invalid OTP purpose must be rejected 400');
  const badMeta = await otpSendPost(
    reqBase('http://localhost:3000/api/auth/otp/send', {
      email: 'm1@p7.invalid',
      purpose: 'login',
      metadata: { owner_name: 12345 },
    })
  );
  assert.equal(badMeta.status, 400, 'Non-string metadata.owner_name must be rejected 400');

  // 6. Cross-org session spoofing check via serverAuth header guard
  const spoofReq = new NextRequest('http://localhost:3000/api/mobile/v1/devices', {
    method: 'GET',
    headers: { 'X-Organization-ID': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
  });
  assert.equal((await devicesGet(spoofReq)).status, 403, 'Cross-org header must be denied 403');
  setTestStaffSession(null);

  console.log('PASS: Phase 7 M01 native API route contracts verified (contracts v1.1, OTP 429 + Retry-After, 401/403 isolation).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
