import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const owner = randomUUID();
const workspace = randomUUID();
const sibling = randomUUID();
const keyA = 'a'.repeat(64);
const keyB = 'b'.repeat(64);
const keyC = 'c'.repeat(64);
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table organizations(id uuid primary key, plan text);
    create table organization_members(organization_id uuid, user_id uuid, role text);
    create table usage_records(user_id uuid, organization_id uuid, metric_type text,
      quantity integer, recorded_at timestamptz default now(), idempotency_key text);
    create unique index usage_records_org_metric_event on usage_records(organization_id, metric_type, idempotency_key)
      where organization_id is not null and idempotency_key is not null;
  `);
  await db.query("insert into organizations values ($1,'starter'),($2,'starter')", [workspace, sibling]);
  await db.query("insert into organization_members values ($1,$3,'owner'),($2,$3,'owner')", [workspace, sibling, owner]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261201072311_admit_workspace_outbound_messages.sql', import.meta.url), 'utf8'));
  const admit = async (org: string, key: string, plan = 'starter') => {
    const { rows } = await db.query<{ result: string }>(
      'select public.admit_workspace_outbound_message($1,$2,$3,$4,$5,$6) as result',
      [org, owner, plan, 'email_messages', 2, key]);
    return rows[0].result;
  };
  assert.equal(await admit(workspace, keyA), 'admitted');
  assert.equal(await admit(workspace, keyA), 'duplicate');
  assert.equal(await admit(workspace, keyB), 'admitted');
  assert.equal(await admit(workspace, keyC), 'limit_reached');
  assert.equal(await admit(sibling, keyC), 'admitted');
  assert.equal(await admit(workspace, keyC, 'growth'), 'workspace_changed');
  assert.equal((await db.query('select idempotency_key from usage_records where organization_id=$1', [workspace])).rows.length, 2);
  await db.exec('set role authenticated');
  assert.equal((await db.query("select has_function_privilege('authenticated', 'public.admit_workspace_outbound_message(uuid,uuid,text,text,integer,text)', 'EXECUTE') as permitted")).rows[0].permitted, false);
  console.log('Outbound admission passed: monthly cap, duplicate retry, sibling isolation, plan change and restricted grant.');
} finally {
  await db.close();
}
