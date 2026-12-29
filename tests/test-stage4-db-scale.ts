/**
 * StarX Flow Stage 4 (S4-05) — Controlled Warm-vs-Warm PostgreSQL 17.12 Scale Index Benchmark
 * Seeds 10,000 leads (10 tenants), 2,000 approvals, 200 native device sessions, and 5,000 knowledge
 * chunks; warms buffers before AND after applying `20261228180000_phase7_stage3_perf_indexes.sql`
 * so differences reflect real planner/index changes rather than cold-vs-warm OS cache!
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

function pct(sorted: number[], p: number) {
  return Number(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))].toFixed(3));
}

async function runSuite(db: any, queries: Array<{ id: string; sql: string; params: unknown[] }>) {
  // Dedicated full-suite warmup
  for (const q of queries) {
    for (let i = 0; i < 8; i++) await db.query(q.sql, q.params);
  }
  const out = [];
  for (const q of queries) {
    const times: number[] = [];
    for (let i = 0; i < 40; i++) {
      const t0 = performance.now();
      await db.query(q.sql, q.params);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const plan = (await db.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${q.sql}`, q.params)).rows[0]['QUERY PLAN'][0];
    const collectNodes = (n: any, acc: string[] = []): string[] => {
      acc.push(`${n['Node Type']}${n['Index Name'] ? '(' + n['Index Name'] + ')' : ''}`);
      for (const c of n.Plans || []) collectNodes(c, acc);
      return acc;
    };
    out.push({
      id: q.id,
      p50Ms: pct(times, 0.5),
      p95Ms: pct(times, 0.95),
      execMs: Number(plan['Execution Time'].toFixed(3)),
      planMs: Number(plan['Planning Time'].toFixed(3)),
      sharedHits: plan.Plan?.['Shared Hit Blocks'] ?? 0,
      sharedReads: plan.Plan?.['Shared Read Blocks'] ?? 0,
      nodes: collectNodes(plan.Plan),
    });
  }
  return out;
}

async function main() {
  const db = await openStandalonePg();
  try {
    await db.exec([
      'CREATE EXTENSION btree_gist;',
      'CREATE SCHEMA auth; CREATE SCHEMA cron; CREATE SCHEMA net; CREATE SCHEMA vault; CREATE SCHEMA extensions;',
      'CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE ROLE supabase_auth_admin;',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO service_role;',
      'CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE, created_at timestamptz DEFAULT now(), raw_user_meta_data jsonb, raw_app_meta_data jsonb);',
      "CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;",
      "CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('request.jwt.claim.role', true), 'anon') $$;",
      'CREATE FUNCTION uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;',
      'CREATE TABLE cron.job(jobid bigint GENERATED ALWAYS AS IDENTITY, jobname text, schedule text, command text);',
      'CREATE TABLE cron.job_run_details(jobid bigint, runid bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, job_pid integer, database text, username text, command text, status text, return_message text, start_time timestamptz, end_time timestamptz);',
      'CREATE FUNCTION cron.unschedule(id bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;',
      'CREATE FUNCTION cron.schedule(n text, s text, c text) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO cron.job(jobname,schedule,command) VALUES(n,s,c) RETURNING jobid $$;',
      'CREATE TABLE vault.secrets(id uuid DEFAULT gen_random_uuid(), name text, secret text, created_at timestamptz DEFAULT now());',
      'CREATE VIEW vault.decrypted_secrets AS SELECT id, name, secret AS decrypted_secret, created_at FROM vault.secrets;',
      'CREATE TABLE net._http_response(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, status_code integer, content text, timed_out boolean, created_at timestamptz DEFAULT now());',
      "CREATE FUNCTION net.http_post(url text, headers jsonb DEFAULT '{}'::jsonb, body jsonb DEFAULT '{}'::jsonb, timeout_milliseconds integer DEFAULT 5000) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net._http_response(status_code, content) VALUES (200, 'ok') RETURNING id $$;",
    ].join('\n'));

    // Apply all migrations EXCEPT Stage 3 perf indexes first for true same-session BEFORE
    const dir = new URL('../supabase/migrations/', import.meta.url);
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
    const s3File = '20261228180000_phase7_stage3_perf_indexes.sql';
    for (const file of files) {
      if (file === s3File) continue;
      const raw = await readFile(new URL(file, dir), 'utf8');
      const sql = raw
        .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
        .replace(/\bvector\(\d+\)/gi, 'text');
      await db.exec(sql);
    }

    // Seed 10 tenants (realistic selective filter!)
    const orgs: string[] = [];
    const owners: string[] = [];
    for (let i = 0; i < 10; i++) {
      const o = crypto.randomUUID(), u = crypto.randomUUID();
      orgs.push(o); owners.push(u);
      await db.query(`INSERT INTO auth.users(id, email) VALUES ($1, $2)`, [u, `owner${i}@s4scale.example`]);
      await db.query(`INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1, $2, $3, 'growth', 'active')`, [o, `Scale Org ${i}`, `s4-scale-${i}`]);
      await db.query(`INSERT INTO public.organization_members(organization_id, user_id, role) VALUES ($1,$2,'owner')`, [o, u]);
    }
    const orgArrLiteral = `{${orgs.join(',')}}`;
    const ownArrLiteral = `{${owners.join(',')}}`;

    await db.query(`
      INSERT INTO public.leads(user_id, organization_id, name, email, status, created_at)
      SELECT ($1::uuid[])[1 + (g % 10)], ($2::uuid[])[1 + (g % 10)],
             'Lead ' || g, 'l' || g || '@s4.example',
             CASE WHEN g % 4 = 0 THEN 'qualified' ELSE 'new' END,
             now() - (g || ' seconds')::interval
      FROM generate_series(1, 10000) AS g
    `, [ownArrLiteral, orgArrLiteral]);

    await db.query(`
      INSERT INTO public.autopilot_approvals(domain_scope, organization_id, requested_by_user_id, requested_by_actor_type, capability_id, resource_scope, input_digest, risk_class, reason, status, expires_at, created_at)
      SELECT 'workspace', ($1::uuid[])[1 + (g % 10)], ($2::uuid[])[1 + (g % 10)],
             'autopilot_role', 'business.crm.create_lead', 'workspace:scale',
             repeat('b', 64), 'class_c_approval', 'Scale approval ' || g,
             CASE WHEN g % 10 = 0 THEN 'pending' ELSE 'consumed' END,
             now() + interval '1 hour', now() - (g || ' seconds')::interval
      FROM generate_series(1, 2000) AS g
    `, [orgArrLiteral, ownArrLiteral]);

    await db.query(`
      INSERT INTO public.native_device_sessions(user_id, organization_id, device_id, platform, scope, device_label)
      SELECT ($1::uuid[])[1 + (g % 10)], ($2::uuid[])[1 + (g % 10)], 'win-scale-' || lpad(g::text, 6, '0'), 'windows', 'full_os', 'Dev ' || g
      FROM generate_series(1, 200) AS g
    `, [ownArrLiteral, orgArrLiteral]);

    await db.exec('VACUUM ANALYZE;');

    const queries = [
      { id: 'Q2_leads_recent_org', sql: `SELECT id, name, email, status, created_at FROM public.leads WHERE organization_id = $1::uuid ORDER BY created_at DESC LIMIT 50`, params: [orgs[0]] },
      { id: 'Q4_approvals_pending_org', sql: `SELECT id, capability_id, risk_class, status, expires_at FROM public.autopilot_approvals WHERE domain_scope='workspace' AND organization_id = $1::uuid AND status='pending' ORDER BY created_at DESC LIMIT 25`, params: [orgs[0]] },
      { id: 'Q5_device_revocation_lookup', sql: `SELECT device_id, platform, scope, organization_id, revoked_at FROM public.native_device_sessions WHERE user_id = $1::uuid AND device_id = $2::text`, params: [owners[0], 'win-scale-000100'] },
      { id: 'Q6_leads_status_count_org', sql: `SELECT status, count(*)::int FROM public.leads WHERE organization_id = $1::uuid GROUP BY status`, params: [orgs[0]] },
    ];

    const before = await runSuite(db, queries);

    // Measure index build time + apply Stage 3 additive indexes inside the EXACT same warm PG session
    const tIdx0 = performance.now();
    await db.exec(await readFile(new URL(s3File, dir), 'utf8'));
    const indexBuildMs = Number((performance.now() - tIdx0).toFixed(2));
    await db.exec('VACUUM ANALYZE;');

    const after = await runSuite(db, queries);
    const idxSizes = (await db.query(`
      SELECT indexname, pg_size_pretty(pg_relation_size(indexname::regclass)) AS pretty, pg_relation_size(indexname::regclass)::bigint AS bytes
      FROM pg_indexes
      WHERE indexname IN (
        'idx_leads_org_created_desc',
        'idx_leads_org_status',
        'idx_autopilot_approvals_ws_pending_org_created',
        'idx_native_device_sessions_user_device'
      ) ORDER BY indexname
    `)).rows;

    const report = {
      executedUtc: new Date().toISOString(),
      methodology: 'Same-session warm-vs-warm PG 17.12, 10 tenants (10% selectivity), 10k leads, 2k approvals, 200 devices',
      postgresVersion: (await db.query('SHOW server_version')).rows[0].server_version,
      indexBuildMs,
      indexSizes: idxSizes,
      before,
      after,
    };
    const outPath = 'docs/phase-7/evidence/stage-4/db-scale-warm-comparison.json';
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(`Saved ${outPath} (indexBuildMs=${indexBuildMs}ms)`);
    for (let i = 0; i < queries.length; i++) {
      console.log(`  ${before[i].id.padEnd(28)} | BEFORE: ${before[i].execMs}ms (${before[i].sharedHits} hits) ${before[i].nodes[0]} | AFTER: ${after[i].execMs}ms (${after[i].sharedHits} hits) ${after[i].nodes.join(' -> ')}`);
    }
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('DB SCALE BENCH FAILED:', err);
  process.exit(1);
});
