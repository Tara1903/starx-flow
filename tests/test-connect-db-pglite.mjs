/**
 * StarX Connect V1 — Full 122-Migration PGlite PostgreSQL Replay & Concurrency Test
 * Verifies RLS, zero anon/auth grants, append-only security events, atomic auth code
 * consume, refresh token rotation + family reuse revocation, trial anti-abuse race,
 * developer key cap race, atomic DB rate limit, and default-disabled kill switches!
 * Run: node tests/test-connect-db-pglite.mjs
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const migDir = path.join(process.cwd(), 'supabase', 'migrations');
const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();

// Exact locked migration count & SHA-256 verification for Phase 5 additive allowlist (no silent unexpected SQL!)
const EXPECTED_PHASE5_HASHES = {
  '20261223010000_connect_v1_oauth_and_clients.sql': '8B8ECCB9B3C122502BCAA5582323A337978B8DDD6DA3B30725800E45F78B9C4B',
  '20261223020000_connect_v1_onboarding_and_trials.sql': 'C80C18B91D9DDA3554FA110D0AD36BA68A9AA73C23B899307630D12642395517',
  '20261223030000_connect_v1_usage_analytics_and_pubs.sql': '9BD9DF1564920A0BB6E173C53FE20E272DEE44AED7B955CDDD7666FA5FAD17AD',
  '20261223040000_phase51_scheduler_gate_and_retention.sql': 'E48013FCF459FAA4F3D5DE3F53A990D24615B6DCF5BAF3B18FAE97D6F362CE0F',
  '20261223050000_phase51_write_amp_and_insights.sql': 'F486C4FE11E75D3C2CE70CD2F2942971FF97529D8DF58BFB47B8CB3F6CA5E010',
  '20261223060000_phase51_connect_and_entitlements_atomic.sql': 'CCD4DF0C44292E7DC92DB2DF74748FEE248A9FF80CBA66C5D864D3B9905F88B4',
  '20261225010000_phase522_scheduler_retention.sql': 'F92B643FAA5C0916BFBD594093846E640EDCD20BB6489804C0B0A8E7A03438A9',
  '20261225020000_phase522_execution_log_scope.sql': 'F0D829FDAEF0D74DB6A9E01AA99FD12D0D79E88FFC1DE67D04F0DD7C562FFE89',
};
assert.equal(files.length, 122, `Expected exact 122 migrations (114 baseline + 3 Phase 5 + 3 Phase 5.1 + 2 Phase 5.2.2), saw ${files.length}`);
for (const [name, expectedHash] of Object.entries(EXPECTED_PHASE5_HASHES)) {
  assert.ok(files.includes(name), `Missing Phase 5 migration ${name}`);
  const actualHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(migDir, name), 'utf8').replace(/\r\n/g, '\n')).digest('hex').toUpperCase();
  assert.equal(actualHash, expectedHash, `SHA-256 mismatch on ${name}: ${actualHash}`);
}

const db = new PGlite({ extensions: { btree_gist } });

// Exact Supabase auth/role/extension shim matching tests/test-workforce-db-and-mcp.mjs
await db.exec(`
  create extension btree_gist;
  create schema auth; create schema cron; create schema net; create schema vault; create schema extensions;
  create role authenticated; create role anon; create role service_role; create role supabase_auth_admin;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(), raw_user_meta_data jsonb, raw_app_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select coalesce(current_setting('request.jwt.claim.role', true), 'anon') $$;
  create function uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
  create table cron.job(jobid bigint generated always as identity, jobname text, schedule text, command text);
  create function cron.unschedule(id bigint) returns boolean language sql as $$ select true $$;
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values(n, s, c) returning jobid $$;
`);

let applied = 0;
for (const f of files) {
  const raw = fs.readFileSync(path.join(migDir, f), 'utf8');
  const compatible = raw
    .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
    .replace(/\bvector\(\d+\)/gi, 'text');
  await db.exec(compatible);
  applied++;
}
console.log(`Replayed migrations (total files=${files.length}, clean=${applied})`);
assert.equal(files.length, 122, `Expected exact 122 migrations, saw ${files.length}`);
// Verify every Phase 5 SECURITY DEFINER RPC enforces SET search_path = '' (hardened)
const spCheck = await db.query(`
  SELECT p.proname, p.proconfig
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('consume_connect_auth_code','rotate_connect_refresh_token','claim_connect_trial_slot','provision_connect_developer_key_atomic','admit_connect_rate_limit')
`);
assert.equal(spCheck.rows.length, 5);
for (const row of spCheck.rows) {
  assert.ok(Array.isArray(row.proconfig) && row.proconfig.some((c) => c === 'search_path=""' || c === 'search_path='), `Missing empty search_path on ${row.proname}: ${JSON.stringify(row.proconfig)}`);
}
console.log('  PASS [0] Exact 122 migrations, SHA-256 allowlist, and empty search_path on 5/5 Connect RPCs');

// 1. Verify RLS on all 11 new connect_* tables (exact allowlist, plus inspect any pre-existing connect_* tables)
const newConnectTables = [
  'connect_oauth_clients',
  'connect_oauth_grants',
  'connect_oauth_auth_codes',
  'connect_oauth_tokens',
  'connect_security_events',
  'connect_trial_ledger',
  'connect_onboarding_sessions',
  'connect_rate_limit_buckets',
  'connect_usage_attribution',
  'connect_acquisition_events',
  'connect_publication_records',
];
const rlsRes = await db.query(
  `SELECT c.relname, c.relrowsecurity
   FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY($1)
   ORDER BY c.relname`,
  [newConnectTables]
);
assert.equal(rlsRes.rows.length, newConnectTables.length, `Expected ${newConnectTables.length} new connect_* tables, got ${rlsRes.rows.length}: ${rlsRes.rows.map((r) => r.relname).join(',')}`);
for (const r of rlsRes.rows) assert.equal(r.relrowsecurity, true, `RLS disabled on ${r.relname}`);
console.log(`  PASS [1] ${rlsRes.rows.length}/${newConnectTables.length} new connect_* tables have RLS enabled`);

// 2. Verify zero anon/authenticated grants on new connect_* tables & RPCs
const tblGrants = await db.query(
  `SELECT count(*)::int AS cnt FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = ANY($1) AND grantee IN ('anon', 'authenticated')`,
  [newConnectTables]
);
assert.equal(tblGrants.rows[0].cnt, 0);
const rpcGrants = await db.query(`
  SELECT count(*)::int AS cnt FROM information_schema.role_routine_grants
  WHERE routine_schema = 'public'
    AND routine_name IN ('consume_connect_auth_code','rotate_connect_refresh_token','claim_connect_trial_slot','provision_connect_developer_key_atomic','admit_connect_rate_limit')
    AND grantee IN ('anon','authenticated')
`);
assert.equal(rpcGrants.rows[0].cnt, 0);
console.log('  PASS [2] Zero anon/authenticated grants on Connect tables and RPCs');

// 3. Verify kill-switch feature flags seeded DISABLED
const flags = await db.query(`SELECT flag_key, enabled FROM public.feature_flags WHERE flag_key LIKE 'connect.%' ORDER BY flag_key`);
assert.equal(flags.rows.length, 3);
for (const f of flags.rows) assert.equal(f.enabled, false, `${f.flag_key} must default false`);
console.log('  PASS [3] All 3 connect.* kill-switch feature flags default to FALSE');

// 4. Verify developer_api_keys CHECK rejects mismatched domain_scope/org
await db.query(`INSERT INTO auth.users (id, email) VALUES ('11111111-1111-4111-8111-111111111111', 'owner@test.invalid')`);
await db.query(`INSERT INTO public.organizations (id, name, slug, plan, status) VALUES ('22222222-2222-4222-8222-222222222222', 'Connect Org', 'connect-org', 'growth', 'active')`);
await assert.rejects(() =>
  db.query(`INSERT INTO public.developer_api_keys (name, key_prefix, key_hash, domain_scope, organization_id) VALUES ('bad', 'sxf_', 'hash_bad_1', 'platform', '22222222-2222-4222-8222-222222222222')`)
);
console.log('  PASS [4] developer_api_keys CHECK prevents platform key attaching to customer org');

// 5. Append-only connect_security_events trigger
await db.query(`INSERT INTO public.connect_security_events (event_type, severity) VALUES ('test_event', 'info')`);
await assert.rejects(() => db.query(`DELETE FROM public.connect_security_events`));
await assert.rejects(() => db.query(`UPDATE public.connect_security_events SET event_type = 'tampered'`));
console.log('  PASS [5] connect_security_events is strictly append-only');

// 6. Atomic auth code single-use consume + RT rotation + reuse family revocation
await db.query(`
  INSERT INTO public.connect_oauth_clients (client_id, client_kind, client_name, redirect_uris, allowed_scopes)
  VALUES ('sxc_cli_dbtest', 'preregistered', 'DB Test', ARRAY['https://app.example/cb'], ARRAY['workspace:read'])
`);
const g = await db.query(`
  INSERT INTO public.connect_oauth_grants (client_id, user_id, organization_id, approved_scopes, resource_uri)
  VALUES ('sxc_cli_dbtest', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', ARRAY['workspace:read'], 'https://starx-flow.runs-on.dev/api/mcp')
  RETURNING id
`);
const grantId = g.rows[0].id;
await db.query(`
  INSERT INTO public.connect_oauth_auth_codes (code_hash, client_id, grant_id, user_id, organization_id, redirect_uri, resource_uri, approved_scopes, code_challenge, code_challenge_method, expires_at)
  VALUES ('chash1', 'sxc_cli_dbtest', $1, '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'https://app.example/cb', 'https://starx-flow.runs-on.dev/api/mcp', ARRAY['workspace:read'], 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'S256', clock_timestamp() + interval '5 minutes')
`, [grantId]);

const raceCodes = await Promise.all([1, 2, 3, 4].map(() =>
  db.query(`SELECT * FROM public.consume_connect_auth_code('chash1', 'sxc_cli_dbtest', 'https://app.example/cb')`)
));
assert.equal(raceCodes.filter((r) => r.rows.length === 1).length, 1);

const famId = '99999999-9999-4999-8999-999999999999';
await db.query(`
  INSERT INTO public.connect_oauth_tokens (family_id, token_kind, token_hash, grant_id, client_id, user_id, organization_id, resource_uri, scopes, expires_at)
  VALUES ($1, 'refresh', 'rt_hash_1', $2, 'sxc_cli_dbtest', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'https://starx-flow.runs-on.dev/api/mcp', ARRAY['workspace:read'], clock_timestamp() + interval '30 days')
`, [famId, grantId]);
const rot1 = await db.query(`
  SELECT public.rotate_connect_refresh_token('rt_hash_1', 'sxc_cli_dbtest', 'https://starx-flow.runs-on.dev/api/mcp', 'at_hash_2', 'rt_hash_2', clock_timestamp() + interval '15 min', clock_timestamp() + interval '30 days') AS res
`);
assert.equal(rot1.rows[0].res.ok, true);
const reuse = await db.query(`
  SELECT public.rotate_connect_refresh_token('rt_hash_1', 'sxc_cli_dbtest', 'https://starx-flow.runs-on.dev/api/mcp', 'at_hash_3', 'rt_hash_3', clock_timestamp() + interval '15 min', clock_timestamp() + interval '30 days') AS res
`);
assert.equal(reuse.rows[0].res.code, 'REFRESH_TOKEN_REUSE_DETECTED');
const revChk = await db.query(`SELECT count(*)::int AS cnt FROM public.connect_oauth_tokens WHERE family_id = $1 AND revoked_at IS NULL`, [famId]);
assert.equal(revChk.rows[0].cnt, 0, 'Entire token family must be revoked on reuse!');
console.log('  PASS [6] Atomic auth code consume (1/4) + RT rotation + reuse family revocation');

// 7. Concurrent trial claim + API key cap + rate limit + unique attribution
const h = 'a'.repeat(64);
const trials = await Promise.all([1, 2, 3, 4].map(() =>
  db.query(`SELECT public.claim_connect_trial_slot($1, '22222222-2222-4222-8222-222222222222', 'connect') AS res`, [h])
));
assert.equal(trials.filter((r) => r.rows[0].res.claimed === true).length, 1);

const keys = await Promise.all([1, 2, 3, 4].map((i) =>
  db.query(`SELECT public.provision_connect_developer_key_atomic('22222222-2222-4222-8222-222222222222', $1, 'sxf_', $2, ARRAY['workspace:read'], 'workspace_api', 60, clock_timestamp() + interval '90 days', '11111111-1111-4111-8111-111111111111', 2, NULL) AS res`, [`k${i}`, `kh_${i}`])
));
assert.equal(keys.filter((r) => r.rows[0].res.ok === true).length, 2);

let allowed = 0;
for (let i = 0; i < 8; i++) {
  const r = await db.query(`SELECT public.admit_connect_rate_limit('pg:rl', 5, 60) AS res`);
  if (r.rows[0].res.allowed) allowed++;
}
assert.equal(allowed, 5);

await db.query(`INSERT INTO public.connect_usage_attribution (execution_id, capability_id, transport, status, delegated_to_gateway, credits_attributed) VALUES ('88888888-8888-4888-8888-888888888888', 'business.crm.create_lead', 'mcp', 'success', true, 0)`);
await assert.rejects(() =>
  db.query(`INSERT INTO public.connect_usage_attribution (execution_id, capability_id, transport, status, delegated_to_gateway, credits_attributed) VALUES ('88888888-8888-4888-8888-888888888888', 'business.crm.create_lead', 'mcp', 'success', true, 0)`)
);
console.log('  PASS [7] Trial race (1/4), key cap race (2/4), DB rate limit (5/8), unique attribution');

console.log('\nALL 7/7 Connect V1 PGlite 122-migration checks PASSED!');
await db.close();
