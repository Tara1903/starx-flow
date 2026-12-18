import assert from 'node:assert/strict';

// All data and provider behavior below are synthetic; no network access is allowed.
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';

async function main() {
  const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
  const { AIProvider } = await import('../src/lib/ai/provider');
  const { ReceptionistJobScheduler } = await import('../src/lib/jobs/receptionistJobScheduler');
  const originalFrom = supabaseAdmin.from;
  const originalRpc = supabaseAdmin.rpc;
  const originalExecute = AIProvider.executeAgent;
  const originalFetch = globalThis.fetch;
  let status = 'expired';
  let archived = false;
  let workspaceReadFailed = false;
  let calls = 0;
  globalThis.fetch = async () => { throw new Error('Unexpected network access in fixture'); };
  (supabaseAdmin as any).from = (table: string) => {
    const builder: any = {
      select: () => builder, eq: () => builder, is: () => builder, order: () => builder, limit: () => builder,
      insert: async () => ({ error: null }),
      maybeSingle: async () => ({ data: table === 'agents'
        ? { id: '33333333-3333-4333-8333-333333333333', user_id: '11111111-1111-4111-8111-111111111111', role: 'support', name: 'Fixture', is_active: true, permissions: [], knowledge_categories: [] }
        : table === 'organizations' ? (workspaceReadFailed ? null : { settings: archived ? { archivedAt: '2026-01-01T00:00:00Z' } : {} })
        : table === 'subscriptions' ? { plan_id: 'growth', status }
        : null, error: table === 'organizations' && workspaceReadFailed ? { message: 'fixture unavailable' } : null }),
      then: (resolve: any, reject: any) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return builder;
  };
  (supabaseAdmin as any).rpc = async () => ({ data: true, error: null });
  (AIProvider as any).executeAgent = async () => { calls++; return { provider: 'fallback', model: 'fixture', replyText: 'fixture', toolExecutions: [], requiresHumanHandoff: false, trace: {} }; };
  const job: any = {
    id: '44444444-4444-4444-8444-444444444444', organizationId: '22222222-2222-4222-8222-222222222222',
    jobType: 'agent_execution', targetId: '33333333-3333-4333-8333-333333333333', channel: 'web', recipient: 'fixture',
    payload: { message: 'synthetic' }, status: 'processing', workerId: 'fixture-worker',
    claimExpiresAt: new Date(Date.now() + 60_000).toISOString(), attempts: 1, maxAttempts: 3,
  };
  try {
    await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(calls, 0, 'expired workspace must never reach provider after a job was queued');
    status = 'active';
    workspaceReadFailed = true;
    await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(calls, 0, 'unverifiable workspace must fail closed');
    workspaceReadFailed = false;
    archived = true;
    await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(calls, 0, 'archived workspace must not reach the provider');
    archived = false;
    const active = await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(active.success, true, 'active eligible workspace should execute');
    assert.equal(calls, 1);
    console.log('PASS: queued Fleet execution rechecks current workspace lifecycle');
  } finally {
    (supabaseAdmin as any).from = originalFrom;
    (supabaseAdmin as any).rpc = originalRpc;
    (AIProvider as any).executeAgent = originalExecute;
    globalThis.fetch = originalFetch;
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
