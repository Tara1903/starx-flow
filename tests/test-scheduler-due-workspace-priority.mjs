import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table organizations(id uuid primary key);
    create table workspace_event_outbox (
      organization_id uuid, event_type text, status text,
      attempts integer, max_attempts integer,
      next_attempt_at timestamptz, lease_expires_at timestamptz
    );
    insert into organizations select ('00000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid from generate_series(1,44) i;
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261219100000_scheduler_due_workspace_priority.sql', import.meta.url), 'utf8'));
  const org = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
  await db.query(`
    insert into workspace_event_outbox values
    ($1,'workflow.step','pending',0,5,now()-interval '10 minutes',null),
    ($2,'learning.evaluate','processing',5,5,now()-interval '20 minutes',now()-interval '2 minutes'),
    ($3,'knowledge.publication','pending',0,5,now()-interval '60 minutes',null),
    ($4,'workflow.step','pending',0,5,now()+interval '1 minute',null)
  `,[org(36),org(40),org(35),org(44)]);
  const select = async (limit,slot) => (await db.query('select id from select_sxie_background_workspaces($1,$2)',[limit,slot])).rows.map(r=>r.id);
  assert.deepEqual(await select(2,3),[org(36),org(40)]);
  assert.deepEqual(await select(4,43),[org(36),org(40),org(44),org(1)]);
  const ids=await select(100,3);
  assert.equal(ids.length,25);
  assert.equal(new Set(ids).size,25);
  const {rows:[privileges]}=await db.query("select has_function_privilege('authenticated','select_sxie_background_workspaces(integer,bigint)','EXECUTE') as authenticated,has_function_privilege('service_role','select_sxie_background_workspaces(integer,bigint)','EXECUTE') as service");
  assert.deepEqual(privileges,{authenticated:false,service:true});
  console.log('Scheduler workspace priority passed: due work, expired leases, excluded event types, cyclic idle scans, batch bound, grants.');
} finally { await db.close(); }
