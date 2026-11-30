import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const org = randomUUID();
const other = randomUUID();
const owner = randomUUID();
const teamMember = randomUUID();
const unrelated = randomUUID();
const key = 'fixture-event-id';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
const previousFetch = globalThis.fetch;
const db = new PGlite();
let unavailable = false;
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table usage_records(user_id uuid not null, organization_id uuid, metric_type text, quantity integer);
    create table organization_members(organization_id uuid, user_id uuid, role text, created_at timestamptz default now());
  `);
  await db.query(`insert into organization_members values ($1, $2, 'owner'), ($1, $3, 'member'), ($4, $2, 'owner')`, [
    org, owner, teamMember, other,
  ]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261130173300_record_durable_usage_events.sql', import.meta.url), 'utf8'));
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.href, 'http://127.0.0.1:9/rest/v1/rpc/record_usage_event');
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.p_idempotency_key, createHash('sha256').update(key).digest('hex'));
    if (unavailable) return Response.json({ message: 'Fixture storage unavailable' }, { status: 503 });
    try {
      const { rows } = await db.query<{ result: boolean }>('select record_usage_event($1, $2, $3, $4, $5) as result', [
        payload.p_user_id, payload.p_organization_id, payload.p_metric_type, payload.p_quantity, payload.p_idempotency_key,
      ]);
      return Response.json(rows[0].result);
    } catch {
      return Response.json({ message: 'Fixture rejected event' }, { status: 400 });
    }
  };

  const { UsageService } = await import('../src/lib/usage/usageService');
  const base = { userId: org, organizationId: org, metricType: 'workflow_executions', quantity: 1, idempotencyKey: key } as const;
  const first = await UsageService.recordUsage(base);
  assert.equal(first.recorded, true);
  assert.equal((await UsageService.recordUsage({ ...base, userId: teamMember })).duplicate, true);
  assert.equal((await UsageService.recordUsage({ ...base, userId: owner, organizationId: other })).recorded, true);
  assert.equal((await UsageService.recordUsage({ ...base, userId: owner, organizationId: null })).recorded, true);
  assert.equal((await UsageService.recordUsage({ ...base, userId: unrelated })).success, false);
  assert.equal((await UsageService.recordUsage({ ...base, quantity: -1 })).success, false);
  unavailable = true;
  assert.equal((await UsageService.recordUsage(base)).success, false);
  const { rows } = await db.query('select user_id, organization_id, quantity from usage_records');
  assert.equal(rows.length, 3);
  assert.ok(rows.every(row => row.user_id === owner && row.quantity === 1));
  const grants = await db.query(`select has_function_privilege('authenticated', oid, 'execute') as authenticated,
    has_function_privilege('service_role', oid, 'execute') as service
    from pg_proc where proname = 'record_usage_event'`);
  assert.deepEqual(grants.rows, [{ authenticated: false, service: true }]);
  console.log('Durable usage events passed: same-workspace retry, other workspace and personal scope, owner attribution, denied foreign actor and storage outage.');
} finally {
  globalThis.fetch = previousFetch;
  await db.close();
}
