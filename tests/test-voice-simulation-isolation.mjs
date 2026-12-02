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
const turn = await send({ message: 'Book a real appointment', leadId });
assert.equal(turn.status, 200);
assert.equal((await turn.json()).simulationMode, true);
const ended = await send({ endCall: true, leadId, customerName: 'Fixture Caller' });
assert.equal(ended.status, 200);
const data = await ended.json();
assert.equal(data.simulationMode, true);
assert.match(data.call.summary, /^Simulated call /);
assert.equal(calls, 1);
console.log('Voice simulation fixture verified authenticated simulation and wrap-up without writes.');
