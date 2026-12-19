import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const db = await openStandalonePg();
const owner = randomUUID(), parent = randomUUID(), childA = randomUUID(), childB = randomUUID(), independent = randomUUID();
const clients = [];
async function connect() { const client = await db.connect(); clients.push(client); return client; }
async function value(client, sql, args) { return Object.values((await client.query(sql, args)).rows[0])[0]; }
const admit = (client, org, limit = 1) => value(client, 'select public.admit_workspace_ai_turn($1,$2,$3,$4,$4)', [org, owner, 'growth', limit]);
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table organizations(id uuid primary key, plan text, settings jsonb default '{}');
    create table organization_members(organization_id uuid, user_id uuid, role text, created_at timestamptz default now());
    create table subscriptions(organization_id uuid, status text, trial_ends_at timestamptz, grace_period_ends_at timestamptz, is_reviewer_exempt boolean, updated_at timestamptz default now());
    create table usage_records(id uuid primary key default gen_random_uuid(), user_id uuid, organization_id uuid, metric_type text, quantity integer, recorded_at timestamptz default now(), idempotency_key text);
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261201071450_admit_workspace_ai_turns.sql', import.meta.url), 'utf8'));
  for (const id of [parent, childA, childB, independent]) {
    await db.query('insert into organizations(id,plan,settings) values ($1,$2,$3)', [id, 'growth', JSON.stringify([childA, childB].includes(id) ? { billingOrganizationId: parent } : {})]);
    await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$2,'owner')", [id, owner]);
  }
  const a = await connect(), b = await connect();
  assert.notEqual(await value(a, 'select pg_backend_pid()'), await value(b, 'select pg_backend_pid()'));
  const baseline = await Promise.all([admit(a, childA), admit(b, childB)]);
  assert.deepEqual(baseline, ['admitted','admitted']);
  console.log('BASELINE REPRODUCED: both independently connected children admitted against the same intended one-turn parent allowance.');
  await db.exec(await readFile(new URL('../supabase/migrations/20261206100000_commercial_architecture_v1.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261219020000_shared_ai_admission.sql', import.meta.url), 'utf8'));
  assert.equal(await admit(a, parent, 2), 'limit_reached', 'legacy child turns count against the parent');
  const corrected = await Promise.all([
    admit(a, childA, 3),
    value(b, 'select public.admit_billed_ai_turn($1,$2,$3,3,3,$4,true)', [childB,owner,'growth',randomUUID()]),
  ]);
  assert.deepEqual(corrected.sort(), ['admitted','limit_reached']);
  assert.equal(await admit(a, independent), 'admitted');
  const operation = randomUUID();
  const reserve = client => value(client, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA, owner, 'growth', operation]);
  assert.deepEqual((await Promise.all([reserve(a),reserve(b)])).sort(), ['admitted','duplicate']);
  assert.equal(await value(a, 'select count(*)::int from usage_records where billing_organization_id=$1 and metric_type=$2', [parent,'ai_requests']), 2);
  assert.equal(await value(a, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA,randomUUID(),'growth',randomUUID()]), 'workspace_changed');
  await db.query("insert into subscriptions(organization_id,status) values ($1,'expired')", [parent]);
  assert.equal(await admit(a, childB, 10), 'workspace_changed');
  await db.query("update subscriptions set status='active' where organization_id=$1", [parent]);
  assert.equal(await admit(a, childB, 10), 'admitted');
  await db.query("insert into entitlement_overrides(organization_id,resource,override_value,reason) values ($1,'ai_credits_per_month','5','synthetic fixture')", [parent]);
  const pack = await value(a, "insert into subscription_addons(organization_id,addon_id,kind,resource,initial_quantity,remaining_quantity,unit_price_cents) values ($1,'fixture','consumption_pack','ai_credits',1,1,0) returning id", [parent]);
  const packRace = await Promise.all([admit(a, childA, 10), admit(b, childB, 10)]);
  assert.deepEqual(packRace.sort(), ['admitted','limit_reached']);
  assert.equal(await value(a, 'select remaining_quantity from subscription_addons where id=$1', [pack]), 0);
  assert.equal(await value(a, 'select status from subscription_addons where id=$1', [pack]), 'exhausted');
  assert.equal(await value(a, "select count(*)::int from usage_ledger where organization_id=$1 and source='addon_pack' and reference_id=$2", [parent,pack]), 1);
  assert.equal(await value(a, "select sum(delta)::int from usage_ledger where organization_id=$1", [parent]), -4);
  const staff = randomUUID();
  await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$2,'member')", [childA,staff]);
  await db.query("update entitlement_overrides set revoked_at=now() where organization_id=$1", [parent]);
  assert.equal(await value(a, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA,staff,'growth',randomUUID()]), 'admitted');
  assert.equal(await value(a, "select total::int from get_billed_ai_period_totals($1,date_trunc('month',now()),date_trunc('month',now())+interval '1 month') where metric_type='ai_requests'", [parent]), 7);
  assert.equal(await value(a, "select total::int from get_billed_ai_period_totals($1,date_trunc('month',now()),date_trunc('month',now())+interval '1 month') where metric_type='ai_requests'", [independent]), 1);
  await a.query('begin');
  assert.equal(await admit(a, childA, 10), 'admitted');
  await a.query('rollback');
  assert.equal(await value(a, "select total::int from get_billed_ai_period_totals($1,date_trunc('month',now()),date_trunc('month',now())+interval '1 month') where metric_type='ai_requests'", [parent]), 7);
  await db.query("update organizations set plan='starter' where id=$1", [parent]);
  assert.equal(await value(a, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA,staff,'starter',randomUUID()]), 'workspace_changed');
  await db.query("update organizations set settings=jsonb_build_object('billingOrganizationId',$2::uuid) where id=$1", [childB,randomUUID()]);
  assert.equal(await admit(a, childB, 10), 'workspace_changed', 'a broken inheritance link cannot create an independent allowance');
  console.log('PASS: real TCP shared quota and pack races, legacy accounting, independent billing, atomic ledger, overrides, staff authorization, duplicate denial, and downgrade/expiry fences.');

} finally { clients.forEach(client => client.release()); await db.close(); }
