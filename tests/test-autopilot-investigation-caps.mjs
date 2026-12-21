/**
 * StarX Autopilot — Atomic Investigation & Provider Inference Caps Verification Suite
 * Replays ALL repository migrations in PGlite and exercises the REAL PostgreSQL RPCs:
 *   1. Daily detector limit reached
 *   2. Monthly organization limit reached
 *   3. Global monthly limit reached
 *   4. Organization isolation (Org A exhausted -> Org B admitted)
 *   5. Simultaneous workers race (8 concurrent calls against dailyLimit=3 -> exact 3/5 split)
 *   6. Duplicate event delivery (sequential + concurrent -> exact 1 admission)
 *   7. Release & retry after failure (exact-once release, safe re-admission)
 *   8. UTC day & month rollover (daily resets on next day while monthly persists; both reset next month)
 *   9. Independent provider request & token caps + token delta reconciliation
 *  10. RLS & zero anon/authenticated privileges on all 23 autopilot_* tables + 4 RPCs
 *  11. Zero duplicate commercial attribution on repeated settlement
 */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { PGlite } = await import(pathToFileURL(path.resolve('node_modules/@electric-sql/pglite/dist/index.js')).href);
const { btree_gist } = await import(pathToFileURL(path.resolve('node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js')).href);

const db = new PGlite({ extensions: { btree_gist } });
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

const migDir = path.resolve('supabase/migrations');
const migFiles = (await readdir(migDir)).filter((f) => f.endsWith('.sql')).sort();
for (const file of migFiles) {
  const raw = await readFile(path.join(migDir, file), 'utf8');
  const compat = raw
    .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
    .replace(/\bvector\(\d+\)/gi, 'text');
  await db.exec(compat);
}

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';
await db.query("INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1,'Cap Org A','cap-a','growth','active'),($2,'Cap Org B','cap-b','growth','active')", [ORG_A, ORG_B]);

const admit = async (scope, orgId, detKey, key, dLim, oLim, gLim, nowIso) => {
  const { rows: [r] } = await db.query(
    'SELECT public.admit_autopilot_investigation($1,$2,$3,$4,$5,$6,$7,$8::timestamptz) AS res',
    [scope, orgId, detKey, key, dLim, oLim, gLim, nowIso]
  );
  return r.res;
};
const release = async (scope, key) => {
  const { rows: [r] } = await db.query('SELECT public.release_autopilot_investigation($1,$2) AS res', [scope, key]);
  return r.res;
};
const admitLlm = async (scope, orgId, key, estTok, oReq, oTok, gReq, gTok, nowIso) => {
  const { rows: [r] } = await db.query(
    'SELECT public.admit_autopilot_provider_inference($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz) AS res',
    [scope, orgId, key, estTok, oReq, oTok, gReq, gTok, nowIso]
  );
  return r.res;
};

let passed = 0;
const test = async (name, fn) => { await fn(); passed += 1; console.log(`PASS [${passed}] ${name}`); };

await test('Catalog security: 23 autopilot_* tables, RLS ON, zero anon/auth table or RPC grants', async () => {
  const { rows: [c] } = await db.query(`
    SELECT
      (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname LIKE 'autopilot_%' AND c.relkind='r') AS tables,
      (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname LIKE 'autopilot_%' AND c.relkind='r' AND NOT c.relrowsecurity) AS rls_missing,
      (SELECT count(*)::int FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name LIKE 'autopilot_%' AND grantee IN ('anon','authenticated','PUBLIC')) AS anon_table_grants,
      (SELECT count(*)::int FROM information_schema.role_routine_grants WHERE routine_schema='public' AND routine_name IN ('admit_autopilot_investigation','release_autopilot_investigation','admit_autopilot_provider_inference','record_autopilot_provider_tokens') AND grantee IN ('anon','authenticated','PUBLIC')) AS anon_rpc_grants
  `);
  assert.deepEqual(c, { tables: 23, rls_missing: 0, anon_table_grants: 0, anon_rpc_grants: 0 });
});

await test('Simultaneous workers race against dailyLimit=3 admits EXACTLY 3 and rejects 5 cleanly', async () => {
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) => admit('workspace', ORG_A, 'stale_leads', `race-${i}`, 3, 50, 500, '2026-12-21T10:00:00Z'))
  );
  assert.equal(results.filter((r) => r.admitted).length, 3);
  assert.equal(results.filter((r) => !r.admitted && r.code === 'DETECTOR_DAILY_LIMIT_REACHED').length, 5);
  const { rows: [cnt] } = await db.query(
    "SELECT used_count FROM public.autopilot_investigation_counters WHERE scope_key=$1 AND period_kind='utc_day' AND period_start='2026-12-21' AND detector_key='stale_leads'",
    [`org:${ORG_A}`]
  );
  assert.equal(cnt.used_count, 3);
});

await test('Duplicate event delivery (concurrent + sequential) consumes exactly 1 allowance', async () => {
  const results = await Promise.all(
    Array.from({ length: 5 }, () => admit('workspace', ORG_A, 'dup_det', 'evt-same-1', 10, 50, 500, '2026-12-21T10:05:00Z'))
  );
  assert.equal(results.filter((r) => r.admitted).length, 1);
  assert.equal(results.filter((r) => r.deduplicated && r.code === 'DUPLICATE_EVENT').length, 4);
  const seq = await admit('workspace', ORG_A, 'dup_det', 'evt-same-1', 10, 50, 500, '2026-12-21T10:06:00Z');
  assert.equal(seq.deduplicated, true);
});

await test('Release after failed pre-check is exact-once and retry re-admits cleanly', async () => {
  const r1 = await admit('workspace', ORG_A, 'retry_det', 'evt-retry-1', 1, 50, 500, '2026-12-21T11:00:00Z');
  assert.equal(r1.admitted, true);
  const blocked = await admit('workspace', ORG_A, 'retry_det', 'evt-retry-2', 1, 50, 500, '2026-12-21T11:01:00Z');
  assert.equal(blocked.code, 'DETECTOR_DAILY_LIMIT_REACHED');
  const rel1 = await release('workspace', 'evt-retry-1');
  assert.equal(rel1.released, true);
  const rel2 = await release('workspace', 'evt-retry-1');
  assert.equal(rel2.released, false); // exact-once
  const retried = await admit('workspace', ORG_A, 'retry_det', 'evt-retry-1', 1, 50, 500, '2026-12-21T11:02:00Z');
  assert.equal(retried.admitted, true);
});

await test('Organization isolation: Org A exhausted leaves Org B admitted', async () => {
  const orgB = await admit('workspace', ORG_B, 'stale_leads', 'orgb-1', 3, 2, 500, '2026-12-21T12:00:00Z');
  assert.equal(orgB.admitted, true);
  const orgB2 = await admit('workspace', ORG_B, 'stale_leads', 'orgb-2', 3, 2, 500, '2026-12-21T12:01:00Z');
  assert.equal(orgB2.admitted, true);
  const orgBOver = await admit('workspace', ORG_B, 'stale_leads', 'orgb-3', 3, 2, 500, '2026-12-21T12:02:00Z');
  assert.equal(orgBOver.code, 'ORG_MONTHLY_INVESTIGATION_LIMIT_REACHED');
  // Org A can still admit a different detector because its org monthly limit (50) is NOT hit!
  const orgAOther = await admit('workspace', ORG_A, 'open_gaps', 'orga-gap-1', 5, 50, 500, '2026-12-21T12:03:00Z');
  assert.equal(orgAOther.admitted, true);
});

await test('Global monthly cap stops both scopes without mutating counters past ceiling', async () => {
  const gBlock = await admit('platform', null, 'plat_det', 'plat-over-1', 10, 10, 8, '2026-12-21T13:00:00Z');
  assert.equal(gBlock.admitted, false);
  assert.equal(gBlock.code, 'GLOBAL_MONTHLY_INVESTIGATION_LIMIT_REACHED');
  const { rows: [gCnt] } = await db.query(
    "SELECT used_count FROM public.autopilot_investigation_counters WHERE scope_key='global' AND period_kind='utc_month' AND period_start='2026-12-01' AND detector_key='*'"
  );
  assert.equal(gCnt.used_count, 8);
});

await test('UTC day rollover resets daily bucket while keeping monthly; UTC month rollover resets both', async () => {
  // On Dec 22, retry_det daily bucket resets to 0, while global month (8) stays enforced if limit=8!
  const sameMoBlocked = await admit('workspace', ORG_A, 'retry_det', 'dec22-blocked', 1, 50, 8, '2026-12-22T00:00:01Z');
  assert.equal(sameMoBlocked.code, 'GLOBAL_MONTHLY_INVESTIGATION_LIMIT_REACHED');
  const nextDayOk = await admit('workspace', ORG_A, 'retry_det', 'dec22-ok', 1, 50, 500, '2026-12-22T00:00:01Z');
  assert.equal(nextDayOk.admitted, true);
  assert.equal(nextDayOk.daily_used, 1);
  // On Jan 1 2027, both daily and monthly buckets start fresh at 1!
  const nextMoOk = await admit('workspace', ORG_B, 'stale_leads', 'jan01-ok', 1, 1, 1, '2027-01-01T00:00:01Z');
  assert.equal(nextMoOk.admitted, true);
  assert.equal(nextMoOk.global_monthly_used, 1);
  assert.equal(nextMoOk.org_monthly_used, 1);
});

await test('Independent provider request & token ceilings enforce separately from abstract credits & reconcile delta', async () => {
  const ok1 = await admitLlm('workspace', ORG_A, 't1', 600, 2, 1000, 10, 5000, '2026-12-21T14:00:00Z');
  assert.equal(ok1.admitted, true);
  // Duplicate inference key rejected without consuming quota
  const dup = await admitLlm('workspace', ORG_A, 't1', 600, 2, 1000, 10, 5000, '2026-12-21T14:00:05Z');
  assert.equal(dup.deduplicated, true);
  // Token cap blocks even though request count is 1/2!
  const tokBlock = await admitLlm('workspace', ORG_A, 't2', 600, 2, 1000, 10, 5000, '2026-12-21T14:01:00Z');
  assert.equal(tokBlock.code, 'ORG_PROVIDER_TOKEN_LIMIT_REACHED');
  // Reconcile actual tokens down by -200 (600 -> 400), now t2 (500) fits under 1000!
  await db.query("SELECT public.record_autopilot_provider_tokens('workspace',$1,-200,'2026-12-21T14:01:30Z'::timestamptz)", [ORG_A]);
  const ok2 = await admitLlm('workspace', ORG_A, 't2', 500, 2, 1000, 10, 5000, '2026-12-21T14:02:00Z');
  assert.equal(ok2.admitted, true);
  // Request cap blocks 3rd call even with 0 estimated tokens!
  const reqBlock = await admitLlm('workspace', ORG_A, 't3', 0, 2, 99999, 10, 99999, '2026-12-21T14:03:00Z');
  assert.equal(reqBlock.code, 'ORG_PROVIDER_REQUEST_LIMIT_REACHED');
});

await test('Zero duplicate commercial attribution & default non-billable budget limits', async () => {
  await db.query(
    "INSERT INTO public.autopilot_usage_attribution(domain_scope, organization_id, usage_category, credits_measured, billable_to_customer, idempotency_key) VALUES ('workspace',$1,'proactive_investigation',0,false,'attr:dup-1') ON CONFLICT (idempotency_key) DO NOTHING",
    [ORG_A]
  );
  await db.query(
    "INSERT INTO public.autopilot_usage_attribution(domain_scope, organization_id, usage_category, credits_measured, billable_to_customer, idempotency_key) VALUES ('workspace',$1,'proactive_investigation',0,false,'attr:dup-1') ON CONFLICT (idempotency_key) DO NOTHING",
    [ORG_A]
  );
  const { rows: [c] } = await db.query("SELECT count(*)::int AS cnt, count(*) FILTER (WHERE billable_to_customer)::int AS billable FROM public.autopilot_usage_attribution WHERE idempotency_key='attr:dup-1'");
  assert.deepEqual(c, { cnt: 1, billable: 0 });
  const { rows: lims } = await db.query('SELECT scope_key, monthly_provider_requests, monthly_provider_tokens, billable_proactive_enabled FROM public.autopilot_budget_limits ORDER BY scope_key');
  assert.equal(lims.length, 2);
  assert.equal(lims[0].billable_proactive_enabled, false);
  assert.equal(lims[1].billable_proactive_enabled, false);
  assert.equal(lims[1].monthly_provider_requests, 20000);
});

await db.close();
console.log(`\nALL ${passed} ATOMIC INVESTIGATION & PROVIDER CAP TESTS PASSED (${migFiles.length} migrations replayed)`);
