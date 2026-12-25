import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';
globalThis.fetch = () => assert.fail('Voice simulation attempted a network or storage request');

const { POST } = await import('../src/app/api/voice/simulate/route.ts');
const { AIProvider } = await import('../src/lib/ai/provider.ts');
const { setTestStaffSession } = await import('../src/lib/auth/serverAuth.ts');
const orgId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f24';
const leadId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f25';
const userId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f26';
setTestStaffSession({ organizationId: orgId, role: 'agent', user: { id: userId } });

let calls = 0;
AIProvider.executeAgent = async input => {
  calls++;
  assert.equal(input.organizationId, orgId);
  assert.equal(input.simulationOnly, true);
  assert.equal(input.enableTools, false);
  assert.equal(input.leadId, undefined);
  return { replyText: 'This is a simulated response.', provider: 'fallback' };
};

const send = body => POST(new Request('http://127.0.0.1:9/api/voice/simulate', { method: 'POST', body: JSON.stringify(body) }));

// 1. Default (D-603): disabled flag blocks direct API calls with 403
delete process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION;
const blocked = await send({ message: 'Should be blocked', leadId });
assert.equal(blocked.status, 403);
const blockedData = await blocked.json();
assert.equal(blockedData.error?.code, 'FEATURE_DISABLED');
assert.equal(calls, 0);

// 2. Explicitly enabled + unreachable entitlement DB: fails closed with 503 ENTITLEMENT_UNAVAILABLE
process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION = 'true';
const failClosed = await send({ message: 'Book a real appointment', leadId });
assert.equal(failClosed.status, 503);
assert.equal((await failClosed.json()).code, 'ENTITLEMENT_UNAVAILABLE');
assert.equal(calls, 0);

// 3. Explicitly enabled + endCall wrap-up: returns simulated record without DB writes
const ended = await send({ endCall: true, leadId, customerName: 'Fixture Caller' });
assert.equal(ended.status, 200);
const data = await ended.json();
assert.equal(data.simulationMode, true);
assert.match(data.call.summary, /^Simulated call /);

// 4. Unauthenticated caller must receive 401 even when enabled
setTestStaffSession(null);
const unauth = await send({ message: 'No session' });
assert.equal(unauth.status, 401);

console.log('Voice simulation fixture verified default-off 403, fail-closed 503, unauth 401, and wrap-up without writes.');
