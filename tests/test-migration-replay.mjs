import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

// Compatibility replay for local CI. Hosted Supabase extensions and Auth are
// separate verification gates. Keep real btree_gist exclusion constraints here.
const db = new PGlite({ extensions: { btree_gist } });
const directory = new URL('../supabase/migrations/', import.meta.url);
const files = (await readdir(directory)).filter(file => file.endsWith('.sql')).sort();
try {
  await db.exec(`
    create extension btree_gist;
    create schema auth;
    create schema cron;
    create schema net;
    create schema vault;
    create schema extensions;
    create role authenticated;
    create role anon;
    create role service_role;
    create role supabase_auth_admin;
    create table auth.users (
      id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(),
      raw_user_meta_data jsonb, raw_app_meta_data jsonb
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
      select coalesce(current_setting('request.jwt.claim.role', true), 'anon')
    $$;
    create function uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
    create table cron.job(jobid bigint generated always as identity, jobname text, schedule text, command text);
    create function cron.unschedule(id bigint) returns boolean language sql as $$ select true $$;
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
      insert into cron.job(jobname, schedule, command) values(n, s, c) returning jobid
    $$;
  `);

  for (const file of files) {
    const raw = await readFile(new URL(file, directory), 'utf8');
    const compatible = raw
      .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
      .replace(/\bvector\(\d+\)/gi, 'text');
    try {
      await db.exec(compatible);
    } catch (cause) {
      throw new Error(`Migration failed in local replay: ${file}`, { cause });
    }
  }

  const { rows: [catalog] } = await db.query(`
    select to_regclass('public.onboarding_progress') is not null as onboarding,
      to_regclass('public.billing_webhook_events') is not null as billing_webhooks,
      exists(select 1 from pg_constraint where conname = 'no_overlapping_workspace_appointments') as booking_constraint,
      to_regprocedure('public.receive_resend_email_for_staff(uuid,text,text[],text,text)') is not null as email_receipt,
      to_regprocedure('public.apply_verified_billing_subscription(text,text,uuid,uuid,text,text,text,text,text,bigint,timestamp with time zone,timestamp with time zone,timestamp with time zone,boolean,timestamp with time zone)') is not null as creem_subscription,
      to_regprocedure('public.record_verified_billing_order(text,text,text,uuid,uuid,text,bigint,text,timestamp with time zone,text)') is not null as creem_receipt,
      to_regprocedure('public.reserve_team_invitation_seat(uuid,uuid,text,integer,text,text,text,text)') is not null as invitation_seats
  `);
  assert.deepEqual(catalog, {
    onboarding: true,
    billing_webhooks: true,
    booking_constraint: true,
    email_receipt: true,
    creem_subscription: true,
    creem_receipt: true,
    invitation_seats: true,
  });
  const owner = '11111111-1111-4111-8111-111111111111';
  const org = '22222222-2222-4222-8222-222222222222';
  const sibling = '33333333-3333-4333-8333-333333333333';
  await db.query('insert into auth.users(id) values ($1)', [owner]);
  await db.query("insert into organizations(id, name, slug, plan) values ($1,'Quota fixture','quota-fixture','starter'), ($2,'Sibling','quota-sibling','starter')", [org, sibling]);
  await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$3,'owner'),($2,$3,'owner')", [org, sibling, owner]);
  const { rows: finderAdmission } = await db.query(
    "select public.admit_lead_finder_search($1,$2,'starter',1,'finder-smoke') as status",
    [org, owner],
  );
  assert.equal(finderAdmission[0].status, 'admitted');
  for (const [key, status] of [['finder-smoke', 'duplicate'], ['finder-new', 'limit_reached']]) {
    const { rows } = await db.query(
      "select public.admit_lead_finder_search($1,$2,'starter',1,$3) as status",
      [org, owner, key],
    );
    assert.equal(rows[0].status, status);
  }
  const { rows: [finderJob] } = await db.query(`
    insert into receptionist_jobs
      (organization_id, job_type, target_id, channel, recipient, status, scheduled_for, worker_id, claim_expires_at)
    values ($1, 'lead_discovery', $2::text, 'web', $2::text, 'processing', now(), 'finder-worker', now() + interval '1 minute')
    returning id
  `, [org, owner]);
  const completeFinder = async (workspace) => (await db.query(
    "select public.complete_lead_discovery_job($1,$2,'finder-worker',$3::jsonb) as completed",
    [finderJob.id, workspace, JSON.stringify({ candidates: [] })],
  )).rows[0].completed;
  assert.equal(await completeFinder(sibling), false);
  assert.equal(await completeFinder(org), true);
  assert.equal(await completeFinder(org), false);
  console.log('Lead Finder admission and workspace- and lease-scoped job completion passed.');

  const admit = async (workspace, plan = 'starter') => {
    const { rows: [result] } = await db.query('select admit_workspace_web_chat($1,$2,$3,1) as status', [workspace, owner, plan]);
    return result.status;
  };
  assert.equal(await admit(org, 'growth'), 'workspace_changed');
  assert.deepEqual((await Promise.all([admit(org), admit(org)])).sort(), ['admitted', 'limit_reached']);
  assert.equal(await admit(sibling), 'admitted');
  const { rows: [grants] } = await db.query("select has_function_privilege('authenticated','admit_workspace_web_chat(uuid,uuid,text,integer)','execute') as allowed");
  assert.equal(grants.allowed, false);
  console.log('Web chat quota passed: final slot, changed plan, sibling isolation and restricted grants.');
  const outsider = '44444444-4444-4444-8444-444444444444';
  await db.query('insert into auth.users(id) values ($1)', [outsider]);
  await db.query(`insert into public.tasks(user_id, organization_id, title)
    values ($1,$2,'Org task'),($1,$3,'Sibling task'),($1,null,'Personal task'),($4,null,'Outsider personal')`,
    [owner, org, sibling, outsider]);
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${owner}';`);
  const { rows: ownerTasks } = await db.query('select title from public.tasks order by title');
  assert.deepEqual(ownerTasks.map(row => row.title), ['Org task', 'Personal task', 'Sibling task']);
  await db.exec(`set request.jwt.claim.sub = '${outsider}';`);
  const { rows: outsiderTasks } = await db.query('select title from public.tasks order by title');
  assert.deepEqual(outsiderTasks.map(row => row.title), ['Outsider personal']);
  const { rows: [taskGrants] } = await db.query(
    `select has_table_privilege('authenticated','public.tasks','insert') as can_insert,
      has_table_privilege('authenticated','public.tasks','update') as can_update,
      has_table_privilege('authenticated','public.tasks','delete') as can_delete`
  );
  assert.deepEqual(taskGrants, { can_insert: false, can_update: false, can_delete: false });
  const { rows: [serviceGrants] } = await db.query(
    `select has_table_privilege('service_role','public.tasks','insert') as can_insert,
      has_table_privilege('service_role','public.tasks','update') as can_update,
      has_table_privilege('service_role','public.tasks','delete') as can_delete`
  );
  assert.deepEqual(serviceGrants, { can_insert: true, can_update: true, can_delete: true });
  await db.exec('reset role; reset request.jwt.claim.sub;');
  console.log('Workspace tasks passed: member read scope, personal isolation and server-only writes.');
  await db.query(`insert into public.orders(user_id, organization_id, order_number, customer_name)
    values ($1,$2,'ORG-1','Customer'),($1,$3,'SIB-1','Customer'),
      ($1,null,'PER-1','Customer'),($4,null,'OUT-1','Customer')`,
    [owner, org, sibling, outsider]);
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${owner}';`);
  const { rows: ownerOrders } = await db.query('select order_number from public.orders order by order_number');
  assert.deepEqual(ownerOrders.map(row => row.order_number), ['ORG-1', 'PER-1', 'SIB-1']);
  await db.exec(`set request.jwt.claim.sub = '${outsider}';`);
  const { rows: outsiderOrders } = await db.query('select order_number from public.orders order by order_number');
  assert.deepEqual(outsiderOrders.map(row => row.order_number), ['OUT-1']);
  const { rows: [orderGrants] } = await db.query(
    `select has_table_privilege('authenticated','public.orders','insert') as can_insert,
      has_table_privilege('authenticated','public.orders','update') as can_update,
      has_table_privilege('service_role','public.orders','insert') as service_insert`
  );
  assert.deepEqual(orderGrants, { can_insert: false, can_update: false, service_insert: true });
  await db.exec('reset role; reset request.jwt.claim.sub;');
  console.log('Workspace orders passed: member read scope, personal isolation and server-only writes.');
  console.log(`Local PostgreSQL compatibility replay passed: ${files.length} migrations, with btree_gist and Auth/cron shims.`);
} finally {
  await db.close();
}
