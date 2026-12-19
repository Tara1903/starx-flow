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
  let organizationPlan = 'growth';
  let admissionPlan = '';
  let archived = false;
  let workspaceReadFailed = false;
  let calls = 0;
  let admission = 'allowed';
  let guard = 'allowed';
  let admissionUnknown = false;
  let settlementUnknown = false;
  let handoff = false;
  let permissions = ['read_knowledge'];
  let revokeDuringInference = false;
  let settledOutcome = '';
  const operations: string[] = [];
  globalThis.fetch = async () => { throw new Error('Unexpected network access in fixture'); };
  (supabaseAdmin as any).from = (table: string) => {
    const builder: any = {
      select: () => builder, eq: () => builder, is: () => builder, order: () => builder, limit: () => builder,
      insert: async () => ({ error: null }),
      maybeSingle: async () => ({ data: table === 'agents'
        ? { id: '33333333-3333-4333-8333-333333333333', user_id: '11111111-1111-4111-8111-111111111111', role: 'support', name: 'Fixture', is_active: true, permissions, knowledge_categories: [] }
        : table === 'organizations' ? (workspaceReadFailed ? null : { plan: organizationPlan, settings: archived ? { archivedAt: '2026-01-01T00:00:00Z' } : {} })
        : table === 'subscriptions' ? { plan_id: 'growth', status }
        : null, error: table === 'organizations' && workspaceReadFailed ? { message: 'fixture unavailable' } : null }),
      then: (resolve: any, reject: any) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return builder;
  };
  (supabaseAdmin as any).rpc = async (name: string, args: any) => {
    operations.push(name);
    if (name === 'fleet_begin_execution') admissionPlan = args.p_expected_plan;
    if (name === 'settle_fleet_execution') settledOutcome = args.p_outcome;
    if ((name === 'fleet_begin_execution' && admissionUnknown) || (name === 'settle_fleet_execution' && settlementUnknown)) return { data: null, error: { message: 'fixture acknowledgement lost' } };
    return { data: name === 'fleet_begin_execution' ? admission : name === 'fleet_execution_guard' ? guard : name === 'settle_fleet_execution' ? (args.p_outcome === 'awaiting_approval' ? 'waiting_for_approval' : 'completed') : true, error: null };
  };
  (AIProvider as any).executeAgent = async (_input: unknown, control: any) => {
    assert.ok(control, 'Fleet inference must use the controlled provider boundary');
    await control.beforeInference('nvidia', 'fixture');
    if (revokeDuringInference) permissions = [];
    await control.beforeTool();
    calls++;
    return { provider: 'nvidia', model: 'fixture', replyText: 'fixture', toolExecutions: [], requiresHumanHandoff: handoff, trace: {} };
  };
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
    organizationPlan = 'trial';
    admission = 'limit_reached';
    await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(calls, 0, 'quota denial must not reach the provider');
    assert.equal(admissionPlan, 'trial', 'atomic admission must compare the raw trial plan');
    organizationPlan = 'growth';
    admission = 'allowed';
    admissionUnknown = true;
    const beforeUnknown = operations.length;
    await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(calls, 0, 'unknown admission must not reach provider');
    assert.ok(!operations.slice(beforeUnknown).includes('fail_receptionist_job'), 'unknown admission must not be reset for blind retry');
    admissionUnknown = false;
    guard = 'cancelled';
    await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(calls, 0, 'cancelled jobs must not reach the provider');
    guard = 'allowed';
    revokeDuringInference = true;
    await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(calls, 0, 'permission revocation before a tool must stop execution');
    revokeDuringInference = false;
    permissions = ['read_knowledge'];
    const active = await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(active.success, true, 'active eligible workspace should execute');
    assert.equal(calls, 1);
    assert.ok(operations.includes('fleet_begin_execution'), 'must reserve an AI turn atomically');
    assert.ok(operations.includes('fleet_execution_guard'), 'must revalidate the current execution fence');
    assert.ok(operations.includes('settle_fleet_execution'), 'must settle through Fleet lifecycle');
    handoff = true;
    const approval = await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(approval.success, true);
    assert.equal(approval.completed, false, 'handoff must remain pending approval');
    assert.equal(settledOutcome, 'awaiting_approval');
    handoff = false;
    settlementUnknown = true;
    const beforeSettlement = operations.length;
    const uncertain = await ReceptionistJobScheduler.processJob(job, 'fixture-worker');
    assert.equal(uncertain.success, false, 'lost settlement acknowledgement must not report success');
    assert.ok(!operations.slice(beforeSettlement).includes('fail_receptionist_job'), 'uncertain settlement must not be reset for blind retry');
    console.log('PASS: queued Fleet execution rechecks current workspace lifecycle');
  } finally {
    (supabaseAdmin as any).from = originalFrom;
    (supabaseAdmin as any).rpc = originalRpc;
    (AIProvider as any).executeAgent = originalExecute;
    globalThis.fetch = originalFetch;
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
