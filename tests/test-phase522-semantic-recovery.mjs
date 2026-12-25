import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.GEMINI_API_KEY = 'fixture-embedding';

const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
const { MultiTenantRAG } = await import('../src/lib/rag/multiTenantRAG');
const actor = '11111111-1111-4111-8111-111111111111';
const organizationId = '22222222-2222-4222-8222-222222222222';
const cases = [
  ['Refunds', 'A refund is issued to the original payment method within seven business days.', 'When will I get my money back?'],
  ['Rescheduling', 'Appointments may be rescheduled at least 24 hours before the visit.', 'Can I move my booking to a different day?'],
  ['Shipping', 'Standard delivery takes five working days after dispatch.', 'How long until the parcel arrives?'],
  ['Warranty', 'Manufacturing defects are covered for twelve months after purchase.', 'Is a faulty item protected for a year?'],
];
const original = globalThis.fetch;
const rpc = supabaseAdmin.rpc;
const rows = [];
const outcomes = [];
let calls = 0;
let accounting = 0;
let failed = false;
let mode;
function vector(text) {
  const index = cases.findIndex(([, passage, query]) => text.includes(passage) || text === query);
  assert.ok(index >= 0);
  return Array.from({ length: 768 }, (_, i) => i === index ? 1 : 0);
}
try {
  supabaseAdmin.rpc = async (name, args) => {
    if (name === 'search_knowledge_chunks_fts') return { data: [] };
    assert.equal(args.p_organization_id, organizationId);
    assert.equal(args.p_actor_id, actor);
    accounting++;
    return { data: name === 'admit_knowledge_embedding' ? 'admitted' : name === 'settle_billed_ai_turn' ? 'settled' : true };
  };
  globalThis.fetch = async (url, init) => {
    const endpoint = new URL(String(url));
    if (endpoint.pathname === '/rest/v1/knowledge_chunks') {
      assert.equal(endpoint.searchParams.get('organization_id'), 'eq.' + organizationId);
      return Response.json(rows);
    }
    assert.equal(endpoint.pathname, '/v1beta/models/gemini-embedding-001:embedContent');
    const text = JSON.parse(init.body).content.parts[0].text;
    calls++;
    if (mode !== 'healthy' && !failed && text.includes(cases[0][1])) {
      failed = true;
      return new Response(null, { status: 429, headers: mode === 'defer' ? { 'Retry-After': '120' } : {} });
    }
    return Response.json({ embedding: { values: vector(text) } });
  };
  for (mode of ['healthy', 'defer', 'recovered']) {
    rows.length = 0;
    calls = accounting = 0;
    failed = false;
    const start = performance.now();
    for (const [title, passage] of cases) {
      const overlap = 'x'.repeat(120);
      const body = passage.padEnd(560, 'x') + overlap;
      const chunks = await MultiTenantRAG.prepareDocumentChunks(title, overlap + body.repeat(2), actor, organizationId);
      assert.equal(chunks.length, 2);
      for (const c of chunks) rows.push({
        id: title + c.chunkIndex, document_id: title, chunk_content: c.content,
        embedding: c.embedding && { model: 'gemini-embedding-001', values: c.embedding },
        knowledge_documents: { id: title, title },
      });
    }
    const ingestionMs = performance.now() - start;
    const ingestionCalls = calls;
    const ingestionRpcs = accounting;
    const ranks = [];
    for (const [title, , query] of cases) {
      const result = await MultiTenantRAG.retrieveContext({ userId: actor, organizationId, query });
      ranks.push(result.matches.findIndex(match => match.documentTitle === title) + 1);
    }
    const recallAt1 = ranks.filter(rank => rank === 1).length / ranks.length;
    const mrr = ranks.reduce((total, rank) => total + (rank ? 1 / rank : 0), 0) / ranks.length;
    assert.equal(recallAt1, mode === 'defer' ? 0.75 : 1);
    assert.equal(ingestionCalls, mode === 'recovered' ? 5 : 4);
    assert.equal(ingestionRpcs, 8 + ingestionCalls * 2);
    outcomes.push({ mode, ranks, recallAt1, mrr, ingestionCalls, ingestionRpcs, ingestionMs, totalCalls: calls, totalRpcs: accounting });
  }
  console.log(JSON.stringify(outcomes));
} finally {
  globalThis.fetch = original;
  supabaseAdmin.rpc = rpc;
}
