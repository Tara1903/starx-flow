import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';

const workspace = randomUUID();
const sibling = randomUUID();
const user = randomUUID();
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
const previousFetch = globalThis.fetch;
const requestedTables: string[] = [];
let failOrders = false;
try {
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.origin, 'http://127.0.0.1:9');
    if (url.pathname === '/auth/v1/user') return Response.json({ id: user });
    if (url.pathname === '/rest/v1/rpc/check_native_session_device_status') {
      return Response.json({ ok: true, deviceId: null });
    }
    if (url.pathname === '/rest/v1/rpc/get_workspace_analytics_summary') {
      return Response.json({ code: 'PGRST202', message: 'Not found in fixture' }, { status: 404 });
    }
    const table = url.pathname.split('/').at(-1)!;
    requestedTables.push(table);
    if (table === 'organization_members') {
      return Response.json([{ organization_id: workspace, role: 'owner' }, { organization_id: sibling, role: 'member' }]);
    }
    assert.equal(url.searchParams.get('organization_id'), 'eq.' + workspace);
    assert.equal(url.searchParams.has('or'), false);
    if (table === 'leads') return Response.json([{ id: randomUUID(), status: 'qualified' }]);
    if (table === 'orders') return failOrders ? Response.json({ message: 'Fixture failure' }, { status: 503 })
      : Response.json([{ total_amount: 55, payment_status: 'paid' }]);
    if (table === 'workflows') return Response.json([{ id: randomUUID(), is_active: true, executions_count: 4 }]);
    if (table === 'tasks') {
      assert.equal(url.searchParams.get('status'), 'neq.completed');
      return Response.json([{ id: randomUUID(), status: 'pending' }]);
    }
    if (table === 'appointments' || table === 'crm_sequence_enrollments') {
      assert.equal(init?.method, 'HEAD');
      if (table === 'appointments') assert.match(url.searchParams.get('start_time') || '', /^gte\.\d{4}-/);
      return new Response(null, { headers: { 'Content-Range': table === 'appointments' ? '*/3' : '*/2' } });
    }
    assert.ok(['ai_intelligence_traces', 'crm_deals', 'receptionist_jobs'].includes(table), 'Expected a workspace-attributed table');
    return Response.json([]);
  };
  const { GET } = await import('../src/app/api/analytics/summary/route');
  const request = () => GET(new NextRequest('http://127.0.0.1/api/analytics/summary', {
    headers: { Authorization: 'Bearer synthetic-workspace-staff-session' },
  }));
  const response = await request();
  assert.equal(response.status, 200);
  const summary = await response.json();
  assert.equal(summary.revenueAndCrm.ordersRevenueEur, 55);
  assert.equal(summary.revenueAndCrm.totalLeads, 1);
  assert.equal(summary.revenueAndCrm.upcomingBookings, 3);
  assert.equal(summary.operations.activeSequenceEnrollments, 2);
  assert.equal(summary.operations.workflowsActive, 1);
  assert.equal(summary.operations.totalWorkflowRuns, 4);
  assert.equal(summary.operations.openTasks, 1);
  assert.ok(!requestedTables.includes('execution_logs'));
  failOrders = true;
  assert.equal((await request()).status, 503);
  console.log('Workspace analytics passed: verified scope, upcoming bookings, exact counts, and failure reporting.');
} finally {
  globalThis.fetch = previousFetch;
}
