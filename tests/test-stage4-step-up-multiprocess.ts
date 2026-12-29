/**
 * StarX Flow Stage 4 (S4-06) — Multi-Process Durable Class C Step-Up Replay Protection Test
 * Replays all 129 additive migrations on isolated PG 17.12, inserts a server-issued grant
 * into `public.autopilot_step_up_grants`, spawns TWO SEPARATE Node child processes racing
 * the exact same `jti` via `public.consume_autopilot_step_up_receipt(...)`, and asserts:
 *   - Strictly 1 process succeeds (`ok: true`) and 1 fails (`STEP_UP_REPLAYED`).
 *   - A third call AFTER process exit (simulating restart) STILL fails (`STEP_UP_REPLAYED`).
 *   - Expired, tampered digest, wrong org, wrong actor, wrong session, unknown jti ALL fail.
 *   - `authenticated` role is denied `42501` direct table access & RPC execute.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const PG_URL_PORT = 55437;

function spawnConsumer(args: Record<string, string>): Promise<{ ok: boolean; code?: string; err?: string }> {
  const code = `
    import { createRequire } from 'node:module';
    import { join } from 'node:path';
    const require = createRequire(import.meta.url);
    const pgClientDir = join(process.env.LOCALAPPDATA || '', 'StarX-SXIE-v3', 'pg-client', 'node_modules', 'pg');
    const { Pool } = require(pgClientDir);
    const a = JSON.parse(process.argv[1]);
    const pool = new Pool({ host: '127.0.0.1', port: ${PG_URL_PORT}, user: 'sxie_local_admin', database: a.dbName, ssl: false });
    try {
      const r = await pool.query(
        'SELECT public.consume_autopilot_step_up_receipt($1::uuid,$2::uuid,$3::uuid,$4::text,$5::uuid,$6::text,$7::text) AS res',
        [a.jti, a.uid, a.org, a.sid, a.aid, a.rc, a.dig]
      );
      console.log(JSON.stringify(r.rows[0].res));
    } finally {
      await pool.end();
    }
  `;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', code, JSON.stringify(args)], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('exit', (exitCode) => {
      if (exitCode !== 0) return resolve({ ok: false, err: err.trim() });
      try {
        resolve(JSON.parse(out.trim()));
      } catch (e) {
        reject(new Error(`Bad child output: ${out} / ${err}`));
      }
    });
  });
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

    const dbName = (await db.query('SELECT current_database() AS d')).rows[0].d;
    const orgA = crypto.randomUUID(), orgB = crypto.randomUUID();
    const userA = crypto.randomUUID(), userB = crypto.randomUUID();
    const sidA = crypto.createHash('sha256').update('sid:s4-a').digest('hex');
    const sidB = crypto.createHash('sha256').update('sid:s4-b').digest('hex');
    const digest = crypto.createHash('sha256').update('payload-a').digest('hex');
    const digestBad = crypto.createHash('sha256').update('tampered').digest('hex');

    await db.query(`INSERT INTO auth.users(id, email) VALUES ($1,'a@s4.example'),($2,'b@s4.example')`, [userA, userB]);
    await db.query(`INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1,'S4 Org A','s4-org-a','growth','active'),($2,'S4 Org B','s4-org-b','growth','active')`, [orgA, orgB]);

    const appr = (await db.query(
      `INSERT INTO public.autopilot_approvals(domain_scope, organization_id, requested_by_user_id, requested_by_actor_type, capability_id, resource_scope, input_digest, risk_class, reason, status, expires_at)
       VALUES ('workspace',$1,$2,'autopilot_role','business.crm.create_lead','workspace:a',$3,'class_c_approval','Stage 4 multi-process test','pending', now() + interval '10 min')
       RETURNING id`,
      [orgA, userA, digest]
    )).rows[0].id;

    // 1. Insert valid grant + race TWO SEPARATE OS PROCESSES against the same jti
    const jti = crypto.randomUUID();
    await db.query(
      `INSERT INTO public.autopilot_step_up_grants(jti, user_id, organization_id, session_hash, approval_id, risk_class, input_digest, method, proof_source, proof_id, expires_at)
       VALUES ($1,$2,$3,$4,$5,'class_c_approval',$6,'reauth_otp','supabase_reauth_otp','otp:test1', now() + interval '5 min')`,
      [jti, userA, orgA, sidA, appr, digest]
    );

    const payload = { dbName, jti, uid: userA, org: orgA, sid: sidA, aid: appr, rc: 'class_c_approval', dig: digest };
    const [p1, p2] = await Promise.all([spawnConsumer(payload), spawnConsumer(payload)]);
    const wins = [p1, p2].filter((r) => r.ok === true).length;
    const replays = [p1, p2].filter((r) => r.ok === false && r.code === 'STEP_UP_REPLAYED').length;
    assert.equal(wins, 1, `Expected strictly 1 winner across 2 processes, got ${wins}: ${JSON.stringify([p1, p2])}`);
    assert.equal(replays, 1, `Expected strictly 1 STEP_UP_REPLAYED, got ${replays}`);

    // 2. Restart simulation: 3rd fresh process STILL rejected
    const p3 = await spawnConsumer(payload);
    assert.equal(p3.ok, false);
    assert.equal(p3.code, 'STEP_UP_REPLAYED');

    // 3. Binding & expiry matrix on a fresh grant
    const jti2 = crypto.randomUUID();
    await db.query(
      `INSERT INTO public.autopilot_step_up_grants(jti, user_id, organization_id, session_hash, approval_id, risk_class, input_digest, method, proof_source, proof_id, expires_at)
       VALUES ($1,$2,$3,$4,$5,'class_c_approval',$6,'reauth_otp','supabase_reauth_otp','otp:test2', now() + interval '5 min')`,
      [jti2, userA, orgA, sidA, appr, digest]
    );
    const badOrg = await spawnConsumer({ ...payload, jti: jti2, org: orgB });
    const badUser = await spawnConsumer({ ...payload, jti: jti2, uid: userB });
    const badSid = await spawnConsumer({ ...payload, jti: jti2, sid: sidB });
    const badDig = await spawnConsumer({ ...payload, jti: jti2, dig: digestBad });
    const unknownJti = await spawnConsumer({ ...payload, jti: crypto.randomUUID() });
    assert.equal(badOrg.code, 'STEP_UP_TENANT_MISMATCH');
    assert.equal(badUser.code, 'STEP_UP_ACTOR_MISMATCH');
    assert.equal(badSid.code, 'STEP_UP_SESSION_MISMATCH');
    assert.equal(badDig.code, 'STEP_UP_BINDING_MISMATCH');
    assert.equal(unknownJti.code, 'STEP_UP_UNKNOWN_JTI');

    // M1: NULL parameter bypass tests MUST fail closed without consuming grant
    const nullUid = (await db.query(`SELECT public.consume_autopilot_step_up_receipt($1, NULL, $2, $3, $4, 'class_c_approval', $5) AS res`, [jti2, orgA, sidA, appr, digest])).rows[0].res;
    const nullOrg = (await db.query(`SELECT public.consume_autopilot_step_up_receipt($1, $2, NULL, $3, $4, 'class_c_approval', $5) AS res`, [jti2, userA, sidA, appr, digest])).rows[0].res;
    const nullDig = (await db.query(`SELECT public.consume_autopilot_step_up_receipt($1, $2, $3, $4, $5, 'class_c_approval', NULL) AS res`, [jti2, userA, orgA, sidA, appr])).rows[0].res;
    assert.equal(nullUid.code, 'STEP_UP_INVALID_INPUT');
    assert.equal(nullOrg.code, 'STEP_UP_INVALID_INPUT');
    assert.equal(nullDig.code, 'STEP_UP_INVALID_INPUT');
    const stillUnconsumed = (await db.query(`SELECT consumed_at FROM public.autopilot_step_up_grants WHERE jti=$1`, [jti2])).rows[0].consumed_at;
    assert.equal(stillUnconsumed, null, 'NULL bypass attempts must NOT consume grant');

    // Expired grant
    const jtiExp = crypto.randomUUID();
    await db.query(
      `INSERT INTO public.autopilot_step_up_grants(jti, user_id, organization_id, session_hash, approval_id, risk_class, input_digest, method, proof_source, proof_id, expires_at)
       VALUES ($1,$2,$3,$4,$5,'class_c_approval',$6,'reauth_otp','supabase_reauth_otp','otp:exp', now() - interval '10 sec')`,
      [jtiExp, userA, orgA, sidA, appr, digest]
    );
    const expRes = await spawnConsumer({ ...payload, jti: jtiExp });
    assert.equal(expRes.code, 'STEP_UP_EXPIRED');

    // 4. Verify authenticated role gets 42501 on table & RPC (single pinned client!)
    const client = await db.connect();
    let tableDenied = false, rpcDenied = false;
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE authenticated');
      await client.query('SAVEPOINT s1');
      try { await client.query('SELECT * FROM public.autopilot_step_up_grants LIMIT 1'); } catch (e: any) { tableDenied = e.code === '42501'; await client.query('ROLLBACK TO SAVEPOINT s1'); }
      await client.query('SAVEPOINT s2');
      try { await client.query(`SELECT public.consume_autopilot_step_up_receipt($1,$2,$3,$4,$5,'class_c_approval',$6)`, [jti2, userA, orgA, sidA, appr, digest]); } catch (e: any) { rpcDenied = e.code === '42501'; await client.query('ROLLBACK TO SAVEPOINT s2'); }
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    assert.equal(tableDenied, true, 'authenticated must get 42501 on autopilot_step_up_grants');
    assert.equal(rpcDenied, true, 'authenticated must get 42501 on consume_autopilot_step_up_receipt');

    const report = {
      executedUtc: new Date().toISOString(),
      migrationsReplayed: files.length,
      postgresVersion: (await db.query('SHOW server_version')).rows[0].server_version,
      multiProcessRace: { wins, replays, postExitReplayCode: p3.code },
      bindingMatrix: {
        badOrg: badOrg.code,
        badUser: badUser.code,
        badSid: badSid.code,
        badDigest: badDig.code,
        unknownJti: unknownJti.code,
        expired: expRes.code,
        nullUid: nullUid.code,
        nullOrg: nullOrg.code,
        nullDigest: nullDig.code,
      },
      aclChecks: { tableDenied42501: tableDenied, rpcDenied42501: rpcDenied },
      status: 'PASS',
    };
    const outPath = 'docs/phase-7/evidence/stage-4/step-up-multiprocess.json';
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log('ALL multi-process durable Class C step-up checks PASSED!', JSON.stringify(report));
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('MULTIPROCESS STEP-UP TEST FAILED:', err);
  process.exit(1);
});
