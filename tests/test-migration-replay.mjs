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
      exists(select 1 from pg_constraint where conname = 'no_overlapping_workspace_appointments') as booking_constraint,
      to_regprocedure('public.receive_resend_email_for_staff(uuid,text,text[],text,text)') is not null as email_receipt,
      to_regprocedure('public.record_verified_polar_paid_order(text,uuid,uuid,uuid,bigint,text,timestamp with time zone)') is not null as polar_receipt,
      to_regprocedure('public.reserve_team_invitation_seat(uuid,uuid,text,integer,text,text,text,text)') is not null as invitation_seats
  `);
  assert.deepEqual(catalog, {
    onboarding: true, booking_constraint: true, email_receipt: true, polar_receipt: true, invitation_seats: true,
  });
  const owner = '11111111-1111-4111-8111-111111111111';
  const org = '22222222-2222-4222-8222-222222222222';
  const sibling = '33333333-3333-4333-8333-333333333333';
  await db.query('insert into auth.users(id) values ($1)', [owner]);
  await db.query("insert into organizations(id, name, slug, plan) values ($1,'Quota fixture','quota-fixture','starter'), ($2,'Sibling','quota-sibling','starter')", [org, sibling]);
  await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$3,'owner'),($2,$3,'owner')", [org, sibling, owner]);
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
  console.log(`Local PostgreSQL compatibility replay passed: ${files.length} migrations, with btree_gist and Auth/cron shims.`);
} finally {
  await db.close();
}
