import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';

async function main() {
  const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
  const { UsageService } = await import('../src/lib/usage/usageService');
  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const route = await import('../src/app/api/agents/[id]/execute/route');
  const prevFrom = supabaseAdmin.from, prevRpc = supabaseAdmin.rpc, prevPlan = UsageService.resolveOrganizationPlanForAdmission, prevFetch = globalThis.fetch;
  let code = 'queued'; let rpcError = false; let planError = false; let subscription = 'active'; let observed: any = null;
  globalThis.fetch = async () => { throw new Error('Unexpected network access'); };
  (supabaseAdmin as any).from = (table: string) => {
    const builder: any = { select: () => builder, eq: () => builder, is: () => builder, order: () => builder, limit: () => builder,
      maybeSingle: async () => ({ data: table === 'organizations' ? { settings: {} } : table === 'subscriptions' ? { plan_id: 'growth', status: subscription } : table === 'agents' ? { id: '33333333-3333-4333-8333-333333333333', is_active: true } : null, error: null }),
      then: (resolve: any, reject: any) => Promise.resolve({ data: [], error: null }).then(resolve, reject) };
    return builder;
  };
  (UsageService as any).resolveOrganizationPlanForAdmission = async () => { if (planError) throw new Error('fixture plan unavailable'); return { expectedPlan: subscription === 'trialing' ? 'trial' : 'growth', plan: { id: subscription === 'trialing' ? 'free' : 'growth', limits: { workflow_executions: 17 } } }; };
  (supabaseAdmin as any).rpc = async (name: string, args: any) => {
    if (name === 'get_organization_entitlements_snapshot') {
      return { data: null, error: { code: 'PGRST202', message: 'not implemented in unit stub' } };
    }
    observed = { name, args };
    if (rpcError) return { data: null, error: { message: 'synthetic outage' } };
    return { data: { code, id: '44444444-4444-4444-8444-444444444444', status: 'pending', scheduled_for: '2027-01-01T00:00:00.000Z' }, error: null };
  };
  setTestStaffSession({ user: { id: '11111111-1111-4111-8111-111111111111', email: 'fixture@example.test' }, organizationId: '22222222-2222-4222-8222-222222222222', role: 'owner' });
  const request = () => new NextRequest('http://localhost/api/agents/33333333-3333-4333-8333-333333333333/execute', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Synthetic task', idempotencyKey: 'fixture-key-1' }) });
  const call = () => route.POST(request(), { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) });
  try {
    assert.equal((await call()).status, 202);
    assert.equal(observed.name, 'enqueue_fleet_execution');
    assert.equal(observed.args.p_organization_id, '22222222-2222-4222-8222-222222222222');
    assert.equal(observed.args.p_actor_id, '11111111-1111-4111-8111-111111111111');
    assert.equal(observed.args.p_workflow_limit, 17);
    code = 'duplicate'; assert.equal((await call()).status, 200);
    code = 'forbidden'; assert.equal((await call()).status, 403);
    code = 'limit_reached'; assert.equal((await call()).status, 402);
    rpcError = true; assert.equal((await call()).status, 503);
    rpcError = false; planError = true; observed = null; assert.equal((await call()).status, 503); assert.equal(observed, null);
    planError = false; subscription = 'trialing'; code = 'queued'; assert.equal((await call()).status, 202);
    assert.equal(observed.args.p_expected_plan, 'trial', 'database comparison must use the original trial identifier');
    subscription = 'expired'; observed = null; assert.equal((await call()).status, 403);
    assert.equal(observed, null, 'expired workspace must not reserve a Fleet job');
    console.log('PASS: Fleet API uses scoped atomic enqueue and reports duplicate, authorization, quota and outage outcomes');
  } finally {
    setTestStaffSession(null); (supabaseAdmin as any).from = prevFrom; (supabaseAdmin as any).rpc = prevRpc;
    (UsageService as any).resolveOrganizationPlanForAdmission = prevPlan; globalThis.fetch = prevFetch;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
