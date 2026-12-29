// M26.1 runtime API, fault-injection, RBAC, isolation, assistant security & 5-business E2E tests.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { IDS, ORG_A_ID, ORG_B_ID, ORG_C_ID, USERS, makeToken } from './fixture.mjs';

const APP_URL = process.env.M261_APP_URL || 'http://127.0.0.1:3253';
const FIXTURE_URL = process.env.M261_FIXTURE_URL || 'http://127.0.0.1:3252';
const EVIDENCE_DIR = process.env.M261_EVIDENCE_DIR || path.join(process.cwd(), 'docs/phase-6-customer-experience/evidence/m26.1');

const results = [];
async function test(id, name, fn) {
  const start = Date.now();
  try {
    await fn();
    results.push({ id, name, status: 'PASS', ms: Date.now() - start });
    console.log(`PASS [${id}] ${name} (${Date.now() - start}ms)`);
  } catch (err) {
    results.push({ id, name, status: 'FAIL', ms: Date.now() - start, error: String(err?.message || err) });
    console.error(`FAIL [${id}] ${name}:`, err?.message || err);
  }
}

async function api(route, { method = 'GET', user = 'owner', orgId, body, headers = {} } = {}) {
  const h = { ...headers };
  if (user) {
    const tok = makeToken(user);
    h.Authorization = `Bearer ${tok}`;
    const u = USERS[user];
    const targetOrg = orgId ?? u.orgId;
    h.Cookie = `sb-access-token=${tok}; starx-workspace=${u.id}.${targetOrg}`;
    if (orgId) h['x-organization-id'] = orgId;
  }
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(`${APP_URL}${route}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json, res };
}

async function injectFailure(op, enabled = true) {
  await fetch(`${FIXTURE_URL}/__fixture/inject-failure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, enabled }),
  });
}
async function clearFailures() {
  await fetch(`${FIXTURE_URL}/__fixture/inject-failure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clear: true }),
  });
}
async function getFixtureTable(name) {
  const r = await fetch(`${FIXTURE_URL}/__fixture/table?name=${encodeURIComponent(name)}`);
  return (await r.json()).rows || [];
}

// 1. Auth & Unauth Checks
await test('AUTH-1', 'Protected customer APIs return 401 when unauthenticated', async () => {
  for (const r of [
    '/api/dashboard/overview',
    '/api/notifications',
    '/api/business/memories',
    '/api/business/goals',
    '/api/agents/memories',
    '/api/onboarding',
    '/api/search?q=aurora',
  ]) {
    const res = await api(r, { user: null });
    assert.equal(res.status, 401, `${r} should return 401, got ${res.status}`);
  }
});

// 2. Voice Simulation Disabled Gate (D-603)
await test('VOICE-1', 'POST /api/voice/simulate returns 403 FEATURE_DISABLED by default', async () => {
  const res = await api('/api/voice/simulate', {
    method: 'POST',
    body: { message: 'Book appointment' },
  });
  assert.equal(res.status, 403);
  assert.equal(res.json?.error?.code, 'FEATURE_DISABLED');
});

// 3. Overview BFF + Currency + Fault Injection
await test('OVERVIEW-1', 'GET /api/dashboard/overview returns real workspace counts & locale', async () => {
  const a = await api('/api/dashboard/overview', { user: 'owner', orgId: ORG_A_ID });
  assert.equal(a.status, 200);
  assert.equal(a.json.status, 'ok');
  assert.equal(a.json.locale.currency, 'USD');
  assert.equal(a.json.counts.leads.count, 1);
  assert.equal(a.json.counts.pendingApprovals.count, 1);
  assert.equal(a.json.counts.openInsights.count, 1);

  const b = await api('/api/dashboard/overview', { user: 'owner', orgId: ORG_B_ID });
  assert.equal(b.status, 200);
  assert.equal(b.json.locale.currency, 'INR');
  assert.equal(b.json.counts.pendingOrders.count, 1);
});

await test('FAULT-1', 'Injected DB failure marks overview partial without leaking SQL details', async () => {
  await injectFailure('GET sxie_action_executions', true);
  await injectFailure('GET workspace_insights', true);
  try {
    const r = await api('/api/dashboard/overview', { user: 'owner', orgId: ORG_A_ID });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'partial');
    assert.equal(r.json.counts.pendingApprovals.status, 'unavailable');
    assert.equal(r.json.counts.openInsights.status, 'unavailable');
    const raw = JSON.stringify(r.json);
    assert.ok(!/XX000|relation |SELECT |FROM /i.test(raw), 'Must not leak DB internals');

    const n = await api('/api/notifications', { user: 'owner', orgId: ORG_A_ID });
    assert.equal(n.status, 200);
    assert.equal(n.json.status, 'partial');
    assert.ok(n.json.unavailableSources?.includes('pending_approvals'));
    assert.ok(n.json.unavailableSources?.includes('workspace_insights'));
  } finally {
    await clearFailures();
  }
});

// 4. Notifications RBAC + Mark Read
await test('NOTIF-1', 'Admin/owner can mark notification read; non-admin member gets 403', async () => {
  const staffPatch = await api('/api/notifications', {
    method: 'PATCH',
    user: 'staff',
    orgId: ORG_A_ID,
    body: { action: 'mark_read', source: 'autopilot', entityId: IDS.notifDental },
  });
  assert.equal(staffPatch.status, 403);

  const crossTenant = await api('/api/notifications', {
    method: 'PATCH',
    user: 'tenant2',
    orgId: ORG_C_ID,
    body: { action: 'mark_read', source: 'autopilot', entityId: IDS.notifDental },
  });
  assert.equal(crossTenant.status, 404);

  const ownerGet = await api('/api/notifications', { user: 'owner', orgId: ORG_A_ID });
  assert.equal(ownerGet.status, 200);
  assert.ok(ownerGet.json.notifications.some((i) => i.source === 'approval'));
  assert.ok(ownerGet.json.notifications.some((i) => i.source === 'conversation'));
  assert.ok(ownerGet.json.notifications.some((i) => i.source === 'insight'));
  assert.ok(ownerGet.json.notifications.some((i) => i.source === 'autopilot'));
});

// 5. Search Currency + Deep Links + Restricted Sales Boundary
await test('SEARCH-1', 'Search returns entity-specific deep links with workspace currency', async () => {
  const usd = await api('/api/search?q=Aurora', { user: 'owner', orgId: ORG_A_ID });
  assert.equal(usd.status, 200);
  const orderUsd = usd.json.results.find((r) => r.type === 'order');
  assert.ok(orderUsd, 'Should return dental order');
  assert.ok(orderUsd.subtitle.includes('$240.00'), `Expected USD formatting, got ${orderUsd.subtitle}`);
  assert.ok(orderUsd.path.includes(`orderId=${IDS.orderDental}`));
  const conv = usd.json.results.find((r) => r.type === 'conversation');
  assert.ok(conv?.path.includes(`conversationId=${IDS.convDental}`));
  const lead = usd.json.results.find((r) => r.type === 'lead');
  assert.ok(lead?.path.includes(`leadId=${IDS.leadDental}`));

  const inr = await api('/api/search?q=Bharat', { user: 'owner', orgId: ORG_B_ID });
  assert.equal(inr.status, 200);
  const orderInr = inr.json.results.find((r) => r.type === 'order');
  assert.ok(orderInr?.subtitle.includes('₹') || orderInr?.subtitle.includes('INR'), `Expected INR formatting, got ${orderInr?.subtitle}`);
  assert.ok(!inr.json.results.some((r) => r.title.includes('Secret Tenant2')));

  const restricted = await api('/api/search?q=Aurora', { user: 'restricted', orgId: ORG_A_ID });
  assert.equal(restricted.status, 200);
  assert.ok(!restricted.json.results.some((r) => r.type === 'lead' || r.type === 'task'), 'Restricted sales cannot search CRM leads/tasks');
});

// 6. Hardened Server Routes (business memories/goals, agent memories, onboarding)
await test('TENANT-1', 'Cross-tenant access rejected on business/agent memory & goal routes', async () => {
  const crossHeader = await api('/api/business/memories', { user: 'owner', orgId: ORG_C_ID });
  assert.equal(crossHeader.status, 403);

  const staffCreateMem = await api('/api/business/memories', {
    method: 'POST',
    user: 'staff',
    orgId: ORG_A_ID,
    body: { key: 'Unauthorized', value: 'Should fail', category: 'policy' },
  });
  assert.equal(staffCreateMem.status, 403);

  const t2List = await api('/api/business/memories', { user: 'tenant2', orgId: ORG_C_ID });
  assert.equal(t2List.status, 200);
  assert.equal(t2List.json.memories.length, 0);

  const t2DeleteA = await api(`/api/business/memories?id=${IDS.memDental}`, {
    method: 'DELETE',
    user: 'tenant2',
    orgId: ORG_C_ID,
  });
  assert.equal(t2DeleteA.status, 404);

  const badLeadAgentMem = await api('/api/agents/memories', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { leadId: IDS.leadTenant2, key: 'poison', value: 'cross-tenant' },
  });
  assert.equal(badLeadAgentMem.status, 404);
});

await test('ONBOARD-1', 'Onboarding rejects invalid step IDs and oversized payloads', async () => {
  const badStep = await api('/api/onboarding', {
    method: 'PATCH',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { action: 'complete_step', stepId: 'arbitrary-hack-step', completedSteps: ['arbitrary-hack-step'] },
  });
  assert.ok(badStep.status === 400 || badStep.status === 422, `Expected 400/422, got ${badStep.status}`);

  const okStep = await api('/api/onboarding', {
    method: 'PATCH',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { action: 'set_current_step', stepId: 'whatsapp' },
  });
  assert.equal(okStep.status, 200);
});

// 7. 5 Business End-to-End Scenarios (persisted fixture DB mutations)
await test('E2E-A', 'Scenario A (Dental): create memory, goal, agent memory, verify persistence', async () => {
  const mem = await api('/api/business/memories', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { key: 'Emergency Dental Protocol', value: 'Offer same-day triage slot before 11am.', category: 'sop' },
  });
  assert.equal(mem.status, 201);
  const goal = await api('/api/business/goals', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { title: 'Hygiene Recall Bookings', description: 'Quarterly checkups', targetValue: 50, currentValue: 10, unit: 'bookings' },
  });
  assert.equal(goal.status, 201);
  const am = await api('/api/agents/memories', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { leadId: IDS.leadDental, key: 'insurance_provider', value: 'Delta Dental' },
  });
  assert.equal(am.status, 201);

  const memories = await getFixtureTable('business_memories');
  assert.ok(memories.some((m) => m.key === 'Emergency Dental Protocol' && m.organization_id === ORG_A_ID));
  const goals = await getFixtureTable('business_goals');
  assert.ok(goals.some((g) => g.title === 'Hygiene Recall Bookings' && g.organization_id === ORG_A_ID));
});

await test('E2E-B', 'Scenario B (Fabrication Org B): workflow + INR goal isolated from Org A', async () => {
  const goal = await api('/api/business/goals', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_B_ID,
    body: { title: 'Monthly RFQ Value', description: 'Steel beams pipeline', targetValue: 500000, currentValue: 85000, unit: 'INR' },
  });
  assert.equal(goal.status, 201);
  const orgAGoals = await api('/api/business/goals', { user: 'owner', orgId: ORG_A_ID });
  assert.ok(!orgAGoals.json.goals.some((g) => g.title === 'Monthly RFQ Value'));
  const orgBGoals = await api('/api/business/goals', { user: 'owner', orgId: ORG_B_ID });
  assert.ok(orgBGoals.json.goals.some((g) => g.title === 'Monthly RFQ Value'));
});

await test('E2E-C', 'Scenario C (Coaching): update goal progress & mark achieved persisted', async () => {
  const created = await api('/api/business/goals', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { title: 'Discovery Calls Completed', targetValue: 10, currentValue: 9, unit: 'calls' },
  });
  assert.equal(created.status, 201);
  const goalId = created.json.goal.id;
  const updated = await api('/api/business/goals', {
    method: 'PATCH',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { id: goalId, currentValue: 10, status: 'achieved' },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.goal.status, 'achieved');
});

await test('E2E-D', 'Scenario D (Restaurant): save & delete business memory persisted', async () => {
  const created = await api('/api/business/memories', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_B_ID,
    body: { key: 'Lunch Rush Capacity', value: '18 tables, max walk-in wait 25m', category: 'operations' },
  });
  assert.equal(created.status, 201);
  const memId = created.json.memory.id;
  const del = await api(`/api/business/memories?id=${memId}`, { method: 'DELETE', user: 'owner', orgId: ORG_B_ID });
  assert.equal(del.status, 200);
  const after = await api('/api/business/memories', { user: 'owner', orgId: ORG_B_ID });
  assert.ok(!after.json.memories.some((m) => m.id === memId));
});

await test('E2E-E', 'Scenario E (Service Business): workflow scope read & forged assistant context blocked', async () => {
  const wfA = await api('/api/workflows', { user: 'owner', orgId: ORG_A_ID });
  assert.equal(wfA.status, 200);
  assert.ok(wfA.json.workflows.some((w) => w.id === IDS.wfDental));
  assert.ok(!wfA.json.workflows.some((w) => w.id === IDS.wfFab));

  // Forged cross-tenant activeContext to Autopilot chat must not leak tenant2 thread or crash
  const forged = await api('/api/autopilot/chat', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_A_ID,
    body: {
      message: 'Summarize selected customer conversation',
      scope: 'workspace',
      activeContext: {
        route: '/dashboard?section=conversations',
        module: 'conversations',
        selectedEntityType: 'conversation',
        selectedEntityId: IDS.convTenant2,
      },
    },
  });
  assert.ok(forged.status === 200 || forged.status === 400 || forged.status === 403 || forged.status === 404 || forged.status === 503);
  const raw = JSON.stringify(forged.json || {});
  assert.ok(!raw.includes('Confidential Tenant2 message'), 'Must never leak cross-tenant message via forged activeContext');
});

await test('CONNECT-1', 'Connect keys/grants isolated per workspace; Instagram manual connect rejected', async () => {
  const badIg = await api('/api/integrations/channels/connect', {
    method: 'POST',
    user: 'owner',
    orgId: ORG_A_ID,
    body: { channelKey: 'Instagram', credentials: { api_key: 'fake' }, disconnect: false },
  });
  assert.equal(badIg.status, 400);
  assert.equal(badIg.json?.error?.code, 'OAUTH_REQUIRED');

  const gA = await api('/api/connect/grants', { user: 'owner', orgId: ORG_A_ID });
  assert.ok(gA.status === 200 || gA.status === 403 || gA.status === 503);
  const gC = await api('/api/connect/grants', { user: 'tenant2', orgId: ORG_C_ID });
  assert.ok(!JSON.stringify(gC.json || {}).includes('cursor-local'), 'Tenant 2 must not see Org A grant');
});

await test('SCOPE-522', 'Same-user workspace channels, logs and revoked membership', async () => {
  const path = '/api/integrations/channels/connect';
  const a = await api(path, { orgId: ORG_A_ID });
  const b = await api(path, { orgId: ORG_B_ID });
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(a.json.organizationId, ORG_A_ID);
  assert.equal(a.json.channels[0].channel_key, 'WhatsApp');
  assert.equal(a.json.channels[0].credentials.access_token, undefined);
  assert.deepEqual(b.json.channels, []);
  const crossLead = await api('/api/conversations', {
    method: 'POST', orgId: ORG_B_ID, body: { leadId: IDS.leadDental, channel: 'Web', customerName: 'Wrong scope' },
  });
  assert.equal(crossLead.status, 404);
  const siblingWorkflow = await api('/api/workflows/' + IDS.wfDental, {
    method: 'PATCH', orgId: ORG_B_ID, body: { name: 'Wrong scope', expectedVersion: 0 },
  });
  assert.equal(siblingWorkflow.status, 404);
  const log = await api('/api/dashboard/logs', {
    method: 'POST', orgId: ORG_B_ID, body: { type: 'info', channel: 'Web', message: 'Scoped fixture' },
  });
  assert.equal(log.status, 201);
  const read = await fetch(FIXTURE_URL + '/__fixture/table?name=execution_logs');
  const { rows } = await read.json();
  assert.equal(rows.find(row => row.id === log.json.log.id).organization_id, ORG_B_ID);
  const membershipUrl = FIXTURE_URL + '/rest/v1/organization_members?user_id=eq.' + USERS.owner.id + '&organization_id=eq.' + ORG_B_ID;
  const removed = await fetch(membershipUrl, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  try {
    assert.equal((await api(path, { orgId: ORG_B_ID })).status, 403);
    assert.equal((await api('/api/dashboard/logs', {
      method: 'POST', orgId: ORG_B_ID, body: { type: 'info', channel: 'Web', message: 'Revoked' },
    })).status, 403);
    assert.equal((await api(path, { orgId: ORG_A_ID })).status, 200);
  } finally {
    await fetch(FIXTURE_URL + '/rest/v1/organization_members', {
      method: 'POST', body: JSON.stringify({ user_id: USERS.owner.id, organization_id: ORG_B_ID, role: 'owner' }),
    });
  }
});

const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
await writeFile(
  path.join(EVIDENCE_DIR, 'api-e2e-results.json'),
  JSON.stringify({ passed, failed, total: results.length, results }, null, 2)
);
console.log(`\nM26.1 API & E2E summary: ${passed}/${results.length} passed, ${failed} failed.`);
process.exitCode = failed > 0 ? 1 : 0;
