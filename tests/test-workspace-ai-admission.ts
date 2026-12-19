import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const owner = randomUUID();
const workspace = randomUUID();
const sibling = randomUUID();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table organizations(id uuid primary key, plan text);
    create table organization_members(organization_id uuid, user_id uuid, role text);
    create table usage_records(user_id uuid, organization_id uuid, metric_type text,
      quantity integer, recorded_at timestamptz default now());
  `);
  await db.query("insert into organizations values ($1,'starter'),($2,'starter')", [workspace, sibling]);
  await db.query("insert into organization_members values ($1,$3,'owner'),($2,$3,'owner')", [workspace, sibling, owner]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261201071450_admit_workspace_ai_turns.sql', import.meta.url), 'utf8'));
  const admit = async (org: string, plan = 'starter') => {
    const { rows } = await db.query<{ result: string }>(
      'select public.admit_workspace_ai_turn($1,$2,$3,$4,$5) as result', [org, owner, plan, 2, 2]);
    return rows[0].result;
  };
  assert.equal(await admit(workspace), 'admitted');
  assert.equal(await admit(workspace), 'admitted');
  assert.equal(await admit(workspace), 'limit_reached');
  assert.equal(await admit(sibling), 'admitted');
  assert.equal(await admit(workspace, 'growth'), 'workspace_changed');
  const { rows } = await db.query<{ metric_type: string; total: number }>(
    'select metric_type, sum(quantity)::integer as total from usage_records where organization_id=$1 group by metric_type order by metric_type',
    [workspace]);
  assert.deepEqual(rows, [
    { metric_type: 'ai_conversations', total: 2 }, { metric_type: 'ai_requests', total: 2 },
  ]);
  const trial = randomUUID();
  await db.query("insert into organizations values ($1,'trial')", [trial]);
  await db.query("insert into organization_members values ($1,$2,'owner')", [trial, owner]);
  assert.equal(await admit(trial, 'free'), 'workspace_changed', 'normalized plan must not be used as the raw plan fence');
  assert.equal(await admit(trial, 'trial'), 'admitted', 'trial admission must use the raw workspace plan');
  await db.exec('set role authenticated');
  assert.equal((await db.query("select has_function_privilege('authenticated', 'public.admit_workspace_ai_turn(uuid,uuid,text,integer,integer)', 'EXECUTE') as permitted")).rows[0].permitted, false);
  console.log('AI admission passed: atomic dual metric cap, sibling isolation, plan change and restricted grant.');
} finally {
  await db.close();
}
