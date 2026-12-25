import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-error-prop-test';

const { supabaseAdmin } = await import('../../src/lib/supabaseAdmin.ts');
const { ActionRegistry } = await import('../../src/lib/sxie/runtime/actionRegistry.ts');
const { ProactiveInsightsEngine } = await import('../../src/lib/sxie/intelligence/proactiveInsightsEngine.ts');

const orgId = '11111111-1111-4111-8111-111111111111';

// Seed local insight cache so we prove DB errors DO NOT silently fall back to stale cache when configured
ProactiveInsightsEngine.clearMemoryForTests(orgId);
const origFrom = supabaseAdmin.from.bind(supabaseAdmin);

const makeFailingChain = (errMessage: string) => {
  const result = { data: null, error: { code: 'XX000', message: errMessage } };
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    gt: () => chain,
    order: () => chain,
    limit: () => chain,
    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
};

supabaseAdmin.from = ((table: string) => {
  if (table === 'sxie_action_executions') {
    return makeFailingChain('relation sxie_action_executions unavailable');
  }
  if (table === 'workspace_insights') {
    return makeFailingChain('relation workspace_insights unavailable');
  }
  return origFrom(table);
}) as typeof supabaseAdmin.from;

await assert.rejects(
  () => ActionRegistry.listPendingApprovals(orgId),
  /Failed to load pending approvals/i,
  'ActionRegistry.listPendingApprovals must throw on DB error instead of returning []'
);

await assert.rejects(
  () => ProactiveInsightsEngine.listInsights(orgId, 'open'),
  /Failed to load workspace insights/i,
  'ProactiveInsightsEngine.listInsights must throw on DB error instead of falling back to local cache'
);

// Also verify genuine empty result returns [] without throwing
supabaseAdmin.from = (() => {
  const result = { data: [], error: null };
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    gt: () => chain,
    order: () => chain,
    limit: () => chain,
    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}) as typeof supabaseAdmin.from;

assert.deepEqual(await ActionRegistry.listPendingApprovals(orgId), []);
assert.deepEqual(await ProactiveInsightsEngine.listInsights(orgId, 'open'), []);

supabaseAdmin.from = origFrom;
console.log('PASS: Error propagation verified — DB errors throw, genuine empty returns [].');
