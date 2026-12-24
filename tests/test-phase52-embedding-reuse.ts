import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';
process.env.GEMINI_API_KEY = 'fixture-embedding';

const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
const { MultiTenantRAG } = await import('../src/lib/rag/multiTenantRAG');
const actor = '11111111-1111-4111-8111-111111111111';
const org = '22222222-2222-4222-8222-222222222222';
const other = '33333333-3333-4333-8333-333333333333';
const originalRpc = supabaseAdmin.rpc;
const originalFetch = globalThis.fetch;
const attempts: string[] = [];
const admissions: string[] = [];
const settlements: string[] = [];
let deny = false;
let failFirst = false;
let denyAttempt = false;
let loseAcknowledgement = false;
const operations = new Map<string, string>();
const dispatches = new Map<string, string>();

try {
  supabaseAdmin.rpc = (async (name: string, args: Record<string, string>) => {
    if (name === 'admit_knowledge_embedding') {
      admissions.push(args.p_organization_id);
      operations.set(args.p_operation_id, args.p_organization_id);
      return { data: deny ? 'denied' : 'admitted' };
    }
    if (name === 'settle_billed_ai_turn') {
      settlements.push(args.p_outcome);
      return { data: 'settled' };
    }
    assert.equal(operations.get(args.p_operation_id), args.p_organization_id);
    if (name === 'begin_billed_ai_attempt') {
      dispatches.set(args.p_attempt_id, args.p_operation_id);
      return { data: !denyAttempt };
    }
    assert.equal(name, 'finish_billed_ai_attempt');
    assert.equal(dispatches.get(args.p_attempt_id), args.p_operation_id);
    if (loseAcknowledgement) throw new Error('Lost acknowledgement');
    return { data: true };
  }) as typeof supabaseAdmin.rpc;
  globalThis.fetch = async (_, request) => {
    attempts.push(JSON.parse(String(request?.body)).content.parts[0].text);
    if (failFirst && attempts.length === 1) {
      await new Promise(resolve => setTimeout(resolve, 30));
      return new Response(null, { status: 503 });
    }
    return Response.json({ embedding: { values: Array(768).fill(1) } });
  };

  const repeated = 'x'.repeat(800 + 680 * 12);
  const prepare = (workspace: string, content = repeated) =>
    MultiTenantRAG.prepareDocumentChunks('Fixture', content, actor, workspace);
  const chunks = await prepare(org);
  assert.equal(chunks.length, 13);
  assert.equal(attempts.length, 1);
  assert.equal(chunks[12].embedding, null);
  assert.deepEqual(chunks[0].embedding, chunks[1].embedding);
  assert.notEqual(chunks[0].embedding, chunks[1].embedding);
  assert.deepEqual(chunks.map(c => c.chunkIndex), Array.from({ length: 13 }, (_, i) => i));

  await Promise.all([prepare(org), prepare(other)]);
  assert.equal(attempts.length, 3);
  assert.deepEqual(admissions.sort(), [org, org, other].sort());
  assert.equal(new Set(dispatches.values()).size, 3);
  assert.deepEqual(settlements, ['completed', 'completed', 'completed']);

  attempts.length = 0;
  await prepare(org, 'x'.repeat(800) + 'y'.repeat(680));
  assert.equal(attempts.length, 2);
  attempts.length = 0;
  failFirst = true;
  const start = performance.now();
  const partial = await prepare(org);
  assert.ok(performance.now() - start >= 30);
  assert.equal(attempts.length, 12);
  assert.equal(partial[0].embedding, null);
  assert.ok(partial[1].embedding);
  deny = true;
  const denied = await prepare(other);
  assert.ok(denied.every(c => c.embedding === null));
  assert.equal(attempts.length, 12);
  assert.equal(settlements.length, 5);
  deny = false;
  denyAttempt = true;
  const blocked = await prepare(org);
  assert.ok(blocked.every(c => c.embedding === null));
  assert.equal(attempts.length, 12);
  assert.equal(settlements.at(-1), 'fallback');

  denyAttempt = false;
  loseAcknowledgement = true;
  const acknowledged = await prepare(other);
  assert.ok(acknowledged[0].embedding);
  assert.equal(attempts.length, 13);
  assert.equal(settlements.at(-1), 'completed');
  console.log('PASS document-local reuse, distinct inputs, tenant isolation, admission and failed-provider recovery');
} finally {
  supabaseAdmin.rpc = originalRpc;
  globalThis.fetch = originalFetch;
}
