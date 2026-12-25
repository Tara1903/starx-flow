import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const db = await openStandalonePg();
const org = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sibling = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const actor = '11111111-1111-4111-8111-111111111111';
const peer = '22222222-2222-4222-8222-222222222222';
const clients = [];
const connect = async () => {
  const client = await db.connect();
  clients.push(client);
  return client;
};
const value = async (client, sql, params) => Object.values((await client.query(sql, params)).rows[0] ?? {})[0];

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
    'CREATE FUNCTION cron.unschedule(id bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;',
    'CREATE FUNCTION cron.schedule(n text, s text, c text) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO cron.job(jobname,schedule,command) VALUES(n,s,c) RETURNING jobid $$;',
  ].join('\n'));
  const directory = new URL('../supabase/migrations/', import.meta.url);
  const files = (await readdir(directory)).filter(file => file.endsWith('.sql')).sort();
  const upgradeStart = '20261211010000_sxie_v2_core_foundation.sql';
  const upgradeIndex = files.indexOf(upgradeStart);
  assert.ok(upgradeIndex > 0, 'Forward migration boundary must be present.');
  const upgradeDocument = '77777777-7777-4777-8777-777777777771';
  const upgradeChunk = '77777777-7777-4777-8777-777777777772';
  const legacyQuery = (workspace, user) => db.query(
    "SELECT id, document_id, chunk_content FROM public.search_knowledge_chunks_fts($1,$2,'quartz schedule',5)",
    [user, workspace]);
  let originalLegacy;
  const timings = [];
  for (const file of files) {
    if (file === upgradeStart) {
      await db.query("INSERT INTO auth.users(id,email) VALUES ($1,'owner-a@fixture.invalid'), ($2,'owner-b@fixture.invalid')", [actor, peer]);
      await db.query("INSERT INTO organizations(id,name,slug,plan) VALUES ($1,'Synthetic Studio A','sxie-tcp-a','starter'), ($2,'Synthetic Studio B','sxie-tcp-b','starter')", [org, sibling]);
      await db.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES ($1,$3,'owner'), ($2,$4,'owner')", [org, sibling, actor, peer]);
      await db.query(
        "INSERT INTO public.knowledge_documents(id,user_id,organization_id,title,document_type,content,status) VALUES ($1,$2,$3,'Legacy fixture schedule','faq','Quartz schedule is weekdays','indexed')",
        [upgradeDocument, actor, org]);
      await db.query(
        "INSERT INTO public.knowledge_chunks(id,document_id,user_id,organization_id,chunk_index,chunk_content,token_count) VALUES ($1,$2,$3,$4,0,'Quartz schedule is weekdays',4)",
        [upgradeChunk, upgradeDocument, actor, org]);
      originalLegacy = (await legacyQuery(org, actor)).rows;
      assert.deepEqual(originalLegacy, [{ id: upgradeChunk, document_id: upgradeDocument, chunk_content: 'Quartz schedule is weekdays' }]);
      assert.equal((await legacyQuery(sibling, peer)).rowCount, 0);
    }
    const source = await readFile(new URL(file, directory), 'utf8');
    const sql = source
      .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
      .replace(/\bvector\(\d+\)/gi, 'text');
    const started = performance.now();
    try { await db.exec(sql); }
    catch (cause) { throw new Error('Standalone migration failed: ' + file, { cause }); }
    if (file >= upgradeStart) {
      timings.push({ file, elapsedMs: Number((performance.now() - started).toFixed(3)) });
    }
  }
  assert.ok(originalLegacy);
  assert.deepEqual((await legacyQuery(org, actor)).rows, originalLegacy, 'Existing legacy callers must retrieve the same source.');
  assert.equal((await legacyQuery(sibling, peer)).rowCount, 0);
  assert.equal(await value(db, 'SELECT organization_id FROM public.knowledge_chunks WHERE id=$1', [upgradeChunk]), org);
  assert.equal(await value(db, "SELECT has_function_privilege('authenticated','public.search_knowledge_chunks_fts(uuid,uuid,text,integer)','EXECUTE')"), false);
  console.log('PASS: synthetic pre-SXIE workspace, membership and knowledge retain legacy retrieval after the ordered forward upgrade.');
  console.log(JSON.stringify({ replayedBase: upgradeIndex, forwardMigrations: timings }));
  const a = await connect();
  const b = await connect();
  const c = await connect();
  const pids = await Promise.all([a, b, c].map(client => value(client, 'SELECT pg_backend_pid()')));
  assert.equal(new Set(pids).size, 3);
  assert.equal(await value(a, "SELECT inet_server_addr()::text"), '127.0.0.1/32');
  await Promise.all([a, b, c].map(client => client.query('SET ROLE service_role')));

  const editId = await value(a, "INSERT INTO workflows(user_id,organization_id,name,channel) VALUES ($1,$2,'Original fixture workflow','Web') RETURNING id", [actor, org]);
  const saveDraft = (client, workspace, user, name, revision) => client.query(
    'UPDATE workflows SET name=$1 WHERE id=$2 AND edit_version=$3 AND (organization_id=$4 OR (organization_id IS NULL AND user_id=$5)) RETURNING edit_version',
    [name, editId, revision, workspace, user]);
  assert.equal((await saveDraft(c, sibling, peer, 'Foreign draft', 0)).rowCount, 0);
  const editResults = await Promise.all([saveDraft(a, org, actor, 'Draft A', 0), saveDraft(b, org, actor, 'Draft B', 0)]);
  assert.deepEqual(editResults.map(result => result.rowCount).sort(), [0, 1]);
  assert.equal(Number(await value(c, 'SELECT edit_version FROM workflows WHERE id=$1', [editId])), 1);
  assert.equal((await saveDraft(c, org, actor, 'Stale draft', 0)).rowCount, 0);
  assert.equal((await saveDraft(c, org, actor, 'Reviewed draft', 1)).rowCount, 1);
  await a.query('DELETE FROM workflows WHERE id=$1', [editId]);
  console.log('PASS: independent TCP workflow editors admit one revision, reject stale and foreign edits, and allow a reviewed retry.');

  const enqueue = (client, workspace, type, key) => value(client,
    "SELECT sxie_enqueue_event($1,$2,$3,'fixture-tcp','{}')", [workspace, type, key]);
  const claim = (client, workspace, type, limit = 1, seconds = 5) => client.query(
    'SELECT id, lease_token, attempts FROM sxie_claim_events($1, ARRAY[$2], $3, $4)',
    [workspace, type, limit, seconds]);
  const settle = (client, workspace, event, succeeded) => value(client,
    'SELECT sxie_settle_event($1,$2,$3,$4)', [workspace, event.id, event.lease_token, succeeded]);

  const ids = new Set();
  for (let i = 0; i < 6; i += 1) ids.add(await enqueue(a, org, 'fixture.claim', 'claim-' + i));
  const siblingEvent = await enqueue(a, sibling, 'fixture.claim', 'claim-0');
  assert.equal(ids.has(siblingEvent), false);
  await a.query('BEGIN');
  const first = (await claim(a, org, 'fixture.claim', 2, 30)).rows;
  const independent = await Promise.all([claim(b, org, 'fixture.claim', 2, 30), claim(c, org, 'fixture.claim', 2, 30)]);
  assert.deepEqual(new Set([...first, ...independent.flatMap(result => result.rows)].map(row => row.id)), ids);
  assert.equal(await value(b, "SELECT status FROM workspace_event_outbox WHERE id = $1", [first[0].id]), 'pending');
  await a.query('COMMIT');
  assert.equal(await value(b, "SELECT status FROM workspace_event_outbox WHERE id = $1", [first[0].id]), 'processing');
  assert.equal(await settle(b, sibling, first[0], true), null);
  console.log('PASS: three distinct TCP backends, concurrent disjoint claims, uncommitted isolation, sibling fencing.');

  await a.query('BEGIN');
  const rolledBack = await enqueue(a, org, 'fixture.rollback', 'rolled-back');
  assert.equal((await claim(b, org, 'fixture.rollback')).rows.length, 0);
  await a.query('ROLLBACK');
  assert.equal(await value(c, 'SELECT count(*) FROM workspace_event_outbox WHERE id = $1', [rolledBack]), '0');

  const crashId = await enqueue(b, org, 'fixture.crash', 'os-crash');
  const workerSource = [
    'const { Client } = require(process.env.SXIE_LOCAL_PG_MODULE);',
    '(async () => { const client = new Client(JSON.parse(process.env.SXIE_LOCAL_PG_OPTIONS));',
    "await client.connect(); await client.query('SET ROLE service_role');",
    "const result = await client.query(\"SELECT id,lease_token FROM sxie_claim_events($1, ARRAY['fixture.crash'], 1, 5)\", [process.env.SXIE_LOCAL_ORG]);",
    'process.stdout.write(JSON.stringify(result.rows[0]) + "\\n", () => process.exit(42)); })().catch(() => process.exit(1));',
  ].join('\n');
  const crashed = spawn(process.execPath, ['--input-type=commonjs', '-e', workerSource], {
    windowsHide: true, env: { ...process.env,
      SXIE_LOCAL_PG_MODULE: process.env.LOCALAPPDATA + '/StarX-SXIE-v3/pg-client/node_modules/pg',
      SXIE_LOCAL_PG_OPTIONS: JSON.stringify(db.options), SXIE_LOCAL_ORG: org,
    },
  });
  let stdout = '';
  crashed.stdout.on('data', chunk => { stdout += chunk; });
  const [exit] = await once(crashed, 'close');
  assert.equal(exit, 42);
  const abandoned = JSON.parse(stdout);
  assert.equal(abandoned.id, crashId);
  assert.equal((await claim(b, org, 'fixture.crash')).rows.length, 0);
  await b.query('SELECT pg_sleep(5.1)');
  const [recovered] = (await claim(c, org, 'fixture.crash', 1, 30)).rows;
  assert.equal(recovered.id, crashId);
  assert.equal(recovered.attempts, 2);
  assert.notEqual(recovered.lease_token, abandoned.lease_token);
  assert.equal(await settle(b, org, abandoned, true), null);
  assert.equal(await settle(c, org, recovered, true), 'completed');
  console.log('PASS: child worker exits with open connection after claiming; real lease timeout, recovery and stale token rejection.');

  const docIds = ['dddd0000-0000-4000-8000-000000000001', 'dddd0000-0000-4000-8000-000000000002', 'dddd0000-0000-4000-8000-000000000003'];
  const store = (client, id, publish) => value(client,
    "SELECT sxie_store_workspace_knowledge($1,$2,$3,'Fixture policy','faq',NULL,'Unique policy content','{}','[{\"chunk_content\":\"Unique policy content\",\"token_count\":5}]',$4,'fixture-tcp')",
    [org, actor, id, publish]);
  const publish = (client, id) => value(client,
    "SELECT sxie_publish_workspace_knowledge($1,$2,$3,$4,'fixture-tcp')", [org, actor, id, docIds[0]]);
  await store(a, docIds[0], true);
  await store(a, docIds[1], false);
  await store(a, docIds[2], false);
  const publications = await Promise.allSettled([publish(a, docIds[1]), publish(b, docIds[2])]);
  const winners = publications.filter(outcome => outcome.status === 'fulfilled');
  assert.equal(winners.length, 1);
  assert.equal(winners[0].value.version, 2);
  assert.equal(publications.find(outcome => outcome.status === 'rejected').reason.code, '55000');
  assert.equal(await value(c, "SELECT count(*) FROM knowledge_documents WHERE organization_id = $1 AND source_status = 'active' AND version = 2", [org]), '1');
  await assert.rejects(value(c, "SELECT sxie_publish_workspace_knowledge($1,$2,$3,NULL,'fixture-tcp')", [org, peer, docIds[2]]), { code: '42501' });
  const eventId = winners[0].value.eventId;
  await c.query("UPDATE workspace_event_outbox SET status='dead_letter', attempts=max_attempts, dead_letter_reason='retry_exhausted' WHERE id=$1", [eventId]);
  const requestId = 'aaaa0000-0000-4000-8000-000000000003';
  const replay = (client) => value(client, "SELECT sxie_replay_knowledge_publication($1,$2,$3,$4,'fixture-replay')",
    [org, actor, eventId, requestId]);
  assert.deepEqual((await Promise.all([replay(a), replay(b)])).map(x => x.status), ['pending', 'pending']);
  assert.equal(await value(c, "SELECT count(*) FROM sxie_action_executions WHERE organization_id=$1 AND action_name='knowledge.publication_replay'", [org]), '1');
  await value(c, 'SELECT sxie_drain_knowledge_publications(10)');
  assert.equal(await value(c, 'SELECT status FROM workspace_event_outbox WHERE id=$1', [eventId]), 'completed');
  console.log('PASS: racing publications yield one successor; cross-workspace denial, transaction rollback, audited dead-letter replay and recovery.');

  const reserve = (client) => client.query([
    'INSERT INTO sxie_action_executions (organization_id,correlation_id,action_name,risk_tier,idempotency_key,input_digest)',
    "VALUES ($1,'fixture','bookAppointment','booking_mutation','duplicate-fixture','same-intent')",
    'ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING id',
  ].join(' '), [org]);
  const reservations = await Promise.all([reserve(a), reserve(b), reserve(c)]);
  assert.equal(reservations.reduce((n, r) => n + r.rows.length, 0), 1);
  console.log('PASS: native action ledger admits one reservation across three concurrent sessions.');

  const addApproval = (key, expires) => value(a, `
    INSERT INTO sxie_action_executions
      (organization_id, correlation_id, action_name, risk_tier, idempotency_key, input_digest,
       status, approval_status, requested_by, approval_payload, approval_expires_at)
    VALUES ($1, 'fixture', 'cancelAppointment', 'booking_mutation', $2, 'fixture-digest',
       'awaiting_approval', 'pending', $3, 'enc:v1:fixture', $4)
    RETURNING id
  `, [org, key, actor, expires]);
  const approval = await addApproval('durable-direct-approval', new Date(Date.now() + 60_000));
  const expired = await addApproval('expired-approval', new Date(Date.now() - 2000));
  const review = (client, action, reviewer, payload = 'enc:v1:fixture') => value(client,
    "SELECT sxie_claim_action_approval($1,$2,NULL,$3,'approved',$4)", [org, action, reviewer, payload]);
  assert.equal(await review(b, approval, peer), false);
  assert.equal(await review(b, approval, actor, 'enc:v1:altered'), false);
  assert.equal(await review(b, expired, actor), false);
  assert.deepEqual((await Promise.all([review(b, approval, actor), review(c, approval, actor)])).sort(), [false, true]);
  assert.equal(await value(c, 'SELECT approval_payload FROM sxie_action_executions WHERE id=$1', [approval]), null);
  await c.query("UPDATE sxie_action_executions SET reconciliation_due_at=now()-interval '1 sec' WHERE id=$1", [approval]);
  assert.equal(await value(c, 'SELECT sxie_sweep_action_receipts($1)', [org]), 2);
  assert.equal(await value(c, 'SELECT status FROM sxie_action_executions WHERE id=$1', [expired]), 'rejected');
  assert.equal(await value(c, 'SELECT status FROM sxie_action_executions WHERE id=$1', [approval]), 'uncertain');
  const reconcile = (client, reviewer) => value(client,
    "SELECT sxie_reconcile_action_receipt($1,$2,$3,'succeeded','fixture-receipt')", [org, approval, reviewer]);
  assert.equal(await reconcile(c, peer), false);
  assert.deepEqual((await Promise.all([reconcile(b, actor), reconcile(c, actor)])).sort(), [false, true]);
  assert.equal(await value(c, 'SELECT reconciliation_reference FROM sxie_action_executions WHERE id=$1', [approval]), 'fixture-receipt');
  assert.equal(await value(c,
    "SELECT has_function_privilege('authenticated','public.sxie_claim_action_approval(uuid,uuid,uuid,uuid,text,text)','EXECUTE')"), false);
  console.log('PASS: durable approval fencing, expiry, uncertain receipt reconciliation and duplicate receipt prevention.');

  const conversation = await value(a, `
    INSERT INTO conversations (user_id, organization_id, channel, customer_name)
    VALUES ($1, $2, 'Web', 'Synthetic person') RETURNING id
  `, [actor, org]);
  const linked = await value(a, `
    INSERT INTO sxie_action_executions (organization_id, correlation_id, action_name, risk_tier,
      idempotency_key, input_digest, status, approval_status)
    VALUES ($1, 'fixture', 'sendReply', 'external_comm', 'linked-receipt', 'fixture-digest', 'uncertain', 'approved')
    RETURNING id
  `, [org]);
  await a.query(`INSERT INTO messages (id, conversation_id, direction, role, content, status, is_internal)
    VALUES ($1,$2,'outbound','human','Synthetic approved test','sending',false)`, [linked, conversation]);
  assert.equal(await value(b, 'SELECT sxie_reconcile_governed_message_receipts($1)', [org]), 0);
  await c.query("UPDATE messages SET external_message_id='fixture-provider-event',status='delivered' WHERE id=$1", [linked]);
  assert.equal(await value(b, 'SELECT sxie_reconcile_governed_message_receipts($1)', [org]), 0);
  await a.query("UPDATE sxie_action_executions SET provider_reference_id='fixture-provider-event', provider_received_at=now() WHERE id=$1", [linked]);
  assert.equal(await value(b, 'SELECT sxie_reconcile_governed_message_receipts($1)', [sibling]), 0);
  const confirmed = await Promise.all([b, c].map(client =>
    value(client, 'SELECT sxie_reconcile_governed_message_receipts($1)', [org])));
  assert.deepEqual(confirmed.sort(), [0, 1]);
  assert.equal(await value(a, 'SELECT status FROM sxie_action_executions WHERE id=$1', [linked]), 'succeeded');
  console.log('PASS: linked message receipt resolves only the authorized operation once across independent workers.');

  await a.query(`
    INSERT INTO appointments (organization_id,user_id,customer_name, service_name,start_time,end_time,status)
    VALUES ($1,$2,'Synthetic person','Fixture booking',now()-interval '2 days',now()-interval '2 days'+interval '30 minutes','confirmed')
  `, [org, actor]);
  assert.equal(await value(a, 'SELECT sum(bookings) FROM sxie_booking_demand_series($1,$2)', [org, actor]), '1');
  assert.equal(await value(a, 'SELECT count(*) FROM sxie_booking_demand_series($1,$2)', [org, peer]), '0');
  console.log('PASS: booking demand source uses persisted appointments and denies foreign workspace members.');
  const bookingAction = await value(a, `
    INSERT INTO sxie_action_executions (organization_id,correlation_id,action_name,risk_tier,idempotency_key,input_digest,status,approval_status)
    VALUES ($1,'fixture','bookAppointment','booking_mutation','lost-booking-receipt','fixture-digest','uncertain','approved') RETURNING id
  `, [org]);
  assert.equal(await value(b, 'SELECT sxie_reconcile_governed_booking_receipts($1)', [org]), 0);
  await a.query(`
    UPDATE appointments SET booking_request_key=encode(sha256(convert_to('approval:' || $2::uuid::text,'UTF8')),'hex')
    WHERE organization_id=$1
  `, [org, bookingAction]);
  assert.equal(await value(b, 'SELECT sxie_reconcile_governed_booking_receipts($1)', [sibling]), 0);
  assert.deepEqual((await Promise.all([b, c].map(client =>
    value(client, 'SELECT sxie_reconcile_governed_booking_receipts($1)', [org])))).sort(), [0, 1]);
  console.log('PASS: booking operation receipt reconciles the persisted local appointment once and does not call the calendar provider.');
  const followupId = await value(a, `
    INSERT INTO sxie_action_executions (organization_id,correlation_id,action_name,risk_tier,idempotency_key,input_digest,requested_by)
    VALUES ($1,'fixture','createTask','internal_write','outbox:fixture-task','fixture-digest',$2) RETURNING id
  `, [org, actor]);
  const followup = (client, workspace, requester) => value(client, 'SELECT sxie_complete_workflow_followup($1,$2,$3,$4)',
    [workspace, followupId, requester, 'Synthetic follow-up']);
  assert.equal(await followup(a, org, peer), false);
  assert.equal(await followup(a, sibling, peer), false);
  assert.deepEqual((await Promise.all([followup(b, org, actor), followup(c, org, actor)])).sort(), [false, true]);
  assert.equal(await value(a, 'SELECT count(*) FROM tasks WHERE id=$1 AND organization_id=$2', [followupId, org]), '1');
  assert.equal(await value(a, 'SELECT status FROM sxie_action_executions WHERE id=$1', [followupId]), 'succeeded');
  console.log('PASS: outbox follow-up transaction creates one scoped task and commits the receipt together.');

  let effects = 0;
  let enqueueMode = 'healthy';
  const workflowSettlements = [];
  let lostWorkflowSettlement = false;
  const workflow = '88888888-8888-4888-8888-888888888888';
  const conversationKey = '99999999-9999-4999-8999-999999999999';
  const workflowStatuses = [];
  const api = createServer(async (req, response) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const reply = (body, status = 200) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    try {
      if (url.pathname === '/fixture-effect') {
        effects += 1;
        await new Promise(resolve => setTimeout(resolve, 170));
        reply({ synthetic: true });
        return;
      }
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const item = JSON.parse(Buffer.concat(chunks).toString());
        if (url.pathname.endsWith('/sxie_enqueue_event')) {
          assert.equal(item.p_organization_id, org);
          const args = [item.p_organization_id, item.p_event_type, item.p_key,
            item.p_correlation_id, JSON.stringify(item.p_payload), item.p_payload_version];
          const sql = 'SELECT sxie_enqueue_event($1,$2,$3,$4,$5,$6)';
          if (enqueueMode === 'outage') {
            reply({ code: '57P01', message: 'Synthetic storage unavailable' }, 503);
          } else if (enqueueMode === 'rollback' || enqueueMode === 'backend-loss') {
            const client = await db.connect();
            try {
              await client.query('BEGIN');
              await value(client, sql, args);
              if (enqueueMode === 'backend-loss') {
                const lost = once(client, 'error');
                const pid = await value(client, 'SELECT pg_backend_pid()');
                assert.equal(await value(c, 'SELECT pg_terminate_backend($1)', [pid]), true);
                const [error] = await lost;
                assert.equal(error.code, '57P01');
              } else {
                await client.query('ROLLBACK');
              }
            } finally {
              client.release(true);
            }
            reply({ code: '40001', message: 'Synthetic write rolled back' }, 503);
          } else {
            const id = await value(db, sql, args);
            if (enqueueMode === 'lost-receipt') req.socket.destroy();
            else reply(id);
          }
          return;
        }
        const rpc = url.pathname.split('/').at(-1);
        if (rpc === 'get_organization_entitlements_snapshot') {
          assert.equal(item.p_organization_id, org);
          reply(await value(db, 'SELECT public.get_organization_entitlements_snapshot($1)', [org]));
          return;
        }
        if (rpc === 'sxie_claim_events') {
          assert.equal(item.p_organization_id, org);
          const { rows } = await db.query('SELECT * FROM sxie_claim_events($1,$2,$3,$4)',
            [item.p_organization_id, item.p_event_types, item.p_limit, item.p_lease_seconds]);
          reply(rows);
          return;
        }
        if (rpc === 'sxie_complete_workflow_followup') {
          assert.equal(item.p_org, org);
          assert.equal(item.p_actor, actor);
          reply(await value(db, 'SELECT sxie_complete_workflow_followup($1,$2,$3,$4)',
            [item.p_org, item.p_action, item.p_actor, item.p_title]));
          return;
        }
        if (rpc === 'sxie_settle_event') {
          assert.equal(item.p_organization_id, org);
          workflowSettlements.push(item.p_succeeded);
          const status = await value(db, 'SELECT sxie_settle_event($1,$2,$3,$4)',
            [item.p_organization_id, item.p_event_id, item.p_lease_token, item.p_succeeded]);
          if (lostWorkflowSettlement) req.socket.destroy();
          else reply(status);
          return;
        }
        if (['sxie_sweep_action_receipts', 'sxie_reconcile_governed_message_receipts',
          'sxie_reconcile_governed_booking_receipts'].includes(rpc)) {
          assert.equal(item.p_org, org);
          reply(0);
          return;
        }
        if (url.pathname.endsWith('/increment_workflow_stats')) {
          assert.equal(item.wf_id, workflow);
          reply(null);
          return;
        }
        assert.equal(url.pathname, '/rest/v1/rpc/sxie_claim_action_approval');
        assert.equal(item.p_org, org);
        reply(await value(db, 'SELECT sxie_claim_action_approval($1,$2,$3,$4,$5,$6)',
          [item.p_org, item.p_action, item.p_plan, item.p_reviewer, item.p_decision, item.p_expected_payload]));
        return;
      }
      if (url.pathname === '/rest/v1/organizations') {
        if (url.searchParams.has('id')) assert.equal(url.searchParams.get('id'), 'eq.' + org);
        reply([{ id: org, name: 'Synthetic Studio' }]);
        return;
      }
      if (url.pathname === '/rest/v1/organization_members') {
        assert.equal(url.searchParams.get('organization_id'), 'eq.' + org);
        if (url.searchParams.has('user_id')) {
          assert.equal(url.searchParams.get('user_id'), 'eq.' + actor);
        }
        reply([{ user_id: actor, organization_id: org }]);
        return;
      }
      if (url.pathname === '/rest/v1/workflows') {
        assert.match(url.searchParams.get('or'), new RegExp(org));
        reply([{ id: workflow, name: 'Synthetic follow-up', channel: 'web',
          config: { steps: [{ id: 'task', type: 'action', nodeType: 'schedule_followup', properties: { title: 'Fixture follow-up' } }] } }]);
        return;
      }
      if (url.pathname === '/rest/v1/business_receptionist_profiles' || url.pathname === '/rest/v1/profiles') {
        reply([]);
        return;
      }
      if (url.pathname === '/rest/v1/workflow_executions') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const item = JSON.parse(Buffer.concat(chunks).toString());
        assert.equal(item.organization_id, org);
        workflowStatuses.push(item.status);
        reply(null, 201);
        return;
      }
      if (['subscriptions', 'subscription_addons', 'entitlement_overrides'].some(table => url.pathname === '/rest/v1/' + table)) {
        assert.equal(url.searchParams.get('organization_id'), 'eq.' + org);
        reply([]);
        return;
      }
      assert.equal(url.pathname, '/rest/v1/sxie_action_executions');
      if (req.method === 'POST') {
        assert.match(req.headers.prefer ?? '', /resolution=ignore-duplicates/);
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const item = JSON.parse(Buffer.concat(chunks).toString());
        assert.equal(item.organization_id, org);
        const { rows } = await db.query([
          'INSERT INTO sxie_action_executions (id,organization_id,correlation_id,action_name,risk_tier,idempotency_key,input_digest,status,approval_status,approval_payload,requested_by,approval_expires_at)',
          'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING id',
        ].join(' '), [item.id, item.organization_id, item.correlation_id, item.action_name, item.risk_tier,
          item.idempotency_key, item.input_digest, item.status, item.approval_status,
          item.approval_payload ?? null, item.requested_by ?? null, item.approval_expires_at ?? null]);
        reply(rows, 201);
        return;
      }
      assert.equal(url.searchParams.get('organization_id'), 'eq.' + org);
      if (req.method === 'PATCH') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const item = JSON.parse(Buffer.concat(chunks).toString());
        const id = url.searchParams.get('id').slice(3);
        const { rows } = await db.query([
          'UPDATE sxie_action_executions SET status=$1,result_summary=$2,executed_at=$3',
          "WHERE organization_id=$4 AND id=$5 AND status IN ('pending','approved') RETURNING id",
        ].join(' '), [item.status, item.result_summary, item.executed_at, org, id]);
        reply(rows);
        return;
      }
      if (url.searchParams.has('id')) {
        const id = url.searchParams.get('id').slice(3);
        const { rows } = await db.query("SELECT * FROM sxie_action_executions WHERE organization_id=$1 AND id=$2 AND status='awaiting_approval'", [org, id]);
        reply(rows);
        return;
      }
      const key = url.searchParams.get('idempotency_key').slice(3);
      const { rows } = await db.query('SELECT * FROM sxie_action_executions WHERE organization_id=$1 AND idempotency_key=$2', [org, key]);
      reply(rows[0]);
    } catch (error) {
      reply({ message: 'Synthetic transport failure', code: error.code ?? 'FIXTURE_FAILURE' }, 503);
    }
  });
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const endpoint = 'http://127.0.0.1:' + api.address().port;
  const invokeSource = [
    "import { ActionRegistry } from './src/lib/sxie/runtime/actionRegistry.ts';",
    "const effect = async () => { const response = await fetch(process.env.SUPABASE_URL + '/fixture-effect'); return { success: response.ok, uncertain: process.env.SXIE_RECEIPT_UNCERTAIN === '1' }; };",
    "const approve = process.env.SXIE_APPROVAL_ID;",
    "const pending = process.env.SXIE_CREATE_APPROVAL === '1';",
    "const result = approve ? { record: await ActionRegistry.reviewPendingAction({ organizationId: process.env.SXIE_LOCAL_ORG, actionId: approve, reviewerUserId: process.env.SXIE_LOCAL_ACTOR, decision: 'approved', customExecutor: effect }) } : await ActionRegistry.execute({",
    'organizationId: process.env.SXIE_LOCAL_ORG, actorUserId: process.env.SXIE_LOCAL_ACTOR,',
    "sessionType: 'staff', correlationId: 'independent-process-fixture', idempotencyKey: pending ? 'registry-approval' : 'registry-dispatch',",
    "actionName: pending ? 'cancelAppointment' : 'createTask', params: pending ? { appointmentId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' } : { title: process.env.SXIE_TASK_TITLE },",
    "requireHumanApproval: pending, customExecutor: effect,",
    '}); console.log(JSON.stringify({ allowed:result.allowed, duplicate:result.deduplicated, code:result.code, id:result.record?.id, status:result.record?.status }));',
  ].join('\n');
  const runChild = async (source, env) => {
    const processFixture = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', source], {
      windowsHide: true,
      env: { ...process.env, SUPABASE_URL: endpoint, NEXT_PUBLIC_SUPABASE_URL: endpoint,
        SUPABASE_SERVICE_ROLE_KEY: 'synthetic-tcp-fixture-service',
        SXIE_LOCAL_ORG: org, SXIE_LOCAL_ACTOR: actor, ...env },
    });
    let output = '';
    let errors = '';
    processFixture.stdout.on('data', chunk => { output += chunk; });
    processFixture.stderr.on('data', chunk => { errors += chunk; });
    const [status] = await once(processFixture, 'close');
    assert.equal(status, 0, errors);
    return JSON.parse(output);
  };
  const invoke = (title, options = {}) => runChild(invokeSource, { SXIE_TASK_TITLE: title, ...options });
  const outboxSource = [
    "import { EventOutboxService } from './src/lib/sxie/events/eventOutbox.ts';",
    'const organizationId = process.env.SXIE_LOCAL_ORG;',
    'const idempotencyKey = process.env.SXIE_OUTBOX_KEY;',
    'try {',
    "  const event = await EventOutboxService.enqueue({ organizationId, idempotencyKey, eventType: 'fixture.outage', correlationId: 'fixture-outage', payload: { title: process.env.SXIE_OUTBOX_TITLE } });",
    '  console.log(JSON.stringify({ eventId: event.eventId, memoryRows: EventOutboxService.listMemoryEvents(organizationId).length }));',
    '} catch (error) {',
    '  console.log(JSON.stringify({ error: error.name, message: error.message, memoryRows: EventOutboxService.listMemoryEvents(organizationId).length }));',
    '}',
  ].join('\n');
  const enqueueChild = (key, title = 'Fixture') => runChild(outboxSource, { SXIE_OUTBOX_KEY: key, SXIE_OUTBOX_TITLE: title });
  const rowCount = key => value(db, 'SELECT count(*) FROM workspace_event_outbox WHERE organization_id=$1 AND idempotency_key=$2', [org, key]);
  const workflowSource = [
    "import { WorkflowExecutionEngine } from './src/lib/workflows/workflowExecutionEngine.ts';",
    "const result = await WorkflowExecutionEngine.evaluateInbound({ userId: process.env.SXIE_LOCAL_ACTOR, organizationId: process.env.SXIE_LOCAL_ORG, channel: 'Web', messageText: 'Synthetic message', conversationId: process.env.SXIE_CONVERSATION });",
    'console.log(JSON.stringify({ executed: result.executedActions.length, failed: result.failedActions?.length ?? 0 }));',
  ].join('\n');
  try {
    for (const mode of ['outage', 'rollback', 'backend-loss']) {
      enqueueMode = mode;
      assert.deepEqual(await enqueueChild(mode), {
        error: 'OutboxStorageError', message: 'Durable outbox storage could not confirm the operation.', memoryRows: 0,
      });
      assert.equal(await rowCount(mode), '0');
    }
    enqueueMode = 'outage';
    assert.deepEqual(await runChild(workflowSource, { SXIE_CONVERSATION: conversationKey }), { executed: 0, failed: 1 });
    assert.deepEqual(workflowStatuses, ['failed']);
    assert.equal(await rowCount(`wf:${workflow}:step:task:${conversationKey}`), '0');

    enqueueMode = 'lost-receipt';
    const lost = await enqueueChild('ambiguous-commit');
    assert.equal(lost.error, 'OutboxStorageError');
    assert.equal(lost.memoryRows, 0);
    assert.equal(await rowCount('ambiguous-commit'), '1');
    enqueueMode = 'healthy';
    const retries = await Promise.all([enqueueChild('ambiguous-commit'), enqueueChild('ambiguous-commit')]);
    assert.ok(retries[0].eventId);
    assert.equal(retries[0].eventId, retries[1].eventId);
    assert.equal(await rowCount('ambiguous-commit'), '1');
    assert.match((await enqueueChild('ambiguous-commit', 'Changed payload')).message, /different content/);
    const claimedAfterRestart = await Promise.all([claim(b, org, 'fixture.outage'), claim(c, org, 'fixture.outage')]);
    const durableClaims = claimedAfterRestart.flatMap(recovery => recovery.rows);
    assert.equal(durableClaims.length, 1);
    assert.equal(durableClaims[0].id, retries[0].eventId);
    assert.equal(await settle(b, org, durableClaims[0], true), 'completed');
    assert.equal((await claim(c, org, 'fixture.outage')).rows.length, 0);
    assert.deepEqual(await runChild(workflowSource, { SXIE_CONVERSATION: conversationKey }), { executed: 1, failed: 0 });
    assert.deepEqual(workflowStatuses, ['failed', 'completed']);
    assert.equal(await rowCount(`wf:${workflow}:step:task:${conversationKey}`), '1');
    console.log('PASS: configured outage and rollback fail closed, fresh producers recover the same committed ID, one worker claims, and workflow audit reflects failure and recovery.');

    const outboxKey = ['wf', workflow, 'step', 'task', conversationKey].join(':');
    const workflowEvent = await value(db,
      'SELECT id FROM workspace_event_outbox WHERE organization_id=$1 AND idempotency_key=$2', [org, outboxKey]);
    const firstDueTime = await value(db, 'SELECT next_attempt_at FROM workspace_event_outbox WHERE id=$1', [workflowEvent]);
    assert.equal(await value(db,
      "SELECT next_attempt_at > now() + interval '59 minutes' FROM workspace_event_outbox WHERE id=$1",
      [workflowEvent]), true, 'A 60-minute workflow event must remain pending before its scheduled time.');
    assert.equal((await claim(c, org, 'workflow.step')).rowCount, 0);
    assert.deepEqual(await runChild(workflowSource, { SXIE_CONVERSATION: conversationKey }), { executed: 1, failed: 0 });
    assert.equal(await rowCount(outboxKey), '1');
    assert.equal(await value(db, 'SELECT next_attempt_at FROM workspace_event_outbox WHERE id=$1', [workflowEvent]),
      firstDueTime, 'An idempotent retry must preserve the first scheduled time.');
    await db.query("UPDATE workspace_event_outbox SET next_attempt_at=now() WHERE id=$1", [workflowEvent]);
    console.log('PASS: a real scheduled workflow remains unclaimable before its due time and a duplicate enqueue does not move the schedule.');
    const foreignEvent = await enqueue(c, sibling, 'workflow.step', 'separate-workspace-step');
    const scheduledWorkerSource = [
      "import { drainSxieBackgroundWork } from './src/lib/sxie/events/sxieWorker.ts';",
      'try {',
      '  console.log(JSON.stringify(await drainSxieBackgroundWork(5, process.env.SXIE_LOCAL_ORG)));',
      '} catch (error) { console.log(JSON.stringify({ error: error.name })); }',
    ].join('\n');
    lostWorkflowSettlement = true;
    assert.deepEqual(await runChild(scheduledWorkerSource, {}), { error: 'OutboxStorageError' });
    assert.deepEqual(workflowSettlements, [true], 'An unknown settlement must not trigger a second negative acknowledgement.');
    assert.equal(await value(db, 'SELECT status FROM workspace_event_outbox WHERE id=$1', [workflowEvent]), 'completed');
    const actionId = await value(db,
      "SELECT id FROM sxie_action_executions WHERE organization_id=$1 AND idempotency_key=$2 AND status='succeeded'",
      [org, 'outbox:' + workflowEvent]);
    assert.ok(actionId);
    assert.equal(await value(db, 'SELECT count(*) FROM tasks WHERE id=$1 AND organization_id=$2', [actionId, org]), '1');
    lostWorkflowSettlement = false;
    const recoveredWorker = await runChild(scheduledWorkerSource, {});
    assert.equal(recoveredWorker.organizationsScanned, 1);
    assert.equal(recoveredWorker.eventsClaimed, 0);
    assert.deepEqual(workflowSettlements, [true]);
    assert.equal(await value(db, 'SELECT attempts FROM workspace_event_outbox WHERE id=$1', [foreignEvent]), 0);
    console.log('PASS: the scoped workflow worker committed one task and settlement, surfaced a lost acknowledgement, and restarted without redispatching or claiming a sibling event.');

    const results = await Promise.all([invoke('Synthetic request'), invoke('Synthetic request')]);
    assert.equal(results.filter(result => result.duplicate === false && result.allowed).length, 1);
    assert.equal(results.filter(result => result.duplicate === true).length, 1);
    assert.equal((await invoke('Different synthetic request')).code, 'IDEMPOTENCY_MISMATCH');
    assert.equal(effects, 1);
    const pending = await invoke('Approval after cold process', { SXIE_CREATE_APPROVAL: '1' });
    assert.equal(pending.status, 'awaiting_approval', JSON.stringify(pending));
    const directPayload = await value(db, 'SELECT approval_payload FROM sxie_action_executions WHERE id=$1', [pending.id]);
    assert.match(directPayload, /^enc:v1:/);
    assert.equal(directPayload.includes('appointmentId'), false);
    const options = { SXIE_APPROVAL_ID: pending.id, SXIE_RECEIPT_UNCERTAIN: '1' };
    const reviews = await Promise.all([invoke('Cold reviewer 1', options), invoke('Cold reviewer 2', options)]);
    assert.equal(reviews.filter(result => result.status === 'uncertain').length, 1, JSON.stringify(reviews));
    assert.equal(effects, 2);
    assert.equal((await invoke('Repeated review', options)).status, undefined);
    assert.equal(effects, 2);
    assert.equal(await value(db, 'SELECT approval_payload FROM sxie_action_executions WHERE id=$1', [pending.id]), null);
  } finally {
    await new Promise(resolve => api.close(resolve));
  }
  const fleetOrg = 'd1d1d1d1-d1d1-41d1-81d1-d1d1d1d1d1d1';
  const fleetOwner = 'e1e1e1e1-e1e1-41e1-81e1-e1e1e1e1e1e1';
  const fleetAgent = 'f1f1f1f1-f1f1-41f1-81f1-f1f1f1f1f1f1';
  await db.query('INSERT INTO auth.users(id) VALUES ($1)', [fleetOwner]);
  await db.query("INSERT INTO organizations(id,name,slug,plan) VALUES ($1,'Synthetic Fleet TCP','fleet-tcp-fixture','starter')", [fleetOrg]);
  await db.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES ($1,$2,'owner')", [fleetOrg, fleetOwner]);
  await db.query("INSERT INTO agents(id,organization_id,user_id,name,role,permissions) VALUES ($1,$2,$3,'Fixture','Receptionist',ARRAY[]::text[])", [fleetAgent, fleetOrg, fleetOwner]);
  // Standalone PostgreSQL has no pg_net or Vault extensions. Substitute a
  // local SQL transport queue; the deployed trigger and receipt functions run
  // unchanged, with separate backend connections and no network side effects.
  await db.exec(`create table vault.decrypted_secrets(name text,decrypted_secret text,created_at timestamptz default now());
    insert into vault.decrypted_secrets(name,decrypted_secret) values('starx_cron_url','http://127.0.0.1:9'),('starx_cron_secret','synthetic-only');
    create table net.fixture_requests(id bigint generated always as identity,body jsonb,timeout_milliseconds integer);
    grant select on net.fixture_requests to service_role;
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language sql as $$
      insert into net.fixture_requests(body,timeout_milliseconds) values(body,timeout_milliseconds) returning id $$;`);
  const transportId = await value(a,'select public.invoke_starx_receptionist_worker()');
  const dispatchId = await value(a,'select id from public.scheduler_dispatch_receipts where pg_net_request_id=$1',[transportId]);
  assert.equal(await value(b,"select body->>'dispatchId' from net.fixture_requests where id=$1",[transportId]),dispatchId);
  const invocationA = randomUUID(), invocationB = randomUUID();
  const accepted = await Promise.all([value(a,"select accept_scheduler_dispatch($1,$2,'supabase-pg-cron')",[dispatchId,invocationA]),value(b,"select accept_scheduler_dispatch($1,$2,'supabase-pg-cron')",[dispatchId,invocationB])]);
  assert.equal(accepted.filter(Boolean).length,1);
  const acceptedInvocation = accepted[0] ? invocationA : invocationB;
  const rejectedInvocation = accepted[0] ? invocationB : invocationA;
  assert.equal(await value(b,"select complete_scheduler_dispatch($1,$2,true,'fixture',1,0)",[dispatchId,rejectedInvocation]),false);
  assert.equal(await value(a,"select complete_scheduler_dispatch($1,$2,true,'fixture',1,0)",[dispatchId,acceptedInvocation]),true);
  assert.equal(await value(c,'select outcome from scheduler_dispatch_receipts where id=$1',[dispatchId]),'completed');
  assert.equal(await value(c,"select has_function_privilege('authenticated','public.accept_scheduler_dispatch(uuid,uuid,text)','EXECUTE')"),false);
  console.log('PASS: scheduler trigger correlation, independent dispatch acceptance, fenced completion, and server-only privileges (local pg_net transport fixture).');
  const fleetEnqueued = await value(c, "SELECT public.enqueue_fleet_execution($1,$2,$3,'Synthetic task',now()-interval '1 second','tcp-approval-key','starter',100)", [fleetOrg, fleetAgent, fleetOwner]);
  assert.equal(fleetEnqueued.code, 'queued');
  const fleetClaims = await Promise.all([
    a.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-fleet-a', fleetOrg]),
    b.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-fleet-b', fleetOrg]),
  ]);
  assert.equal(fleetClaims[0].rows.length + fleetClaims[1].rows.length, 1);
  const fleetWorker = fleetClaims[0].rows.length ? 'tcp-fleet-a' : 'tcp-fleet-b';
  assert.equal(await value(c, "SELECT public.fleet_begin_execution($1,$2,'starter',100,100)", [fleetEnqueued.id, fleetWorker]), 'allowed');
  assert.equal(await value(c, "SELECT public.settle_fleet_execution($1,$2,'awaiting_approval',NULL,$3::jsonb)", [fleetEnqueued.id, fleetWorker, JSON.stringify({ provider: 'nvidia' })]), 'waiting_for_approval');
  assert.equal(await value(c, 'select r.execution_outcome from ai_credit_reservations r join receptionist_jobs j on j.fleet_ai_operation_id=r.id where j.id=$1', [fleetEnqueued.id]), 'awaiting_approval');
  const pendingClaims = await Promise.all([
    a.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-review-a', fleetOrg]),
    b.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-review-b', fleetOrg]),
  ]);
  assert.equal(pendingClaims[0].rows.length + pendingClaims[1].rows.length, 0, 'pending approval must not be reclaimed');
  assert.equal(await value(c, "SELECT public.control_fleet_execution($1,$2,'approve',NULL,$3)", [fleetOrg, fleetOwner, fleetEnqueued.id]), 'ok');
  assert.equal(await value(c, 'SELECT status FROM public.receptionist_jobs WHERE id=$1', [fleetEnqueued.id]), 'completed');
  for (const key of ['tcp-quota-key-a', 'tcp-quota-key-b']) {
    const queued = await value(c, "SELECT public.enqueue_fleet_execution($1,$2,$3,'Synthetic quota task',now()-interval '1 second',$4,'starter',100)", [fleetOrg, fleetAgent, fleetOwner, key]);
    assert.equal(queued.code, 'queued');
  }
  const quotaClaims = await Promise.all([
    a.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-quota-a', fleetOrg]),
    b.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-quota-b', fleetOrg]),
  ]);
  assert.equal(quotaClaims[0].rows.length, 1);
  assert.equal(quotaClaims[1].rows.length, 1);
  const admissions = await Promise.all([
    value(a, "SELECT public.fleet_begin_execution($1,$2,'starter',2,2)", [quotaClaims[0].rows[0].id, 'tcp-quota-a']),
    value(b, "SELECT public.fleet_begin_execution($1,$2,'starter',2,2)", [quotaClaims[1].rows[0].id, 'tcp-quota-b']),
  ]);
  assert.deepEqual(admissions.sort(), ['allowed', 'limit_reached'], 'concurrent Fleet turns must not exceed quota');
  const startedFleetJob = await value(c, "SELECT id FROM public.receptionist_jobs WHERE organization_id=$1 AND fleet_attempt_started_at IS NOT NULL", [fleetOrg]);
  assert.ok(startedFleetJob);
  await c.query("UPDATE public.receptionist_jobs SET claim_expires_at=clock_timestamp()-interval '1 second' WHERE id=$1", [startedFleetJob]);
  const recoveryClaims = await Promise.all([
    a.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-crash-a', fleetOrg]),
    b.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['tcp-crash-b', fleetOrg]),
  ]);
  assert.ok(recoveryClaims.every(result => !result.rows.some(row => row.id === startedFleetJob)));
  assert.equal(await value(c, 'SELECT fleet_outcome FROM public.receptionist_jobs WHERE id=$1', [startedFleetJob]), 'uncertain');
  assert.equal(await value(c, 'SELECT jsonb_array_length(fleet_attempt_history) FROM public.receptionist_jobs WHERE id=$1', [startedFleetJob]), 1);
  const crashFleetJob = await value(c, "SELECT public.enqueue_fleet_execution($1,$2,$3,'Synthetic crash task',now()-interval '1 second','tcp-crash-job','starter',100)", [fleetOrg, fleetAgent, fleetOwner]);
  assert.equal(crashFleetJob.code, 'queued');
  const crashFleetSource = [
    'const { Client } = require(process.env.SXIE_LOCAL_PG_MODULE);',
    '(async () => { const client = new Client(JSON.parse(process.env.SXIE_LOCAL_PG_OPTIONS));',
    "await client.connect(); await client.query('SET ROLE service_role');",
    "const claimed = await client.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['fleet-crash-child', process.env.SXIE_LOCAL_ORG]);",
    "const begun = await client.query(\"SELECT public.fleet_begin_execution($1,$2,'starter',-1,-1) AS outcome\", [claimed.rows[0].id, 'fleet-crash-child']);",
    "if (begun.rows[0].outcome !== 'allowed') process.exit(1);",
    'process.stdout.write(JSON.stringify(claimed.rows[0]) + "\\n", () => process.exit(42)); })().catch(() => process.exit(1));',
  ].join('\n');
  const crashFleetChild = spawn(process.execPath, ['--input-type=commonjs', '-e', crashFleetSource], {
    windowsHide: true, env: { ...process.env,
      SXIE_LOCAL_PG_MODULE: process.env.LOCALAPPDATA + '/StarX-SXIE-v3/pg-client/node_modules/pg',
      SXIE_LOCAL_PG_OPTIONS: JSON.stringify(db.options), SXIE_LOCAL_ORG: fleetOrg,
    },
  });
  let crashFleetOutput = '';
  crashFleetChild.stdout.on('data', chunk => { crashFleetOutput += chunk; });
  const [crashFleetExit] = await once(crashFleetChild, 'exit');
  assert.equal(crashFleetExit, 42);
  assert.equal(JSON.parse(crashFleetOutput).id, crashFleetJob.id);
  await c.query("UPDATE public.receptionist_jobs SET claim_expires_at=clock_timestamp()-interval '1 second' WHERE id=$1", [crashFleetJob.id]);
  const afterCrash = await a.query('SELECT id FROM public.claim_receptionist_jobs($1,1,60,$2)', ['fleet-crash-recovery', fleetOrg]);
  assert.ok(!afterCrash.rows.some(row => row.id === crashFleetJob.id));
  assert.equal(await value(c, 'SELECT fleet_outcome FROM public.receptionist_jobs WHERE id=$1', [crashFleetJob.id]), 'uncertain');
  assert.equal(await value(c, 'select r.execution_outcome from ai_credit_reservations r join receptionist_jobs j on j.fleet_ai_operation_id=r.id where j.id=$1', [crashFleetJob.id]), 'uncertain');
  console.log('PASS: independent PostgreSQL workers claim once and cannot reclaim a pending Fleet approval.');
  console.log('PASS: concurrent Fleet admissions respect the remaining synthetic quota.');
  console.log('PASS: an expired started Fleet attempt is quarantined once rather than replayed.');
  console.log('PASS: an independent Fleet worker crash leaves an uncertain outcome for reconciliation.');
  console.log('PASS: two independent Node ActionRegistry processes share one database reservation and one synthetic dispatch.');
  console.log('PASS: encrypted approval survives process exit; parallel fresh reviewers and a lost provider receipt cause one dispatch and durable uncertainty.');
  console.log('PASS: replayed ' + files.length + ' migrations on PostgreSQL ' + (await value(c, 'SHOW server_version')) + ' through authenticated TCP.');
} finally {
  clients.forEach(client => client.release(true));
  await db.close();
}
