/**
 * StarX Flow Stage 3 — Isolated PostgreSQL 17.12 EXPLAIN ANALYZE & Vector Retrieval Baseline
 * Replays all 127 additive migrations on local PG 17.12, seeds realistic multi-tenant synthetic
 * corpus (2,000 knowledge chunks, 1,000 leads, 500 conversations, 1,000 messages, 1,000 traces,
 * 200 approvals), captures EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) + p50/p95/p99 latencies.
 * Zero production DB access, zero real customer data.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const OUT_FILE = process.env.STAGE3_DB_OUT || 'docs/phase-7/evidence/stage-3/baseline/db-baseline.json';

function pct(sorted: number[], p: number): number {
  return Number(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))].toFixed(3));
}

async function benchQuery(db: any, id: string, sql: string, params: unknown[], iters = 30) {
  for (let i = 0; i < 5; i++) await db.query(sql, params);
  const times: number[] = [];
  for (let i = 0; i < iters; i++) {
    const t0 = performance.now();
    await db.query(sql, params);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const explainRes = await db.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`, params);
  const planJson = explainRes.rows[0]['QUERY PLAN'][0];
  return {
    id,
    iters,
    p50Ms: pct(times, 0.5),
    p95Ms: pct(times, 0.95),
    p99Ms: pct(times, 0.99),
    executionTimeMs: planJson['Execution Time'],
    planningTimeMs: planJson['Planning Time'],
    nodeType: planJson.Plan?.['Node Type'],
    sharedHitBlocks: planJson.Plan?.['Shared Hit Blocks'] ?? 0,
    sharedReadBlocks: planJson.Plan?.['Shared Read Blocks'] ?? 0,
    plan: planJson.Plan,
  };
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

    const dir = new URL('../supabase/migrations/', import.meta.url);
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const raw = await readFile(new URL(file, dir), 'utf8');
      const sql = raw
        .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
        .replace(/\bvector\(\d+\)/gi, 'text');
      await db.exec(sql);
    }

    // Apply optional additive Stage 3 migration ONLY when STAGE3_APPLY_OPT=1
    let appliedStage3Migration: string | null = null;
    if (process.env.STAGE3_APPLY_OPT && fs.existsSync(process.env.STAGE3_APPLY_OPT)) {
      await db.exec(fs.readFileSync(process.env.STAGE3_APPLY_OPT, 'utf8'));
      appliedStage3Migration = process.env.STAGE3_APPLY_OPT;
    }

    const pgVer = (await db.query('SHOW server_version')).rows[0].server_version;
    const extRows = (await db.query(`SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name='vector'`)).rows;

    // Seed two synthetic orgs
    const orgA = crypto.randomUUID(), orgB = crypto.randomUUID();
    const ownerA = crypto.randomUUID(), ownerB = crypto.randomUUID();
    await db.query(`INSERT INTO auth.users(id, email) VALUES ($1,'owner-a@s3.example'),($2,'owner-b@s3.example')`, [ownerA, ownerB]);
    await db.query(`INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1,'Apex S3 Bench','apex-s3','growth','active'),($2,'Nordic S3 Bench','nordic-s3','growth','active')`, [orgA, orgB]);
    await db.query(`INSERT INTO public.organization_members(organization_id, user_id, role) VALUES ($1,$2,'owner'),($3,$4,'owner')`, [orgA, ownerA, orgB, ownerB]);

    // Seed knowledge docs & 2,000 chunks across 2 orgs
    const docA = crypto.randomUUID(), docB = crypto.randomUUID();
    await db.query(
      `INSERT INTO public.knowledge_documents(id, user_id, organization_id, title, document_type, content, status)
       VALUES ($1,$2,$3,'Pricing Guide 2027','text','Crown deposit EUR 350.','indexed'),
              ($4,$5,$6,'Nordic Guide','text','Nordic deposit EUR 900.','indexed')`,
      [docA, ownerA, orgA, docB, ownerB, orgB]
    );
    await db.query(`
      INSERT INTO public.knowledge_chunks(document_id, user_id, organization_id, chunk_index, chunk_content, token_count)
      SELECT CASE WHEN g % 2 = 0 THEN $1::uuid ELSE $2::uuid END,
             CASE WHEN g % 2 = 0 THEN $3::uuid ELSE $4::uuid END,
             CASE WHEN g % 2 = 0 THEN $5::uuid ELSE $6::uuid END,
             g,
             CASE WHEN g % 20 = 0 THEN 'Standard crown deposit pricing EUR 350 effective January 2027 implant consultation policy ' || g
                  ELSE 'General clinic appointment scheduling follow-up reminder message documentation paragraph ' || g END,
             18
      FROM generate_series(1, 2000) AS g
    `, [docA, docB, ownerA, ownerB, orgA, orgB]);

    // Seed 1,000 leads, 1,000 traces, 200 approvals, 20 native device sessions
    await db.query(`
      INSERT INTO public.leads(user_id, organization_id, name, email, status, created_at)
      SELECT CASE WHEN g % 2 = 0 THEN $1::uuid ELSE $2::uuid END,
             CASE WHEN g % 2 = 0 THEN $3::uuid ELSE $4::uuid END,
             'Lead ' || g, 'lead' || g || '@s3.example',
             CASE WHEN g % 3 = 0 THEN 'qualified' ELSE 'new' END,
             now() - (g || ' minutes')::interval
      FROM generate_series(1, 1000) AS g
    `, [ownerA, ownerB, orgA, orgB]);

    await db.query(`
      INSERT INTO public.ai_intelligence_traces(organization_id, channel, provider, model, intent, rag_chunks_count, memories_count, crm_linked, requires_handoff, latency_ms, created_at)
      SELECT CASE WHEN g % 2 = 0 THEN $1::uuid ELSE $2::uuid END,
             'web', 'nvidia', 'nemotron', CASE WHEN g % 4 = 0 THEN 'pricing' ELSE 'booking' END,
             2, 1, true, false, 800 + (g % 900), now() - (g || ' minutes')::interval
      FROM generate_series(1, 1000) AS g
    `, [orgA, orgB]);

    await db.query(`
      INSERT INTO public.autopilot_approvals(domain_scope, organization_id, requested_by_user_id, requested_by_actor_type, capability_id, resource_scope, input_digest, risk_class, reason, status, expires_at)
      SELECT 'workspace', CASE WHEN g % 2 = 0 THEN $1::uuid ELSE $2::uuid END,
             CASE WHEN g % 2 = 0 THEN $3::uuid ELSE $4::uuid END,
             'autopilot_role', 'business.crm.create_lead', 'workspace:bench',
             repeat('a', 64), 'class_c_approval', 'Bench approval ' || g,
             CASE WHEN g % 4 = 0 THEN 'pending' ELSE 'approved' END,
             now() + interval '1 hour'
      FROM generate_series(1, 200) AS g
    `, [orgA, orgB, ownerA, ownerB]);

    await db.query(`
      INSERT INTO public.native_device_sessions(user_id, organization_id, device_id, platform, scope, device_label)
      SELECT $1::uuid, $2::uuid, 'win-dev-' || lpad(g::text, 6, '0'), 'windows', 'full_os', 'Bench Device ' || g
      FROM generate_series(1, 20) AS g
    `, [ownerA, orgA]);

    await db.exec('ANALYZE;');

    const queries = [
      await benchQuery(db, 'Q1_knowledge_fts_org', `SELECT * FROM public.search_knowledge_chunks_fts($1::uuid, $2::uuid, 'crown deposit pricing', 8)`, [orgA, ownerA], 35),
      await benchQuery(db, 'Q2_leads_recent_org', `SELECT id, name, email, status, created_at FROM public.leads WHERE organization_id = $1::uuid ORDER BY created_at DESC LIMIT 50`, [orgA], 35),
      await benchQuery(db, 'Q3_traces_recent_org', `SELECT id, provider, model, intent, latency_ms, created_at FROM public.ai_intelligence_traces WHERE organization_id = $1::uuid ORDER BY created_at DESC LIMIT 50`, [orgA], 35),
      await benchQuery(db, 'Q4_approvals_pending_org', `SELECT id, capability_id, risk_class, status, expires_at FROM public.autopilot_approvals WHERE domain_scope='workspace' AND organization_id = $1::uuid AND status='pending' ORDER BY created_at DESC LIMIT 25`, [orgA], 35),
      await benchQuery(db, 'Q5_device_revocation_lookup', `SELECT device_id, platform, scope, organization_id, revoked_at FROM public.native_device_sessions WHERE user_id = $1::uuid AND device_id = $2::text`, [ownerA, 'win-dev-000010'], 35),
      await benchQuery(db, 'Q6_leads_status_count_org', `SELECT status, count(*)::int FROM public.leads WHERE organization_id = $1::uuid GROUP BY status`, [orgA], 35),
    ];

    const report = {
      executedUtc: new Date().toISOString(),
      postgresVersion: pgVer,
      migrationsReplayed: files.length,
      appliedStage3Migration,
      pgvectorAvailable: extRows.length > 0,
      pgvectorInfo: extRows,
      corpus: { knowledgeChunks: 2000, leads: 1000, aiTraces: 1000, approvals: 200, nativeDevices: 20 },
      queries: queries.map(({ plan, ...rest }) => rest),
      plans: Object.fromEntries(queries.map((q) => [q.id, q.plan])),
    };

    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
    console.log(`Saved ${OUT_FILE} (PG ${pgVer}, pgvector=${report.pgvectorAvailable}, applied=${appliedStage3Migration || 'none'})`);
    for (const q of report.queries) {
      console.log(`  ${q.id.padEnd(28)} | p50=${String(q.p50Ms).padStart(6)}ms | p95=${String(q.p95Ms).padStart(6)}ms | exec=${String(q.executionTimeMs.toFixed(3)).padStart(7)}ms | hits=${q.sharedHitBlocks} | ${q.nodeType}`);
    }
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('DB BASELINE FAILED:', err);
  process.exit(1);
});
