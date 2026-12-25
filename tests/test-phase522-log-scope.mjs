import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const db = await openStandalonePg();
const user = '11111111-1111-4111-8111-111111111111';
const a = '22222222-2222-4222-8222-222222222222';
const b = '33333333-3333-4333-8333-333333333333';
const c = '44444444-4444-4444-8444-444444444444';
const client = await db.connect();
try {
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE SCHEMA private;
    CREATE ROLE authenticated;
    CREATE TABLE auth.users(id uuid primary key);
    CREATE TABLE organizations(id uuid primary key);
    CREATE TABLE organization_members(organization_id uuid, user_id uuid);
    CREATE TABLE workflows(id uuid primary key, user_id uuid, organization_id uuid);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT current_setting('request.jwt.claim.sub')::uuid
    $$;
    CREATE FUNCTION private.auth_user_org_ids() RETURNS SETOF uuid LANGUAGE sql STABLE
      SECURITY DEFINER SET search_path='' AS $$
      SELECT organization_id FROM public.organization_members WHERE user_id = (SELECT auth.uid())
    $$;
    GRANT USAGE ON SCHEMA private,auth TO authenticated;
    INSERT INTO auth.users VALUES ('${user}');
    INSERT INTO organizations VALUES ('${a}'),('${b}'),('${c}');
    INSERT INTO workflows VALUES ('55555555-5555-4555-8555-555555555555','${user}','${a}');
    INSERT INTO organization_members VALUES ('${a}','${user}'),('${b}','${user}');
  `);
  const initial = await readFile('supabase/migrations/001_initial_schema.sql','utf8');
  await db.exec(initial.slice(initial.indexOf('create table if not exists execution_logs'), initial.indexOf('-- 5. Agents')));
  await db.exec("GRANT SELECT, INSERT ON execution_logs TO authenticated");
  await db.exec(await readFile('supabase/migrations/20261225020000_phase522_execution_log_scope.sql','utf8'));
  await db.query("INSERT INTO execution_logs(user_id,organization_id,workflow_id,type) VALUES ($1,$2,NULL,'A'),($1,$3,NULL,'B'),($1,$4,NULL,'C'),($1,NULL,'55555555-5555-4555-8555-555555555555','legacy-org-linked'),($1,NULL,NULL,'legacy-personal')",[user,a,b,c]);
  await client.query("SET ROLE authenticated");
  await client.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [user]);
  const select = async org => (await client.query('SELECT type FROM execution_logs WHERE organization_id=$1',[org])).rows.map(row => row.type);
  assert.deepEqual(await select(a), ['A']);
  assert.deepEqual(await select(b), ['B']);
  assert.deepEqual(await select(c), []);
  assert.equal((await client.query('SELECT count(*) FROM execution_logs')).rows[0].count, '2');
  assert.equal((await client.query("SELECT has_table_privilege('execution_logs','INSERT') AS allowed")).rows[0].allowed, false);
  assert.equal((await client.query("SELECT has_table_privilege('execution_logs','UPDATE') AS allowed")).rows[0].allowed, false);
  assert.equal((await client.query("SELECT has_table_privilege('execution_logs','DELETE') AS allowed")).rows[0].allowed, false);
  await assert.rejects(client.query("INSERT INTO execution_logs(user_id,organization_id,type) VALUES ($1,$2,'forged')",[user,c]),{code:'42501'});
  await db.query('DELETE FROM organization_members WHERE organization_id=$1 AND user_id=$2',[b,user]);
  assert.deepEqual(await select(b), []);
  assert.deepEqual(await select(a), ['A']);
  await assert.rejects(client.query("INSERT INTO execution_logs(user_id,organization_id,type) VALUES ($1,$2,'revoked')",[user,b]),{code:'42501'});
  await db.query('DELETE FROM organization_members WHERE organization_id=$1 AND user_id=$2',[a,user]);
  assert.deepEqual((await client.query('SELECT type FROM execution_logs ORDER BY type')).rows.map(r => r.type), ['legacy-personal']);
  console.log('PASS: same-user organization filters, legacy isolation, forged writes and immediate membership revocation');
} finally {
  client.release(true);
  await db.close();
}
