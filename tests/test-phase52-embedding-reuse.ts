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
    if (name === 'search_knowledge_chunks_fts') {
      assert.equal(args.p_org_id, org);
      assert.equal(args.p_user_id, actor);
      return { data: [] };
    }
    assert.equal(args.p_actor_id, actor);
    if (name === 'admit_knowledge_embedding') {
      admissions.push(args.p_organization_id);
      operations.set(args.p_operation_id, args.p_organization_id);
      return { data: deny ? 'denied' : 'admitted' };
    }
    assert.equal(operations.get(args.p_operation_id), args.p_organization_id);
    if (name === 'settle_billed_ai_turn') {
      settlements.push(args.p_outcome);
      return { data: 'settled' };
    }
    if (name === 'begin_billed_ai_attempt') {
      dispatches.set(args.p_attempt_id, args.p_operation_id);
      return { data: !denyAttempt };
    }
    assert.equal(name, 'finish_billed_ai_attempt');
    assert.equal(dispatches.get(args.p_attempt_id), args.p_operation_id);
    if (loseAcknowledgement) throw new Error('Lost acknowledgement');
    return { data: true };
  }) as typeof supabaseAdmin.rpc;
  globalThis.fetch = async (url, request) => {
    assert.equal(new URL(String(url)).pathname, '/v1beta/models/gemini-embedding-001:embedContent');
    assert.equal(JSON.parse(String(request?.body)).outputDimensionality, 768);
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
  assert.equal(attempts.length, 1);
  assert.ok(partial.every(c => c.embedding === null));
  assert.equal(settlements.at(-1), 'fallback');
  deny = true;
  const denied = await prepare(other);
  assert.ok(denied.every(c => c.embedding === null));
  assert.equal(attempts.length, 1);
  assert.equal(settlements.length, 5);
  deny = false;
  denyAttempt = true;
  const blocked = await prepare(org);
  assert.ok(blocked.every(c => c.embedding === null));
  assert.equal(attempts.length, 1);
  assert.equal(settlements.at(-1), 'fallback');

  denyAttempt = false;
  loseAcknowledgement = true;
  const acknowledged = await prepare(other);
  assert.ok(acknowledged[0].embedding);
  assert.equal(attempts.length, 2);
  assert.equal(settlements.at(-1), 'completed');
  loseAcknowledgement = false;
  failFirst = false;
  // Use 10 or 12 eligible chunks so each duplication ratio is exact. The
  // shared 120-character overlap preserves real splitText boundaries.
  const profiles = [[10, 0], [10, 1], [12, 3], [12, 6], [10, 9], [12, 11]];
  for (const [total, duplicates] of profiles) {
    const unique = total - duplicates;
    const overlap = 'a'.repeat(120);
    const blocks = Array.from({ length: total }, (_, i) =>
      String.fromCharCode(65 + i % unique).repeat(560) + overlap);
    const document = overlap + blocks.join('');
    const expected = MultiTenantRAG.splitText(document);
    assert.equal(expected.length, total);
    attempts.length = 0;
    const previousDispatches = dispatches.size;
    const previousAdmissions = admissions.length;
    const previousSettlements = settlements.length;
    const result = await prepare(org, document);
    assert.equal(attempts.length, unique);
    assert.equal(dispatches.size - previousDispatches, unique);
    assert.equal(admissions.length - previousAdmissions, 1);
    assert.equal(settlements.length - previousSettlements, 1);
    assert.deepEqual(attempts, [...new Set(expected.map(c => 'Fixture\n' + c.content))]);
    assert.deepEqual(result.map(c => c.content), expected.map(c => c.content));
    assert.ok(result.every(c => c.embedding?.length === 768));
    console.log(JSON.stringify({ total, duplicates, calls: attempts.length, accountingRpcs: 2 + 2 * unique }));
    if (duplicates === 6) {
      attempts.length = 0;
      failFirst = true;
      const mixed = await prepare(org, document);
      assert.equal(attempts.length, unique);
      assert.deepEqual(mixed.map(c => c.embedding === null), expected.map(c => c.content === expected[0].content));
      assert.equal(settlements.at(-1), 'completed');
      failFirst = false;
      const provider = globalThis.fetch;
      globalThis.fetch = async (url, request) => {
        const target = new URL(String(url));
        if (target.pathname !== '/rest/v1/knowledge_chunks') return provider(url, request);
        assert.equal(target.searchParams.get('organization_id'), 'eq.' + org);
        assert.equal(target.searchParams.get('knowledge_documents.organization_id'), 'eq.' + org);
        return Response.json(mixed.map(chunk => ({
          id: String(chunk.chunkIndex),
          document_id: 'fixture-doc',
          chunk_content: chunk.content,
          embedding: chunk.embedding && { model: 'gemini-embedding-001', values: chunk.embedding },
          knowledge_documents: { id: 'fixture-doc', title: 'Fixture' },
        })));
      };
      const query = 'A'.repeat(32);
      const retrieval = await MultiTenantRAG.retrieveContext({ organizationId: org, userId: actor, query });
      assert.ok(retrieval.matches.some(match => match.content === expected[0].content));
      globalThis.fetch = provider;
    }
  }
  attempts.length = 0;
  const originalProvider = globalThis.fetch;
  let aborted = false;
  globalThis.fetch = async (_, request) => {
    attempts.push('timeout');
    await new Promise<void>((resolve, reject) => {
      // AbortSignal.timeout alone does not keep the Node event loop alive.
      const guard = setTimeout(() => reject(new Error('Missing provider timeout')), 4000);
      request?.signal?.addEventListener('abort', () => {
        aborted = request.signal?.aborted === true;
        clearTimeout(guard);
        resolve();
      }, { once: true });
    });
    throw new DOMException('Timeout', 'TimeoutError');
  };
  const timeoutStart = performance.now();
  const timedOut = await prepare(org);
  const elapsedMs = performance.now() - timeoutStart;
  assert.ok(aborted);
  assert.ok(elapsedMs >= 2400 && elapsedMs < 4000);
  assert.equal(attempts.length, 1);
  assert.ok(timedOut.every(c => c.embedding === null));
  assert.equal(settlements.at(-1), 'fallback');
  console.log(JSON.stringify({ timeoutMs: elapsedMs, attempts: attempts.length }));
  globalThis.fetch = originalProvider;
  attempts.length = 0;
  const beforeRecovery = dispatches.size;
  globalThis.fetch = async (url, request) => {
    if (!attempts.length) {
      attempts.push('rejected');
      return new Response(null, { status: 429 });
    }
    return originalProvider(url, request);
  };
  const recovered = await prepare(org);
  assert.equal(attempts.length, 2);
  assert.equal(dispatches.size - beforeRecovery, 2);
  assert.ok(recovered.slice(0, 12).every(chunk => chunk.embedding?.length === 768));
  assert.equal(settlements.at(-1), 'completed');

  attempts.length = 0;
  globalThis.fetch = async () => {
    attempts.push('rejected');
    return new Response(null, { status: 429 });
  };
  const twoGroups = 'a'.repeat(120) + Array.from({ length: 12 }, (_, i) =>
    (i % 2 ? 'X' : 'Y').repeat(560) + 'a'.repeat(120)).join('');
  const unavailable = await prepare(org, twoGroups);
  assert.equal(attempts.length, 3);
  assert.ok(unavailable.every(chunk => !chunk.embedding));
  assert.equal(settlements.at(-1), 'fallback');
  attempts.length = 0;
  globalThis.fetch = async () => {
    attempts.push('retry-after');
    return new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
  };
  await prepare(other);
  assert.equal(attempts.length, 1);
  console.log('PASS document-local reuse, distinct inputs, tenant isolation, admission and failed-provider recovery');
} finally {
  supabaseAdmin.rpc = originalRpc;
  globalThis.fetch = originalFetch;
}
