import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const fixtureUrl = 'http://127.0.0.1:9';
assert.equal(process.env.SUPABASE_URL, fixtureUrl);
assert.ok(!process.env.GEMINI_API_KEY && !process.env.NVIDIA_API_KEY);
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-context-fixture';

const actor = 'aaaa1111-1111-4111-8111-111111111111';
const workspace = '11111111-1111-4111-8111-111111111111';
const lead = '22222222-2222-4222-8222-222222222222';
const foreignLead = '33333333-3333-4333-8333-333333333333';
const children = new Set(['appointments', 'orders', 'tasks', 'crm_deals', 'conversations', 'agent_memories']);
const baselinePath = process.env.SXIE_BASELINE_CONTEXT_MODULE;
const originalFetch = globalThis.fetch;
let dependentStarts = 0;
let overlaps = 0;
let workflowsPending = false;
let leadRequestWasScoped = false;
const forbidden = new Set<string>();
globalThis.fetch = async (request) => {
  const url = new URL(typeof request === 'string' || request instanceof URL ? request : request.url);
  if (url.origin !== fixtureUrl) {
    forbidden.add(url.origin);
    throw new Error('Unexpected fixture fetch');
  }

  const table = url.pathname.split('/').at(-1);
  const json = (data: unknown) => Response.json(data);
  if (table === 'workflows') {
    workflowsPending = true;
    await delay(36);
    workflowsPending = false;
    return json([{ name: 'Welcome', channel: 'All', trigger: 'Inbound Message' }]);
  }
  if (table === 'leads') {
    await delay(5);
    leadRequestWasScoped = url.searchParams.get('or') === '(organization_id.eq.' + workspace + ')';
    const id = url.searchParams.get('id');
    if (id === 'eq.' + lead) return json([{ id: lead, name: 'Fixture Customer', notes: 'Synthetic notes' }]);
    return json([]);
  }
  if (table && children.has(table)) {
    assert.equal(url.searchParams.get('lead_id'), 'eq.' + lead);
    dependentStarts += 1;
    if (workflowsPending) overlaps += 1;
    await delay(26);
    if (table === 'agent_memories') return json([{ key: 'language', value: 'French' }]);
  }
  return json([]);
};

try {
  const { AIContextAssembler } = baselinePath
    ? await import(pathToFileURL(resolve(baselinePath)).href) as typeof import('../src/lib/ai/contextAssembler')
    : await import('../src/lib/ai/contextAssembler');
  const input = { userId: actor, organizationId: workspace, leadId: lead, verifiedWorkspace: true,
    channel: 'Web', query: 'What services do you offer?' };
  const times = [];
  for (let index = 0; index < 34; index += 1) {
    const start = performance.now();
    const context = await AIContextAssembler.assemble(input);
    if (index >= 4) times.push(performance.now() - start);
    assert.equal(context.crmDossier?.leadId, lead);
    assert.equal(context.crmDossier?.notes, 'Synthetic notes');
    assert.deepEqual(context.customerMemories, [{ key: 'language', value: 'French' }]);
    assert.equal(context.activeWorkflows[0]?.name, 'Welcome');
  }
  const reads = dependentStarts;
  if (!baselinePath) {
    assert.equal(leadRequestWasScoped, true);
    assert.equal(overlaps, reads, 'CRM reads must start while the independent workflow read is pending.');
    const foreign = await AIContextAssembler.assemble({ ...input, leadId: foreignLead });
    assert.equal(foreign.crmDossier, null);
    assert.deepEqual(foreign.customerMemories, []);
    const publicContext = await AIContextAssembler.assemble({ ...input, publicContextOnly: true });
    assert.equal(publicContext.crmDossier, null);
    assert.deepEqual(publicContext.customerMemories, []);
    assert.equal(dependentStarts, reads, 'Out-of-scope and public contexts must not load customer records.');
  }
  assert.equal(forbidden.size, 0);
  times.sort((a, b) => a - b);
  const percentile = (p: number) => Number(times[Math.ceil(times.length * p) - 1].toFixed(3));
  console.log(JSON.stringify({ version: baselinePath ? 'baseline' : 'scoped parallel',
    samples: times.length, p50Ms: percentile(.5), p95Ms: percentile(.95), p99Ms: percentile(.99),
    dependentReads: reads, overlappingReads: overlaps, leadRequestWasScoped,
    scopedAndPublicAssertions: !baselinePath, blockedOrigins: [...forbidden] }));
} finally {
  globalThis.fetch = originalFetch;
}
