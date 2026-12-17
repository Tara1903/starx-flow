import assert from 'node:assert/strict';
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
  for (const file of files) {
    const source = await readFile(new URL(file, directory), 'utf8');
    const sql = source
      .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
      .replace(/\bvector\(\d+\)/gi, 'text');
    try { await db.exec(sql); }
    catch (cause) { throw new Error('Standalone migration failed: ' + file, { cause }); }
  }
  await db.query("INSERT INTO auth.users(id,email) VALUES ($1,'owner-a@fixture.invalid'), ($2,'owner-b@fixture.invalid')", [actor, peer]);
  await db.query("INSERT INTO organizations(id,name,slug,plan) VALUES ($1,'Synthetic Studio A','sxie-tcp-a','starter'), ($2,'Synthetic Studio B','sxie-tcp-b','starter')", [org, sibling]);
  await db.query("INSERT INTO organization_members(organization_id,user_id,role) VALUES ($1,$3,'owner'), ($2,$4,'owner')", [org, sibling, actor, peer]);

  const a = await connect();
  const b = await connect();
  const c = await connect();
  const pids = await Promise.all([a, b, c].map(client => value(client, 'SELECT pg_backend_pid()')));
  assert.equal(new Set(pids).size, 3);
  assert.equal(await value(a, "SELECT inet_server_addr()::text"), '127.0.0.1/32');
  await Promise.all([a, b, c].map(client => client.query('SET ROLE service_role')));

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

  let effects = 0;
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
      assert.equal(url.pathname, '/rest/v1/sxie_action_executions');
      if (req.method === 'POST') {
        assert.match(req.headers.prefer ?? '', /resolution=ignore-duplicates/);
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const item = JSON.parse(Buffer.concat(chunks).toString());
        assert.equal(item.organization_id, org);
        const { rows } = await db.query([
          'INSERT INTO sxie_action_executions (id,organization_id,correlation_id,action_name,risk_tier,idempotency_key,input_digest,status,approval_status)',
          'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING id',
        ].join(' '), [item.id, item.organization_id, item.correlation_id, item.action_name, item.risk_tier,
          item.idempotency_key, item.input_digest, item.status, item.approval_status]);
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
    'const result = await ActionRegistry.execute({',
    'organizationId: process.env.SXIE_LOCAL_ORG, actorUserId: process.env.SXIE_LOCAL_ACTOR,',
    "sessionType: 'staff', correlationId: 'independent-process-fixture', idempotencyKey: 'registry-dispatch',",
    "actionName: 'createTask', params: { title: process.env.SXIE_TASK_TITLE },",
    "customExecutor: async () => { const response = await fetch(process.env.SUPABASE_URL + '/fixture-effect'); return { success: response.ok }; },",
    '}); console.log(JSON.stringify({ allowed:result.allowed, duplicate:result.deduplicated, code:result.code }));',
  ].join('\n');
  const invoke = async (title) => {
    const processFixture = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', invokeSource], {
      windowsHide: true,
      env: { ...process.env, SUPABASE_URL: endpoint, NEXT_PUBLIC_SUPABASE_URL: endpoint,
        SUPABASE_SERVICE_ROLE_KEY: 'synthetic-tcp-fixture-service',
        SXIE_LOCAL_ORG: org, SXIE_LOCAL_ACTOR: actor, SXIE_TASK_TITLE: title },
    });
    let output = '';
    let errors = '';
    processFixture.stdout.on('data', chunk => { output += chunk; });
    processFixture.stderr.on('data', chunk => { errors += chunk; });
    const [status] = await once(processFixture, 'close');
    assert.equal(status, 0, errors);
    return JSON.parse(output);
  };
  try {
    const results = await Promise.all([invoke('Synthetic request'), invoke('Synthetic request')]);
    assert.equal(results.filter(result => result.duplicate === false && result.allowed).length, 1);
    assert.equal(results.filter(result => result.duplicate === true).length, 1);
    assert.equal((await invoke('Different synthetic request')).code, 'IDEMPOTENCY_MISMATCH');
    assert.equal(effects, 1);
  } finally {
    await new Promise(resolve => api.close(resolve));
  }
  console.log('PASS: two independent Node ActionRegistry processes share one database reservation and one synthetic dispatch.');
  console.log('PASS: replayed ' + files.length + ' migrations on PostgreSQL ' + (await value(c, 'SHOW server_version')) + ' through authenticated TCP.');
} finally {
  clients.forEach(client => client.release(true));
  await db.close();
}
