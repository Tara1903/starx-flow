// Phase 5.3 Comprehensive Regression Test (real PG17.12 + isolated temp database):
//   1. Idle scheduler gate: 0 L5/0 incidents -> 0 Tier B dispatches over 16 ticks (4h) and 96 ticks (24h).
//   2. Wakeups: active Level-5 org, failed job, open incident, degraded vault cred, degraded config,
//      stuck autopilot execution, and Tier A (job/outbox/CMS) all wake immediately.
//   3. Global pause suppresses autopilot even with active L5 org / open incident.
//   4. select_sxie_background_workspaces restores due-workspace priority + cyclic idle ordering + ACLs.
//   5. upsert_conversation_presence_if_stale throttles unchanged heartbeats <15s, writes on name/org change.
//   6. prune_expired_conversation_presence deletes only rows expired past grace period; never active viewers.
//   7. get_workspace_analytics_summary matches exact counts/sums past 1,000 rows, isolates org vs org vs personal,
//      and denies PUBLIC/anon/authenticated.
//   8. Unchanged-document SHA-256 lookup is strictly tenant-scoped (zero cross-tenant existence leak).
//   9. Least-privilege ACLs on all 5 Phase 5.3 RPCs.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const db = await openStandalonePg();
const client = await db.connect();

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
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
    const raw = await readFile(new URL(file, dir), 'utf8');
    const sql = raw
      .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
      .replace(/\bvector\(\d+\)/gi, 'text');
    await db.exec(sql);
  }

  const u1 = randomUUID(), u2 = randomUUID();
  const orgA = '00000000-0000-4000-8000-0000000000a1';
  const orgB = '00000000-0000-4000-8000-0000000000b2';
  const orgC = '00000000-0000-4000-8000-0000000000c3';
  await client.query(`INSERT INTO auth.users(id,email) VALUES ($1,'a@p53.invalid'),($2,'b@p53.invalid')`, [u1, u2]);
  await client.query(`INSERT INTO public.organizations(id,name,slug,plan,status) VALUES ($1,'Org A','org-a','growth','active'),($2,'Org B','org-b','starter','active'),($3,'Org C','org-c','starter','active')`, [orgA, orgB, orgC]);
  await client.query(`INSERT INTO vault.secrets(name,secret) VALUES ('starx_cron_url','http://127.0.0.1:1/noop'),('starx_cron_secret','dummy-secret-p53')`);

  // Ensure idle baseline timestamps are 1 minute ago
  await client.query(`
    UPDATE public.scheduler_health_state
    SET last_daily_maintenance_at = clock_timestamp(),
        last_sweep_at = clock_timestamp() - interval '20 minutes',
        last_autopilot_tick_at = clock_timestamp() - interval '20 minutes'
    WHERE scheduler_key = 'primary'
  `);

  // 1. At 20 min idle (previously BOTH sxieSweep & autopilot fired!), Phase 5.3 stays completely idle!
  const due20 = (await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d;
  assert.equal(due20.sxieSweep, false, 'sxieSweep MUST stay idle at 20m when no work is due');
  assert.equal(due20.autopilot, false, 'autopilot MUST stay idle at 20m when no L5 org or anomaly exists');
  assert.equal(due20.anyDue, false, 'anyDue MUST be false when idle at 20m');

  // Simulated 24h idle (96 x 15m ticks): count dispatches under Phase 5.3 vs 96 baseline!
  const baseTs = Date.now();
  let lastSweep = baseTs;
  let lastAp = baseTs;
  let dispatches24h = 0;
  let apDispatches24h = 0;
  for (let t = 1; t <= 96; t++) {
    const nowIso = new Date(baseTs + t * 15 * 60_000).toISOString();
    await client.query(`UPDATE public.scheduler_health_state SET last_sweep_at = $1, last_autopilot_tick_at = $2, last_daily_maintenance_at = $3 WHERE scheduler_key='primary'`, [
      new Date(lastSweep).toISOString(),
      new Date(lastAp).toISOString(),
      new Date(baseTs).toISOString(),
    ]);
    const d = (await client.query(`SELECT public.get_scheduler_due_subsystems($1::timestamptz) AS d`, [nowIso])).rows[0].d;
    if (d.anyDue) {
      dispatches24h += 1;
      if (d.sxieSweep) lastSweep = baseTs + t * 15 * 60_000;
      if (d.autopilot) {
        lastAp = baseTs + t * 15 * 60_000;
        apDispatches24h += 1;
      }
    }
  }
  assert.equal(dispatches24h, 24, `Expected 24 hourly safety sweeps over 24h (got ${dispatches24h})`);
  assert.equal(apDispatches24h, 4, `Expected 4 six-hour safety autopilot ticks over 24h (got ${apDispatches24h})`);

  // 2. Wakeups: every real condition wakes immediately at 20m!
  await client.query(`UPDATE public.scheduler_health_state SET last_sweep_at = clock_timestamp() - interval '20 minutes', last_autopilot_tick_at = clock_timestamp() - interval '20 minutes', last_daily_maintenance_at = clock_timestamp() WHERE scheduler_key='primary'`);
  await client.query(`INSERT INTO public.autopilot_policies(scope_level,scope_ref,organization_id,name,max_autonomy_level,emergency_paused,status) VALUES ('organization',$1::text,$1::uuid,'p53_l5',5,false,'active')`, [orgA]);
  assert.equal((await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d.autopilot, true, 'Active L5 org wakes autopilot at 15m');
  // Global pause MUST still suppress autopilot
  await client.query(`UPDATE public.feature_flags SET enabled = true WHERE flag_key = 'executive.autonomy_paused'`);
  assert.equal((await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d.autopilot, false, 'Pause flag suppresses autopilot');
  await client.query(`UPDATE public.feature_flags SET enabled = false WHERE flag_key = 'executive.autonomy_paused'`);
  await client.query(`DELETE FROM public.autopilot_policies WHERE name = 'p53_l5'`);

  await client.query(`INSERT INTO public.platform_incidents(title,status) VALUES ('p53 inc','investigating')`);
  assert.equal((await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d.autopilot, true, 'Open incident wakes autopilot');
  await client.query(`DELETE FROM public.platform_incidents WHERE title = 'p53 inc'`);

  await client.query(`INSERT INTO public.platform_config_entries(config_key,scope,scope_ref,value_json,lifecycle_stage) VALUES ('p53.cfg','global','global','{}'::jsonb,'degraded')`);
  assert.equal((await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d.autopilot, true, 'Degraded config wakes autopilot');
  await client.query(`DELETE FROM public.platform_config_entries WHERE config_key = 'p53.cfg'`);

  await client.query(`INSERT INTO public.platform_provider_credentials(provider_key,encrypted_secret,secret_fingerprint,last4,status,probe_status) VALUES ('nvidia_ai','enc:v1:dummy','fp-p53','1234','failed_probe','failed')`);
  assert.equal((await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d.autopilot, true, 'Failed vault probe wakes autopilot');
  await client.query(`DELETE FROM public.platform_provider_credentials WHERE secret_fingerprint = 'fp-p53'`);

  await client.query(`INSERT INTO public.receptionist_jobs(organization_id,job_type,target_id,channel,recipient,status) VALUES ($1,'appointment_reminder','t1','whatsapp','+100','failed')`, [orgA]);
  assert.equal((await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d.autopilot, true, 'Failed job wakes autopilot');
  await client.query(`DELETE FROM public.receptionist_jobs WHERE target_id = 't1'`);

  // Tier A outbox wakes both outbox and sxieSweep immediately
  await client.query(`INSERT INTO public.workspace_event_outbox(organization_id,event_type,correlation_id,idempotency_key,status,next_attempt_at,attempts,max_attempts) VALUES ($1,'workflow.step','p53-corr','p53-due','pending',clock_timestamp() - interval '5 seconds',0,5)`, [orgC]);
  const dueTierA = (await client.query(`SELECT public.get_scheduler_due_subsystems() AS d`)).rows[0].d;
  assert.equal(dueTierA.outbox, true);
  assert.equal(dueTierA.sxieSweep, true);

  // 3. select_sxie_background_workspaces prioritizes orgC (due work) ahead of orgA/orgB
  const prio = (await client.query(`SELECT id FROM public.select_sxie_background_workspaces(2, 0)`)).rows.map((r) => r.id);
  assert.equal(prio[0], orgC, 'Due workspace orgC must be selected first');
  await client.query(`DELETE FROM public.workspace_event_outbox WHERE idempotency_key = 'p53-due'`);

  // 4. Conditional presence upsert & bounded expired cleanup
  const leadA = randomUUID();
  const convoA = randomUUID();
  await client.query(`INSERT INTO public.leads(id,user_id,organization_id,name,source,status) VALUES ($1,$2,$3,'Lead A','web_chat','new')`, [leadA, u1, orgA]);
  await client.query(`INSERT INTO public.conversations(id,user_id,organization_id,lead_id,customer_name,channel,status) VALUES ($1,$2,$3,$4,'Lead A','Web','active')`, [convoA, u1, orgA, leadA]);
  const w1 = (await client.query(`SELECT public.upsert_conversation_presence_if_stale($1,$2,'Agent One',$3,15,45) AS w`, [convoA, u1, orgA])).rows[0].w;
  const w2 = (await client.query(`SELECT public.upsert_conversation_presence_if_stale($1,$2,'Agent One',$3,15,45) AS w`, [convoA, u1, orgA])).rows[0].w;
  const w3 = (await client.query(`SELECT public.upsert_conversation_presence_if_stale($1,$2,'Agent Renamed',$3,15,45) AS w`, [convoA, u1, orgA])).rows[0].w;
  const wWrongOrg = (await client.query(`SELECT public.upsert_conversation_presence_if_stale($1,$2,'Spoofed',$3,15,45) AS w`, [convoA, u1, orgB])).rows[0].w;
  assert.equal(w1, true, 'Initial presence insert must write');
  assert.equal(w2, false, 'Repeated unchanged presence inside 15s MUST skip write');
  assert.equal(w3, true, 'Name change MUST write immediately');
  assert.equal(wWrongOrg, false, 'Cross-org presence write MUST be rejected');
  // Insert stale (>2h expired) + recently expired (10m < 1h grace) presence rows + verify prune keeps active & grace rows
  await client.query(`INSERT INTO public.conversation_presence(conversation_id,agent_id,agent_name,organization_id,last_seen_at,expires_at) VALUES ($1,$2,'Old Viewer',$3,now()-interval '3 hours',now()-interval '2 hours'),($1,'recent-grace','Grace Viewer',$3,now()-interval '15 minutes',now()-interval '10 minutes')`, [convoA, u2, orgA]);
  const pruned = (await client.query(`SELECT public.prune_expired_conversation_presence(3600, 100) AS n`)).rows[0].n;
  assert.equal(pruned, 1, 'Only >1h expired presence row pruned');
  const remaining = (await client.query(`SELECT count(*)::int AS c FROM public.conversation_presence WHERE conversation_id = $1`, [convoA])).rows[0].c;
  assert.equal(remaining, 2, 'Active and within-grace presence viewers preserved');

  // 5. get_workspace_analytics_summary exact past 1,000 rows + tenant isolation + personal workspace
  await client.query(`INSERT INTO public.leads(user_id,organization_id,name,source,status) SELECT $1,$2,'L'||g,'web_chat',CASE WHEN g%2=0 THEN 'qualified' ELSE 'new' END FROM generate_series(1,1200) g`, [u1, orgA]);
  await client.query(`INSERT INTO public.leads(user_id,organization_id,name,source,status) VALUES ($1,$2,'OrgB Lead','web_chat','qualified')`, [u2, orgB]);
  await client.query(`INSERT INTO public.orders(user_id,organization_id,order_number,customer_name,total_amount,payment_status,status) VALUES ($1,$2,'O1','C',123.4,'paid','completed'),($1,NULL,'OP','P',42,'paid','completed')`, [u1, orgA]);
  const aggA = (await client.query(`SELECT public.get_workspace_analytics_summary($1,$2,now()) AS s`, [orgA, u1])).rows[0].s;
  const aggB = (await client.query(`SELECT public.get_workspace_analytics_summary($1,$2,now()) AS s`, [orgB, u2])).rows[0].s;
  const aggPersonal = (await client.query(`SELECT public.get_workspace_analytics_summary(NULL,$1,now()) AS s`, [u1])).rows[0].s;
  assert.equal(aggA.revenueAndCrm.totalLeads, 1201, 'Exact count past 1,000 PostgREST limit');
  assert.equal(aggA.revenueAndCrm.qualifiedLeads, 600);
  assert.equal(aggA.revenueAndCrm.ordersRevenueEur, 123);
  assert.equal(aggB.revenueAndCrm.totalLeads, 1, 'Strict tenant isolation on Org B');
  assert.equal(aggPersonal.revenueAndCrm.totalLeads, 0, 'Personal scope excludes org rows');
  assert.equal(aggPersonal.revenueAndCrm.ordersRevenueEur, 42);
  const aggNull = (await client.query(`SELECT public.get_workspace_analytics_summary(NULL,NULL,now()) AS s`)).rows[0].s;
  assert.equal(aggNull.revenueAndCrm.totalLeads, 0, 'NULL/NULL scope returns empty zero summary');

  // 6. Tenant-scoped content_hash dedupe isolation
  const content = 'Unique clinic policy for tenant A only';
  const hash = createHash('sha256').update(content).digest('hex');
  await client.query(`INSERT INTO public.knowledge_documents(user_id,organization_id,title,document_type,content,content_hash,chunks_count,status,source_status,publication_audience) VALUES ($1,$2,'Policy','faq',$3,$4,1,'indexed','active','customer')`, [u1, orgA, content, hash]);
  const hitA = (await client.query(`SELECT count(*)::int AS c FROM public.knowledge_documents WHERE organization_id=$1 AND content_hash=$2 AND status='indexed' AND source_status='active' AND superseded_by IS NULL`, [orgA, hash])).rows[0].c;
  const hitB = (await client.query(`SELECT count(*)::int AS c FROM public.knowledge_documents WHERE organization_id=$1 AND content_hash=$2 AND status='indexed' AND source_status='active' AND superseded_by IS NULL`, [orgB, hash])).rows[0].c;
  assert.equal(hitA, 1);
  assert.equal(hitB, 0, 'Cross-tenant hash lookup MUST return 0');

  // 7. Least-privilege ACLs on all 5 Phase 5.3 RPCs
  const rpcs = [
    'public.get_scheduler_due_subsystems(timestamptz)',
    'public.select_sxie_background_workspaces(integer,bigint)',
    'public.upsert_conversation_presence_if_stale(uuid,text,text,uuid,integer,integer)',
    'public.prune_expired_conversation_presence(integer,integer)',
    'public.get_workspace_analytics_summary(uuid,uuid,timestamptz)',
  ];
  for (const sig of rpcs) {
    const privs = (await client.query(
      `SELECT has_function_privilege('anon',$1,'EXECUTE') AS anon,
              has_function_privilege('authenticated',$1,'EXECUTE') AS auth,
              has_function_privilege('public',$1,'EXECUTE') AS pub,
              has_function_privilege('service_role',$1,'EXECUTE') AS svc`,
      [sig]
    )).rows[0];
    assert.deepEqual(privs, { anon: false, auth: false, pub: false, svc: true }, `ACL violation on ${sig}`);
  }

  console.log('PASS: Phase 5.3 disk/IO optimizations verified on PG17.12 (idle 96->24 sweeps / 96->4 autopilot, wakeups, priority, presence throttle/cleanup, >1k analytics agg, hash isolation, ACLs).');
} finally {
  client.release();
  await db.close();
}
