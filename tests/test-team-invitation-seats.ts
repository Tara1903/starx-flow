import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const org = randomUUID();
const sibling = randomUUID();
const owner = randomUUID();
const member = randomUUID();
const otherOwner = randomUUID();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table organizations(id uuid primary key, plan text);
    create table profiles(id uuid primary key, email text);
    create table organization_members(organization_id uuid, user_id uuid, role text);
    create table team_invitations(id uuid default gen_random_uuid(), organization_id uuid, invited_by uuid, email text,
      full_name text, role text, token text, status text default 'pending',
      created_at timestamptz default now(), expires_at timestamptz default now() + interval '7 days');
  `);
  await db.query("insert into organizations values ($1, 'starter'), ($2, 'starter')", [org, sibling]);
  await db.query("insert into profiles values ($1, 'owner@example.test'), ($2, 'member@example.test')", [owner, member]);
  await db.query("insert into organization_members values ($1, $2, 'owner'), ($1, $3, 'member'), ($4, $5, 'owner')", [
    org, owner, member, sibling, otherOwner,
  ]);
  await db.exec(await readFile(new URL('../supabase/migrations/20261130174000_reserve_team_invitation_seats.sql', import.meta.url), 'utf8'));

  const reserve = async (workspace: string, actor: string, email: string, plan = 'starter') => {
    const { rows } = await db.query<{ result: { code: string; id?: string } }>(
      "select reserve_team_invitation_seat($1,$2,$3,3,$4,null,'member',$5) as result",
      [workspace, actor, plan, email, randomBytes(24).toString('hex')],
    );
    return rows[0].result;
  };
  assert.equal((await reserve(org, member, 'first@example.test')).code, 'FORBIDDEN');
  assert.equal((await reserve(org, otherOwner, 'first@example.test')).code, 'FORBIDDEN');
  assert.equal((await reserve(org, owner, 'first@example.test', 'pro')).code, 'PLAN_CHANGED');
  assert.equal((await reserve(org, owner, 'MEMBER@example.test')).code, 'ALREADY_MEMBER');
  const [first, second] = await Promise.all([
    reserve(org, owner, 'first@example.test'), reserve(org, owner, 'second@example.test'),
  ]);
  const outcomes = [first, second];
  assert.deepEqual(outcomes.map(row => row.code).sort(), ['CREATED', 'PLAN_LIMIT_REACHED']);
  const created = outcomes.find(row => row.code === 'CREATED')!;
  const createdEmail = created === first ? 'first@example.test' : 'second@example.test';
  assert.equal((await reserve(org, owner, createdEmail.toUpperCase())).code, 'ALREADY_MEMBER');
  assert.equal((await reserve(sibling, otherOwner, createdEmail)).code, 'CREATED');
  await db.query("update team_invitations set expires_at = now() - interval '1 day' where id = $1", [created.id]);
  assert.equal((await reserve(org, owner, createdEmail)).code, 'CREATED');
  const privilege = await db.query(`select has_function_privilege('authenticated',oid,'execute') as authenticated
    from pg_proc where proname = 'reserve_team_invitation_seat'`);
  assert.deepEqual(privilege.rows, [{ authenticated: false }]);
  console.log('Team invitation seats passed: administrator scope, changed plan, duplicate member, last seat, sibling workspace and expired invitation recovery.');
} finally {
  await db.close();
}
