import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const user = randomUUID();
const colleague = randomUUID();
const org = randomUUID();
const sibling = randomUUID();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table usage_records(user_id uuid, organization_id uuid, metric_type text, quantity integer, recorded_at timestamptz);
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261130172000_scope_persisted_usage_totals.sql', import.meta.url), 'utf8'));
  await db.query(`insert into usage_records
    select $1::uuid, $2::uuid, 'web_chat_messages', 1, '2026-11-15T01:00:00Z'::timestamptz from generate_series(1, 6200)
    union all select $3::uuid, $2, 'ai_requests', 12, '2026-11-01T00:00:00Z'
    union all select $1, $4::uuid, 'web_chat_messages', 40, '2026-11-05T00:00:00Z'
    union all select $1, null, 'web_chat_messages', 10, '2026-11-05T00:00:00Z'
    union all select $1, $2, 'web_chat_messages', 50, '2026-10-31T23:59:59Z'
    union all select $1, $2, 'web_chat_messages', 60, '2026-12-01T00:00:00Z'`, [user, org, colleague, sibling]);
  const read = async (scope: string | null) => {
    const { rows } = await db.query<{ metric_type: string; total: number }>(
      "select metric_type, total::integer from get_usage_period_totals($1, $2, '2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z') order by metric_type", [user, scope],
    );
    return rows;
  };
  const before = await db.query(
    "select metric_type, quantity from usage_records where recorded_at >= '2026-11-01T00:00:00Z' and (organization_id = $1 or user_id = $2) limit 5000", [org, user],
  );
  const after = await read(org);
  assert.equal(before.rows.length, 5000);
  assert.deepEqual(after, [{ metric_type: 'ai_requests', total: 12 }, { metric_type: 'web_chat_messages', total: 6200 }]);
  assert.deepEqual(await read(sibling), [{ metric_type: 'web_chat_messages', total: 40 }]);
  assert.deepEqual(await read(null), [{ metric_type: 'web_chat_messages', total: 10 }]);
  const grants = await db.query(`select has_function_privilege('anon', oid, 'execute') as anon,
    has_function_privilege('authenticated', oid, 'execute') as authenticated,
    has_function_privilege('service_role', oid, 'execute') as service
    from pg_proc where proname = 'get_usage_period_totals'`);
  assert.deepEqual(grants.rows, [{ anon: false, authenticated: false, service: true }]);
  console.log(`Usage totals passed: ${before.rows.length} capped event rows became ${after.length} complete aggregate rows, with UTC bounds and tenant scope.`);
} finally {
  await db.close();
}
