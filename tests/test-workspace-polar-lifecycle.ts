import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const owner = randomUUID();
const other = randomUUID();
const workspace = randomUUID();
const otherWorkspace = randomUUID();
const subscription = randomUUID();
const start = '2026-12-01T00:00:00Z';
const end = '2027-01-01T00:00:00Z';
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.organizations(id uuid primary key, plan text default 'free', updated_at timestamptz);
    create table public.organization_members(organization_id uuid, user_id uuid, role text);
    create table public.subscriptions(
      id uuid default gen_random_uuid() primary key, user_id uuid not null unique,
      billing_provider text, polar_customer_id text, polar_subscription_id text, polar_product_id text,
      plan_id text, status text, amount numeric, currency text, current_period_start timestamptz,
      current_period_end timestamptz, cancel_at timestamptz, cancelled_at timestamptz,
      updated_at timestamptz
    );
  `);
  await db.query('insert into organizations(id,plan) values ($1,$2),($3,$2)', [workspace, 'starter', otherWorkspace]);
  await db.query('insert into organization_members values ($1,$2,$3),($4,$5,$3)',
    [workspace, owner, 'owner', otherWorkspace, other]);
  await db.query("insert into subscriptions(user_id, billing_provider, polar_subscription_id, plan_id, status) values ($1,'polar',$2,'starter','active')",
    [other, randomUUID()]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261201062931_bind_polar_subscriptions_to_workspaces.sql', import.meta.url), 'utf8'));
  assert.equal((await db.query('select plan from organizations where id=$1', [workspace])).rows[0].plan, 'free');
  const apply = async (org: string | null, actor: string | null, status: string, at: string) => {
    const { rows } = await db.query<{ result: string }>(`select public.apply_verified_polar_subscription(
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) as result`,
      [subscription, org, actor, owner, 'product-starter', 'starter', status, 2000, start, end, null, at]);
    return rows[0].result;
  };
  assert.equal(await apply(otherWorkspace, owner, 'active', '2026-12-01T02:00:00Z'), 'ownership_mismatch');
  assert.equal(await apply(workspace, owner, 'active', '2026-12-01T02:00:00Z'), 'applied');
  assert.equal(await apply(otherWorkspace, owner, 'active', '2026-12-01T03:00:00Z'), 'ownership_mismatch');
  assert.equal(await apply(workspace, other, 'active', '2026-12-01T03:00:00Z'), 'ownership_mismatch');
  assert.equal(await apply(null, null, 'cancelled', '2026-12-01T04:00:00Z'), 'applied');
  assert.equal(await apply(workspace, owner, 'active', '2026-12-01T03:00:00Z'), 'stale');
  assert.equal(await apply(workspace, owner, 'active', '2026-12-01T05:00:00Z'), 'applied');
  const { rows } = await db.query<{ plan: string }>('select plan from organizations where id=$1', [workspace]);
  assert.equal(rows[0].plan, 'starter');
  assert.equal((await db.query('select id from subscriptions')).rows.length, 2);
  assert.equal((await db.query('select plan from organizations where id=$1', [otherWorkspace])).rows[0].plan, 'free');
  console.log('Workspace subscription lifecycle passed: owner binding, tenant mismatch, stale events, cancellation and recovery.');
} finally {
  await db.close();
}
