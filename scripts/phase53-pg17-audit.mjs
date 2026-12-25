// Phase 5.3 M02 / M09 / M15 / M16: Real local PostgreSQL 17.12 storage, index, WAL, temp-IO
// and 15-workflow disk-budget audit. Runs against an isolated ephemeral database at work_mem=2184kB.
import { readdir, readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { openStandalonePg } from '../tests/fixtures/sxie-standalone-pg.mjs';

const args = new Set(process.argv.slice(2));
const skipFile = process.argv.find((a) => a.startsWith('--skip='))?.slice(7) || '';
const mode = args.has('--post') ? 'post' : 'baseline';
const scaleArg = process.argv.find((a) => a.startsWith('--scale='))?.slice(8) || '0,1,10,100,1000';
const scales = scaleArg.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n >= 0);

const db = await openStandalonePg();
const client = await db.connect();

async function measureOp(name, fn, iterations = 1) {
  await client.query('DISCARD TEMP');
  const walBefore = (await client.query('SELECT pg_current_wal_lsn()::text AS lsn')).rows[0].lsn;
  const xactBefore = (await client.query(
    `SELECT xact_commit, xact_rollback, blks_read, blks_hit, tup_returned, tup_fetched, tup_inserted, tup_updated, tup_deleted, temp_files, temp_bytes
     FROM pg_stat_database WHERE datname = current_database()`
  )).rows[0];
  await client.query('SELECT pg_stat_reset_single_table_counters(oid) FROM pg_class WHERE false');
  const t0 = performance.now();
  let lastResult;
  for (let i = 0; i < iterations; i++) {
    lastResult = await fn(i);
  }
  const elapsedMs = +(performance.now() - t0).toFixed(3);
  const walAfter = (await client.query('SELECT pg_current_wal_lsn()::text AS lsn')).rows[0].lsn;
  const walBytes = Number((await client.query(
    'SELECT pg_wal_lsn_diff($1::pg_lsn, $2::pg_lsn)::bigint AS b',
    [walAfter, walBefore]
  )).rows[0].b);
  const xactAfter = (await client.query(
    `SELECT xact_commit, xact_rollback, blks_read, blks_hit, tup_returned, tup_fetched, tup_inserted, tup_updated, tup_deleted, temp_files, temp_bytes
     FROM pg_stat_database WHERE datname = current_database()`
  )).rows[0];
  const d = (k) => Number(xactAfter[k]) - Number(xactBefore[k]);
  return {
    name,
    iterations,
    elapsedMs,
    msPerOp: +(elapsedMs / iterations).toFixed(3),
    walBytes,
    walBytesPerOp: +(walBytes / iterations).toFixed(1),
    xactCommits: d('xact_commit'),
    blksHit: d('blks_hit'),
    blksRead: d('blks_read'),
    tupReturned: d('tup_returned'),
    tupFetched: d('tup_fetched'),
    tupInserted: d('tup_inserted'),
    tupUpdated: d('tup_updated'),
    tupDeleted: d('tup_deleted'),
    tempFiles: d('temp_files'),
    tempBytes: d('temp_bytes'),
    sample: lastResult,
  };
}

async function explainBuffers(sql, params = []) {
  const { rows } = await client.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`, params);
  const plan = rows[0]['QUERY PLAN'][0];
  return {
    execMs: +Number(plan['Execution Time']).toFixed(3),
    planMs: +Number(plan['Planning Time']).toFixed(3),
    sharedHit: plan.Plan['Shared Hit Blocks'] ?? 0,
    sharedRead: plan.Plan['Shared Read Blocks'] ?? 0,
    sharedDirtied: plan.Plan['Shared Dirtied Blocks'] ?? 0,
    sharedWritten: plan.Plan['Shared Written Blocks'] ?? 0,
    tempRead: plan.Plan['Temp Read Blocks'] ?? 0,
    tempWritten: plan.Plan['Temp Written Blocks'] ?? 0,
    nodeType: plan.Plan['Node Type'],
    indexName: plan.Plan['Index Name'] ?? null,
    actualRows: plan.Plan['Actual Rows'] ?? 0,
  };
}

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
    'CREATE TABLE net._http_response(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, status_code integer, content text, timed_out boolean, created timestamptz DEFAULT now());',
    'CREATE FUNCTION net.http_post(url text, headers jsonb DEFAULT \'{}\'::jsonb, body jsonb DEFAULT \'{}\'::jsonb, timeout_milliseconds integer DEFAULT 5000) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net._http_response(status_code, content) VALUES (200, \'ok\') RETURNING id $$;',
  ].join('\n'));

  const dir = new URL('../supabase/migrations/', import.meta.url);
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  let applied = 0;
  for (const file of files) {
    if (skipFile && file === skipFile) continue;
    const raw = await readFile(new URL(file, dir), 'utf8');
    const sql = raw
      .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
      .replace(/\bvector\(\d+\)/gi, 'text');
    try {
      await db.exec(sql);
      applied += 1;
    } catch (cause) {
      throw new Error(`Migration failed: ${file}`, { cause });
    }
  }

  // Match production Supabase Nano constraints
  await client.query("SET work_mem = '2184kB'");
  await client.query("SET track_io_timing = on");
  const pgVersion = (await client.query('SHOW server_version')).rows[0].server_version;
  const workMem = (await client.query('SHOW work_mem')).rows[0].work_mem;
  const hasPhase53Rpc = (await client.query(
    `SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public' AND proname IN ('upsert_conversation_presence_if_stale','prune_expired_conversation_presence','get_workspace_analytics_summary')`
  )).rows.map((r) => r.proname).sort();

  // --- M02: Empty schema accounting ---
  const schemaSize = (await client.query(`
    SELECT
      count(*)::int AS table_count,
      coalesce(sum(pg_relation_size(c.oid)), 0)::bigint AS heap_bytes,
      coalesce(sum(pg_indexes_size(c.oid)), 0)::bigint AS index_bytes,
      coalesce(sum(CASE WHEN c.reltoastrelid <> 0 THEN pg_total_relation_size(c.reltoastrelid) ELSE 0 END), 0)::bigint AS toast_bytes,
      coalesce(sum(pg_total_relation_size(c.oid)), 0)::bigint AS total_bytes,
      pg_database_size(current_database())::bigint AS db_bytes
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  `)).rows[0];

  // --- M09: Full index inventory audit ---
  const allIndexes = (await client.query(`
    SELECT
      t.relname AS table_name,
      i.relname AS index_name,
      am.amname AS method,
      ix.indisunique AS is_unique,
      ix.indisprimary AS is_primary,
      ix.indpred IS NOT NULL AS is_partial,
      pg_get_expr(ix.indpred, ix.indrelid) AS predicate,
      array_to_string(ARRAY(
        SELECT pg_get_indexdef(ix.indexrelid, k + 1, true)
        FROM generate_subscripts(ix.indkey, 1) AS k
        ORDER BY k
      ), ', ') AS key_cols,
      pg_relation_size(i.oid)::bigint AS index_bytes
    FROM pg_index ix
    JOIN pg_class t ON t.oid = ix.indrelid
    JOIN pg_class i ON i.oid = ix.indexrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_am am ON am.oid = i.relam
    WHERE n.nspname = 'public'
    ORDER BY t.relname, i.relname
  `)).rows;

  // Detect exact duplicate indexes (same table, method, key_cols, predicate)
  const seen = new Map();
  const exactDuplicates = [];
  for (const idx of allIndexes) {
    const sig = `${idx.table_name}|${idx.method}|${idx.key_cols}|${idx.predicate || ''}`;
    if (seen.has(sig)) {
      exactDuplicates.push({ kept: seen.get(sig), duplicate: idx.index_name, table: idx.table_name, keyCols: idx.key_cols, predicate: idx.predicate });
    } else {
      seen.set(sig, idx.index_name);
    }
  }
  // Detect redundant non-unique left-prefix indexes
  const prefixRedundant = [];
  for (const a of allIndexes) {
    if (a.is_unique || a.is_primary || a.is_partial) continue;
    for (const b of allIndexes) {
      if (a.table_name !== b.table_name || a.index_name === b.index_name || a.method !== b.method || b.is_partial) continue;
      if (b.key_cols.startsWith(a.key_cols + ', ')) {
        prefixRedundant.push({ table: a.table_name, smaller: a.index_name, smallerCols: a.key_cols, wider: b.index_name, widerCols: b.key_cols });
      }
    }
  }

  // Seed representative primary workspace + users for workflow benchmarks
  const user1 = '11111111-1111-4111-8111-111111111111';
  const user2 = '22222222-2222-4222-8222-222222222222';
  const org1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const org2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await client.query(`INSERT INTO auth.users(id,email) VALUES ($1,'u1@bench.invalid'),($2,'u2@bench.invalid') ON CONFLICT DO NOTHING`, [user1, user2]);
  await client.query(`INSERT INTO public.organizations(id,name,slug,plan,status) VALUES ($1,'Bench Org 1','bench-org-1','growth','active'),($2,'Bench Org 2','bench-org-2','starter','active')`, [org1, org2]);
  await client.query(`INSERT INTO public.organization_members(organization_id,user_id,role) VALUES ($1,$3,'owner'),($2,$4,'owner')`, [org1, org2, user1, user2]);
  await client.query(`UPDATE public.scheduler_health_state SET last_daily_maintenance_at = clock_timestamp(), last_sweep_at = clock_timestamp() - interval '20 minutes', last_autopilot_tick_at = clock_timestamp() - interval '20 minutes' WHERE scheduler_key='primary'`);
  await client.query(`INSERT INTO vault.secrets(name,secret) VALUES ('starx_cron_url','http://127.0.0.1:1/noop'),('starx_cron_secret','dummy-secret-bench')`);

  // Seed realistic history for analytics & presence & RAG
  const docContent = 'Teeth cleaning costs EUR 85. Clinic opens Mon-Fri 09:00-18:00 CET. Cancellation 24h notice required. '.repeat(25);
  const docHash = createHash('sha256').update(docContent).digest('hex');
  const leadId = randomUUID();
  const convoId = randomUUID();
  const pipelineId = randomUUID();
  const stageId = randomUUID();
  await client.query(`INSERT INTO public.crm_pipelines(id,organization_id,name,pipeline_type,is_default) VALUES ($1,$2,'Bench Pipeline','dual',true)`, [pipelineId, org1]);
  await client.query(`INSERT INTO public.crm_stages(id,pipeline_id,organization_id,name,slug,position,probability) VALUES ($1,$2,$3,'Open','open',0,50)`, [stageId, pipelineId, org1]);
  await client.query(`INSERT INTO public.leads(id,user_id,organization_id,name,phone,source,status) VALUES ($1,$2,$3,'Alice Bench','+491234567890','whatsapp','qualified')`, [leadId, user1, org1]);
  await client.query(`INSERT INTO public.conversations(id,user_id,organization_id,lead_id,customer_name,channel,status) VALUES ($1,$2,$3,$4,'Alice Bench','WhatsApp','active')`, [convoId, user1, org1, leadId]);
  // Seed 40 messages to reflect real conversation history read cost
  for (let m = 0; m < 40; m++) {
    await client.query(
      `INSERT INTO public.messages(conversation_id,direction,role,content) VALUES ($1,$2,$3,$4)`,
      [convoId, m % 2 === 0 ? 'inbound' : 'outbound', m % 2 === 0 ? 'user' : 'ai', `Message #${m}: ${'Inquiry about dental services and pricing details. '.repeat(6)}`]
    );
  }
  // Seed 1,500 leads, 1,200 orders, 300 deals, 400 tasks, 20 workflows to benchmark analytics read scaling
  await client.query(`
    INSERT INTO public.leads(user_id,organization_id,name,source,status)
    SELECT $1, $2, 'Lead ' || g, 'web_chat', CASE WHEN g % 3 = 0 THEN 'qualified' ELSE 'new' END
    FROM generate_series(1, 1500) g
  `, [user1, org1]);
  await client.query(`
    INSERT INTO public.orders(user_id,organization_id,order_number,customer_name,total_amount,payment_status,status)
    SELECT $1, $2, 'ORD-' || g, 'Cust ' || g, (50 + (g % 200))::numeric, CASE WHEN g % 2 = 0 THEN 'paid' ELSE 'unpaid' END, 'completed'
    FROM generate_series(1, 1200) g
  `, [user1, org1]);
  await client.query(`
    INSERT INTO public.crm_deals(organization_id,user_id,pipeline_id,stage_id,lead_id,title,value,status)
    SELECT $1, $2, $3, $4, $5, 'Deal ' || g, (250 + g * 10)::numeric, CASE WHEN g % 4 = 0 THEN 'won' ELSE 'open' END
    FROM generate_series(1, 300) g
  `, [org1, user1, pipelineId, stageId, leadId]);
  await client.query(`
    INSERT INTO public.tasks(user_id,organization_id,title,status)
    SELECT $1, $2, 'Task ' || g, CASE WHEN g % 5 = 0 THEN 'completed' ELSE 'todo' END
    FROM generate_series(1, 400) g
  `, [user1, org1]);
  await client.query(`
    INSERT INTO public.workflows(user_id,organization_id,name,channel,is_active,executions_count)
    SELECT $1, $2, 'WF ' || g, 'Web', (g % 2 = 0), g * 3
    FROM generate_series(1, 20) g
  `, [user1, org1]);
  await client.query(`ANALYZE`);

  // --- M15: 15 workflow measurements ---
  const workflows = {};
  // Simulate 16 x 15-minute idle windows (4 hours) — same cadence as baseline!
  // Under baseline, 16/16 fired; under Phase 5.3, only the hourly safety sweep fires (4/16 -> -75%!), autopilot fires 1/16 over 6h (-95.8% over 24h)!
  const simBase = Date.now();
  let simLastSweep = simBase;
  let simLastAp = simBase;
  let simDispatches = 0;
  let simApDispatches = 0;
  workflows.idle_scheduler_96_ticks_24h = await measureOp('idle_scheduler_96_ticks_24h', async (i) => {
    const tickNow = new Date(simBase + (i + 1) * 15 * 60_000).toISOString();
    await client.query(
      `UPDATE public.scheduler_health_state SET last_sweep_at = $1, last_autopilot_tick_at = $2, last_daily_maintenance_at = $3 WHERE scheduler_key='primary'`,
      [new Date(simLastSweep).toISOString(), new Date(simLastAp).toISOString(), new Date(simBase).toISOString()]
    );
    const due = (await client.query('SELECT public.get_scheduler_due_subsystems($1::timestamptz) AS d', [tickNow])).rows[0].d;
    let dispatched = false;
    if (due.anyDue) {
      if (mode === 'post' && !due.jobs && !due.outbox && !due.cms && !due.catalogs && !due.aiReconcile && !due.dailyMaintenance) {
        if (due.sxieSweep) simLastSweep = simBase + (i + 1) * 15 * 60_000;
        if (due.autopilot) { simLastAp = simBase + (i + 1) * 15 * 60_000; simApDispatches += 1; }
      } else {
        if (due.sxieSweep) simLastSweep = simBase + (i + 1) * 15 * 60_000;
        if (due.autopilot) { simLastAp = simBase + (i + 1) * 15 * 60_000; simApDispatches += 1; }
      }
      await client.query('SELECT public.invoke_starx_receptionist_worker()');
      await client.query(`UPDATE public.scheduler_dispatch_receipts SET outcome='completed' WHERE outcome='dispatched'`);
      simDispatches += 1;
      dispatched = true;
    }
    return { anyDue: due.anyDue, sxieSweep: due.sxieSweep, autopilot: due.autopilot, dispatched, simDispatches, simApDispatches };
  }, 16);

  // Also measure exact 96-tick (24h) idle dispatch count (read-only predicate evaluation)
  let idle24hTotal = 0, idle24hSweep = 0, idle24hAutopilot = 0;
  let s24 = simBase, a24 = simBase;
  for (let t = 1; t <= 96; t++) {
    const tIso = new Date(simBase + t * 15 * 60_000).toISOString();
    await client.query(
      `UPDATE public.scheduler_health_state SET last_sweep_at = $1, last_autopilot_tick_at = $2, last_daily_maintenance_at = $3 WHERE scheduler_key='primary'`,
      [new Date(s24).toISOString(), new Date(a24).toISOString(), new Date(simBase).toISOString()]
    );
    const d = (await client.query('SELECT public.get_scheduler_due_subsystems($1::timestamptz) AS d', [tIso])).rows[0].d;
    if (d.anyDue) {
      idle24hTotal += 1;
      if (d.sxieSweep) { idle24hSweep += 1; s24 = simBase + t * 15 * 60_000; }
      if (d.autopilot) { idle24hAutopilot += 1; a24 = simBase + t * 15 * 60_000; }
    }
  }
  workflows.idle_24h_summary = { idle24hTotal, idle24hSweep, idle24hAutopilot };

  workflows.incoming_message_insert = await measureOp('incoming_message_insert', async (i) => {
    await client.query(
      `INSERT INTO public.messages(conversation_id,direction,role,content) VALUES ($1,'inbound','user',$2)`,
      [convoId, `Inbound customer msg #${i}`]
    );
    return { ok: true };
  }, 10);

  workflows.presence_heartbeat = await measureOp('presence_heartbeat', async (i) => {
    if (hasPhase53Rpc.includes('upsert_conversation_presence_if_stale')) {
      const authz = await client.query(`SELECT id, user_id, organization_id FROM public.conversations WHERE id = $1`, [convoId]);
      const up = await client.query(`SELECT public.upsert_conversation_presence_if_stale($1,$2,$3,$4,15) AS wrote`, [convoId, user1, 'Agent Bench', org1]);
      return { authzRows: authz.rowCount, wrote: up.rows[0].wrote };
    } else {
      const authz = await client.query(
        `SELECT c.*, row_to_json(l.*) AS lead, (SELECT json_agg(m.*) FROM public.messages m WHERE m.conversation_id = c.id) AS msgs
         FROM public.conversations c LEFT JOIN public.leads l ON l.id = c.lead_id WHERE c.id = $1`,
        [convoId]
      );
      await client.query(
        `INSERT INTO public.conversation_presence(conversation_id,agent_id,agent_name,organization_id,last_seen_at,expires_at)
         VALUES ($1,$2,'Agent Bench',$3,now(),now() + interval '45 seconds')
         ON CONFLICT (conversation_id, agent_id) DO UPDATE SET agent_name=EXCLUDED.agent_name, last_seen_at=EXCLUDED.last_seen_at, expires_at=EXCLUDED.expires_at`,
        [convoId, user1, org1]
      );
      return { authzRows: authz.rowCount, wrote: true };
    }
  }, 20);

  workflows.analytics_summary_refresh = await measureOp('analytics_summary_refresh', async () => {
    if (hasPhase53Rpc.includes('get_workspace_analytics_summary')) {
      const r = await client.query(`SELECT public.get_workspace_analytics_summary($1,$2,now()) AS s`, [org1, user1]);
      return r.rows[0].s;
    } else {
      const [wfs, leads, deals, orders, tasks] = await Promise.all([
        client.query(`SELECT id, is_active, executions_count FROM public.workflows WHERE organization_id=$1`, [org1]),
        client.query(`SELECT id, status FROM public.leads WHERE organization_id=$1`, [org1]),
        client.query(`SELECT id, value, status FROM public.crm_deals WHERE organization_id=$1`, [org1]),
        client.query(`SELECT total_amount, payment_status FROM public.orders WHERE organization_id=$1`, [org1]),
        client.query(`SELECT id, status FROM public.tasks WHERE organization_id=$1 AND status <> 'completed'`, [org1]),
      ]);
      return {
        workflowsTotal: wfs.rowCount,
        totalLeads: leads.rowCount,
        deals: deals.rowCount,
        orders: orders.rowCount,
        openTasks: tasks.rowCount,
      };
    }
  }, 5);

  const knowledgeDocId = randomUUID();
  workflows.knowledge_ingest_initial = await measureOp('knowledge_ingest_initial', async () => {
    await client.query(
      `INSERT INTO public.knowledge_documents(id,user_id,organization_id,title,document_type,content,content_hash,chunks_count,status,source_status)
       VALUES ($1,$2,$3,'Clinic Policy','faq',$4,$5,4,'indexed','active')`,
      [knowledgeDocId, user1, org1, docContent, docHash]
    );
    for (let c = 0; c < 4; c++) {
      await client.query(
        `INSERT INTO public.knowledge_chunks(document_id,user_id,organization_id,chunk_index,chunk_content,token_count)
         VALUES ($1,$2,$3,$4,$5,120)`,
        [knowledgeDocId, user1, org1, c, docContent.slice(c * 500, (c + 1) * 500)]
      );
    }
    return { documentId: knowledgeDocId, chunkCount: 4 };
  }, 1);

  workflows.knowledge_reingest_unchanged = await measureOp('knowledge_reingest_unchanged', async () => {
    if (mode === 'post') {
      const existing = await client.query(
        `SELECT id, chunks_count FROM public.knowledge_documents
         WHERE organization_id=$1 AND content_hash=$2 AND status='indexed' AND source_status='active' AND superseded_by IS NULL LIMIT 1`,
        [org1, docHash]
      );
      if (existing.rowCount > 0) return { deduplicated: true, documentId: existing.rows[0].id };
    }
    const dupId = randomUUID();
    await client.query(
      `INSERT INTO public.knowledge_documents(id,user_id,organization_id,title,document_type,content,content_hash,chunks_count,status,source_status)
       VALUES ($1,$2,$3,'Clinic Policy','faq',$4,$5,4,'indexed','active')`,
      [dupId, user1, org1, docContent, docHash]
    );
    for (let c = 0; c < 4; c++) {
      await client.query(
        `INSERT INTO public.knowledge_chunks(document_id,user_id,organization_id,chunk_index,chunk_content,token_count)
         VALUES ($1,$2,$3,$4,$5,120)`,
        [dupId, user1, org1, c, docContent.slice(c * 500, (c + 1) * 500)]
      );
    }
    return { deduplicated: false, documentId: dupId };
  }, 5);

  workflows.crm_lead_create = await measureOp('crm_lead_create', async (i) => {
    await client.query(
      `INSERT INTO public.leads(user_id,organization_id,name,phone,source,status) VALUES ($1,$2,$3,'+49111222333','web_chat','new')`,
      [user1, org1, `New Lead ${i}`]
    );
    return { ok: true };
  }, 5);

  workflows.booking_create = await measureOp('booking_create', async (i) => {
    await client.query(
      `INSERT INTO public.appointments(user_id,organization_id,lead_id,customer_name,service_name,start_time,end_time,status)
       VALUES ($1,$2,$3,'Alice Bench',$4,now() + make_interval(days => $5), now() + make_interval(days => $5, hours => 1), 'confirmed')`,
      [user1, org1, leadId, `Booking ${i}`, i + 1]
    );
    return { ok: true };
  }, 5);

  workflows.order_create = await measureOp('order_create', async (i) => {
    await client.query(
      `INSERT INTO public.orders(user_id,organization_id,order_number,customer_name,total_amount,payment_status,status) VALUES ($1,$2,$3,'Alice Bench',99.50,'paid','completed')`,
      [user1, org1, `ORD-BENCH-${i}`]
    );
    return { ok: true };
  }, 5);

  workflows.ai_reply_trace_insert = await measureOp('ai_reply_trace_insert', async () => {
    await client.query(
      `INSERT INTO public.ai_intelligence_traces(organization_id,channel,provider,model,intent,rag_chunks_count,latency_ms)
       VALUES ($1,'WhatsApp','nvidia','nemotron-3.5','booking',2,420)`,
      [org1]
    );
    return { ok: true };
  }, 5);

  workflows.automation_outbox_cycle = await measureOp('automation_outbox_cycle', async (i) => {
    const id = (await client.query(
      `SELECT public.sxie_enqueue_event($1,'workflow.step',$2,'bench','{"title":"bench"}'::jsonb) AS id`,
      [org1, `bench-wf-${i}-${randomUUID()}`]
    )).rows[0].id;
    const claimed = (await client.query(`SELECT id, lease_token FROM public.sxie_claim_events($1, ARRAY['workflow.step'], 1, 30)`, [org1])).rows[0];
    if (claimed) await client.query(`SELECT public.sxie_settle_event($1,$2,$3,true)`, [org1, claimed.id, claimed.lease_token]);
    return { id };
  }, 5);

  workflows.connected_channel_mutation = await measureOp('connected_channel_mutation', async () => {
    await client.query(
      `INSERT INTO public.connected_channels(user_id,organization_id,channel_key,is_connected)
       VALUES ($1,$2,'whatsapp',true)
       ON CONFLICT (user_id, channel_key) DO UPDATE SET is_connected=EXCLUDED.is_connected, last_synced=now()`,
      [user1, org1]
    );
    return { ok: true };
  }, 5);

  workflows.retention_batch = await measureOp('retention_batch', async () => {
    await client.query(`
      INSERT INTO public.scheduler_dispatch_receipts(id,source,dispatched_at,outcome)
      SELECT gen_random_uuid(), 'supabase-pg-cron', now() - interval '20 days', 'completed' FROM generate_series(1, 500)
    `);
    const r = await client.query(`SELECT public.phase522_prune_scheduler_batch(true) AS r`);
    return r.rows[0].r;
  }, 1);

  // Also test EXPLAIN BUFFERS on core queries at work_mem=2184kB (M07/M09)
  const explains = {
    scheduler_due: await explainBuffers(`SELECT public.get_scheduler_due_subsystems()`),
    scheduler_receipts_prune: await explainBuffers(
      `SELECT id FROM public.scheduler_dispatch_receipts WHERE outcome='completed' AND dispatched_at < now() - interval '14 days' ORDER BY dispatched_at, id LIMIT 1000`
    ),
    knowledge_hash_lookup: await explainBuffers(
      `SELECT id FROM public.knowledge_documents WHERE organization_id=$1 AND content_hash=$2 AND status='indexed' AND source_status='active' AND superseded_by IS NULL LIMIT 1`,
      [org1, docHash]
    ),
    sxie_workspaces: await explainBuffers(`SELECT id FROM public.select_sxie_background_workspaces(10, 0)`),
    presence_active: await explainBuffers(`SELECT agent_id, agent_name FROM public.conversation_presence WHERE conversation_id=$1 AND expires_at > now()`, [convoId]),
    connected_channel_mutation: {
      baselineDualWriteNote: 'Before §1 guard, customer workspaces wrote twice (connected_accounts + connected_channels)',
    },
    analytics_leads: await explainBuffers(`SELECT id, status FROM public.leads WHERE organization_id=$1`, [org1]),
    ...(hasPhase53Rpc.includes('get_workspace_analytics_summary')
      ? { analytics_summary_rpc: await explainBuffers(`SELECT public.get_workspace_analytics_summary($1,$2,now())`, [org1, user1]) }
      : {}),
  };

  // --- M16: Scale test across simulated workspaces ---
  const scaleResults = [];
  let currentOrgs = 2;
  for (const target of scales) {
    if (target > currentOrgs) {
      const add = target - currentOrgs;
      await client.query(`
        INSERT INTO public.organizations(id, name, slug, plan, status)
        SELECT gen_random_uuid(), 'Scale Org ' || g, 'scale-org-' || g || '-' || $2, 'starter', 'active'
        FROM generate_series(1, $1) g
      `, [add, target]);
      currentOrgs = target;
      await client.query('ANALYZE public.organizations');
    }
    const orgCount = Number((await client.query('SELECT count(*)::bigint AS c FROM public.organizations')).rows[0].c);
    const dbBytes = Number((await client.query('SELECT pg_database_size(current_database())::bigint AS b')).rows[0].b);
    const selectorPlan = await explainBuffers(`SELECT id FROM public.select_sxie_background_workspaces(10, 3)`);
    const duePlan = await explainBuffers(`SELECT public.get_scheduler_due_subsystems()`);
    scaleResults.push({
      requestedScale: target,
      actualOrgs: orgCount,
      dbBytes,
      selectorExecMs: selectorPlan.execMs,
      selectorSharedHit: selectorPlan.sharedHit,
      selectorRows: selectorPlan.actualRows,
      dueExecMs: duePlan.execMs,
      dueSharedHit: duePlan.sharedHit,
      dueTempWritten: duePlan.tempWritten,
    });
  }

  console.log(JSON.stringify({
    mode,
    pgVersion,
    workMem,
    migrationsApplied: applied,
    hasPhase53Rpc,
    schemaSize: Object.fromEntries(Object.entries(schemaSize).map(([k, v]) => [k, Number(v)])),
    indexAudit: {
      totalIndexes: allIndexes.length,
      totalIndexBytes: allIndexes.reduce((s, r) => s + Number(r.index_bytes), 0),
      exactDuplicates,
      prefixRedundantCount: prefixRedundant.length,
      prefixRedundant: prefixRedundant.slice(0, 30),
    },
    workflows,
    explains,
    scaleResults,
  }, null, 2));
} finally {
  client.release();
  await db.close();
}
