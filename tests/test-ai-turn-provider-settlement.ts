import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';

const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
const { aiTurnReceipt, executeBilledAiTurn, executeKnowledgeEmbedding, executeBundledAiOperation, recordedAiRequest, providerOutcome } = await import('../src/lib/usage/aiTurnLifecycle');
const org = '22222222-2222-4222-8222-222222222222';
const actor = '11111111-1111-4111-8111-111111111111';
const original = supabaseAdmin.rpc;
const originalFetch = globalThis.fetch;
let allowStart = true;
let allowKnowledge = true;
let bundledAdmission = 'admitted';
let allowDispatch = true;
let loseSettlement = false;
let providerCalls = 0;
const calls: Array<{ name: string; args: any }> = [];
globalThis.fetch = async () => { throw new Error('Unexpected network in provider fixture'); };
(supabaseAdmin as any).rpc = async (name: string, args: any) => {
  calls.push({ name, args });
  if (name === 'admit_bundled_ai_operation') return { data: bundledAdmission, error: null };
  if (name === 'admit_knowledge_embedding') return { data: allowKnowledge ? 'admitted' : 'denied', error: null };
  if (name === 'begin_billed_ai_execution') return { data: allowStart ? 'started' : 'denied', error: null };
  if (name === 'begin_billed_ai_attempt') return { data: allowDispatch, error: null };
  if (name === 'finish_billed_ai_attempt') return { data: true, error: null };
  if (name === 'settle_billed_ai_turn') return { data: loseSettlement ? null : 'settled', error: loseSettlement ? { message: 'fixture lost acknowledgement' } : null };
  throw new Error(`Unexpected RPC ${name}`);
};
const request = (status: number) => async () => { providerCalls++; return new Response('fixture', { status }); };
const execute = (callback: () => Promise<{ provider: string }>) => executeBilledAiTurn(aiTurnReceipt(org,actor),callback,providerOutcome);
try {
  allowStart = false;
  await assert.rejects(execute(async () => { await recordedAiRequest('gemini','fixture',request(200)); return { provider: 'gemini' }; }));
  assert.equal(providerCalls,0);
  allowStart = true;
  allowDispatch = false;
  await assert.rejects(execute(async () => { await recordedAiRequest('gemini','fixture',request(200)); return { provider: 'gemini' }; }));
  assert.equal(providerCalls,0);
  allowDispatch = true;
  const result = await execute(async () => {
    await recordedAiRequest('gemini','fixture',request(429));
    await recordedAiRequest('nvidia','fixture',request(200));
    return { provider: 'nvidia' };
  });
  assert.equal(result.provider,'nvidia');
  assert.deepEqual(calls.filter(c=>c.name==='finish_billed_ai_attempt').map(c=>c.args.p_state),['rejected','response_received']);
  const completed = calls.filter(c=>c.name==='settle_billed_ai_turn').at(-1)!;
  const attempts = calls.filter(c=>c.name==='begin_billed_ai_attempt' && c.args.p_operation_id===completed.args.p_operation_id);
  assert.equal(attempts.length,2);
  assert.notEqual(attempts[0].args.p_attempt_id,attempts[1].args.p_attempt_id);
  assert.equal(completed.args.p_outcome,'completed');
  await assert.rejects(execute(async () => {
    await recordedAiRequest('gemini','fixture',async () => { providerCalls++; throw new DOMException('timeout','TimeoutError'); });
    return { provider: 'gemini' };
  }));
  assert.equal(calls.filter(c=>c.name==='finish_billed_ai_attempt').at(-1)?.args.p_state,'uncertain');
  assert.equal(calls.filter(c=>c.name==='settle_billed_ai_turn').at(-1)?.args.p_outcome,'failed');
  await assert.rejects(execute(async () => {
    await recordedAiRequest('nvidia','fixture',async () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('{"partial":')); controller.error(new Error('Connection interrupted before full body')); },
    }),{status:200}));
    return { provider:'nvidia' };
  }));
  assert.equal(calls.filter(c=>c.name==='finish_billed_ai_attempt').at(-1)?.args.p_state,'uncertain');
  assert.equal(calls.filter(c=>c.name==='finish_billed_ai_attempt').at(-1)?.args.p_http_status,200);
  loseSettlement = true;
  const before = providerCalls;
  assert.deepEqual(await execute(async () => { await recordedAiRequest('gemini','fixture',request(200)); return { provider: 'gemini' }; }),{provider:'gemini'});
  assert.equal(providerCalls,before+1,'Lost settlement acknowledgement must not replay inference');
  loseSettlement = false;
  const knowledge = (workspace: string | null) => executeKnowledgeEmbedding(workspace,actor,'query',async () => {
    await recordedAiRequest('gemini','embedding-fixture',request(200)); return true;
  }, async () => false, result=>result?'completed':'fallback');
  const beforeKnowledge=providerCalls;
  allowKnowledge=false;
  assert.equal(await knowledge(org),false);
  assert.equal(await knowledge(null),false);
  assert.equal(providerCalls,beforeKnowledge);
  allowKnowledge=true;
  assert.equal(await knowledge(org),true);
  assert.equal(providerCalls,beforeKnowledge+1);
  const settlement=calls.filter(c=>c.name==='settle_billed_ai_turn').at(-1)!;
  assert.equal(settlement.args.p_operation_id,calls.filter(c=>c.name==='admit_knowledge_embedding').at(-1)!.args.p_operation_id);
  const bundledReceipt=aiTurnReceipt(org,actor);
  const bundle=()=>executeBundledAiOperation(bundledReceipt,'crm_enrichment',async()=>{
    await recordedAiRequest('nvidia','crm-fixture',request(200)); return {provider:'nvidia'};
  },providerOutcome);
  const beforeBundle=providerCalls;
  bundledAdmission='denied';
  await assert.rejects(bundle());
  bundledAdmission='admitted';
  assert.equal((await bundle()).provider,'nvidia');
  bundledAdmission='duplicate';
  await assert.rejects(bundle());
  assert.equal(providerCalls,beforeBundle+1);
  console.log('PASS: admission and dispatch denial, fallback, partial response, lost acknowledgement, bundled knowledge and CRM provider receipts.');
} finally {
  (supabaseAdmin as any).rpc = original;
  globalThis.fetch = originalFetch;
}
