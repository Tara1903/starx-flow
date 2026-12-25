// Phase 7 M01 Native Contracts Verification (real PG17.12 + full ordered migration replay)
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');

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
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const raw = await readFile(new URL(file, dir), 'utf8');
    const sql = raw
      .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
      .replace(/\bvector\(\d+\)/gi, 'text');
    await db.exec(sql);
  }
  console.log(`Replayed ${files.length} migrations including 20261225050000_phase7_native_contracts.sql`);

  const userA = randomUUID();
  const userB = randomUUID();
  const orgA = randomUUID();
  const orgB = randomUUID();
  await client.query(`INSERT INTO auth.users(id, email) VALUES ($1,'a@p7.invalid'),($2,'b@p7.invalid')`, [userA, userB]);
  await client.query(`INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1,'P7 Org A','p7-org-a','growth','active'),($2,'P7 Org B','p7-org-b','starter','active')`, [orgA, orgB]);

  // 1. Durable OTP cooldown & distributed rate limiting
  const emailH = sha('owner@p7.invalid');
  const ipH = sha('198.51.100.7');
  const t0 = new Date('2026-12-25T12:00:00Z');
  const r1 = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [emailH, ipH, t0.toISOString()])).rows[0].r;
  assert.equal(r1.allowed, true);
  assert.equal(r1.emailCount, 1);

  const rCooldown = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [emailH, ipH, new Date(t0.getTime() + 10_000).toISOString()])).rows[0].r;
  assert.equal(rCooldown.allowed, false);
  assert.equal(rCooldown.reason, 'cooldown_active');
  assert.ok(rCooldown.retryAfterSeconds >= 19 && rCooldown.retryAfterSeconds <= 20, `unexpected retryAfter ${rCooldown.retryAfterSeconds}`);

  const r2 = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [emailH, ipH, new Date(t0.getTime() + 31_000).toISOString()])).rows[0].r;
  assert.equal(r2.allowed, true);
  assert.equal(r2.emailCount, 2);

  const r3 = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [emailH, ipH, new Date(t0.getTime() + 62_000).toISOString()])).rows[0].r;
  assert.equal(r3.allowed, true);
  assert.equal(r3.emailCount, 3);

  const rEmailCap = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [emailH, ipH, new Date(t0.getTime() + 100_000).toISOString()])).rows[0].r;
  assert.equal(rEmailCap.allowed, false);
  assert.equal(rEmailCap.reason, 'email_rate_limited');

  const rReset = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [emailH, ipH, new Date(t0.getTime() + 305_000).toISOString()])).rows[0].r;
  assert.equal(rReset.allowed, true);
  assert.equal(rReset.emailCount, 1);

  // Concurrent race test: two parallel sends for the same fresh email -> exactly 1 allowed, 1 cooldown_active
  const raceEmail = sha('race@p7.invalid');
  const raceA = await db.connect();
  const raceB = await db.connect();
  try {
    const [x1, x2] = await Promise.all([
      raceA.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [raceEmail, ipH, t0.toISOString()]),
      raceB.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,15,300,$3::timestamptz) AS r`, [raceEmail, ipH, t0.toISOString()]),
    ]);
    const allowedCount = [x1.rows[0].r.allowed, x2.rows[0].r.allowed].filter(Boolean).length;
    assert.equal(allowedCount, 1, 'Concurrent OTP send race MUST allow exactly 1 request');
  } finally {
    raceA.release();
    raceB.release();
  }

  // IP cap check
  const noisyIp = sha('203.0.113.99');
  for (let i = 0; i < 2; i++) {
    const res = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,2,300,$3::timestamptz) AS r`, [sha(`u${i}@ip.invalid`), noisyIp, t0.toISOString()])).rows[0].r;
    assert.equal(res.allowed, true);
  }
  const ipBlocked = (await client.query(`SELECT public.check_and_record_otp_send($1,$2,30,3,2,300,$3::timestamptz) AS r`, [sha('u3@ip.invalid'), noisyIp, t0.toISOString()])).rows[0].r;
  assert.equal(ipBlocked.allowed, false);
  assert.equal(ipBlocked.reason, 'ip_rate_limited');

  // 2. Native device sessions RLS self-isolation
  await client.query(`INSERT INTO public.native_device_sessions(user_id, organization_id, device_id, platform, device_label, scope) VALUES ($1,$2,'dev-android-001','android_phone','S22','full_os'),($3,$4,'dev-win-002','windows','Workstation','full_os')`, [userA, orgA, userB, orgB]);
  await client.query(`BEGIN`);
  await client.query(`SET LOCAL ROLE authenticated`);
  await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [userA]);
  const visA = (await client.query(`SELECT device_id FROM public.native_device_sessions`)).rows.map((r) => r.device_id);
  assert.deepEqual(visA, ['dev-android-001'], 'RLS MUST restrict device session reads to owner');
  await assert.rejects(() => client.query(`DELETE FROM public.native_device_sessions`), 'authenticated MUST NOT directly delete');
  await client.query(`ROLLBACK`);

  // 3. TV QR / Device-code pairing lifecycle (pending -> approved -> single-use exchange -> replay deny, expiry, revoke)
  const code1 = sha('dev-code-1');
  const ucode1 = sha('AB23CD45');
  const expFuture = new Date(t0.getTime() + 300_000).toISOString();
  await client.query(`INSERT INTO public.native_pairing_codes(code_hash, user_code_hash, pairing_scope, device_id, platform, expires_at) VALUES ($1,$2,'tv_display_readonly','tv-tcl-001','android_tv',$3)`, [code1, ucode1, expFuture]);

  const premature = (await client.query(`SELECT public.exchange_native_pairing_code($1,$2,$3::timestamptz) AS r`, [code1, sha('tok-0'), t0.toISOString()])).rows[0].r;
  assert.equal(premature.ok, false);
  assert.equal(premature.reason, 'authorization_pending');

  const app1 = (await client.query(`SELECT public.approve_native_pairing_code($1,$2,$3,$4::timestamptz) AS r`, [ucode1, orgA, userA, t0.toISOString()])).rows[0].r;
  assert.equal(app1.ok, true);
  assert.equal(app1.pairingScope, 'tv_display_readonly');

  const appReplay = (await client.query(`SELECT public.approve_native_pairing_code($1,$2,$3,$4::timestamptz) AS r`, [ucode1, orgB, userB, t0.toISOString()])).rows[0].r;
  assert.equal(appReplay.ok, false);
  assert.equal(appReplay.reason, 'already_processed');

  const ex1 = (await client.query(`SELECT public.exchange_native_pairing_code($1,$2,$3::timestamptz) AS r`, [code1, sha('tok-1'), t0.toISOString()])).rows[0].r;
  assert.equal(ex1.ok, true);
  assert.equal(ex1.organizationId, orgA);
  assert.equal(ex1.pairingScope, 'tv_display_readonly');

  const exReplay = (await client.query(`SELECT public.exchange_native_pairing_code($1,$2,$3::timestamptz) AS r`, [code1, sha('tok-2'), t0.toISOString()])).rows[0].r;
  assert.equal(exReplay.ok, false);
  assert.equal(exReplay.reason, 'already_exchanged');

  // Expired pairing code
  const ucodeExp = sha('EX23CD45');
  await client.query(`INSERT INTO public.native_pairing_codes(code_hash, user_code_hash, pairing_scope, device_id, platform, expires_at) VALUES ($1,$2,'tv_display_readonly','tv-exp-002','android_tv',$3)`, [sha('dev-code-exp'), ucodeExp, new Date(t0.getTime() - 1000).toISOString()]);
  const appExp = (await client.query(`SELECT public.approve_native_pairing_code($1,$2,$3,$4::timestamptz) AS r`, [ucodeExp, orgA, userA, t0.toISOString()])).rows[0].r;
  assert.equal(appExp.ok, false);
  assert.equal(appExp.reason, 'expired');

  // Revoked pairing code
  const codeRev = sha('dev-code-rev');
  await client.query(`INSERT INTO public.native_pairing_codes(code_hash, user_code_hash, pairing_scope, device_id, platform, status, revoked_at, expires_at) VALUES ($1,$2,'watch_companion','watch-rev-003','wear_os','revoked',$3,$4)`, [codeRev, sha('RV23CD45'), t0.toISOString(), expFuture]);
  const exRev = (await client.query(`SELECT public.exchange_native_pairing_code($1,$2,$3::timestamptz) AS r`, [codeRev, sha('tok-rev'), t0.toISOString()])).rows[0].r;
  assert.equal(exRev.ok, false);
  assert.equal(exRev.reason, 'revoked');

  // 4. Watch approval nonce replay protection & high-risk phone handoff
  const nLow = sha('watch-nonce-low');
  const nHigh = sha('watch-nonce-high');
  const nHighReject = sha('watch-nonce-high-reject');
  const nExp = sha('watch-nonce-exp');
  await client.query(`INSERT INTO public.watch_approval_nonces(nonce_hash, user_id, organization_id, device_id, action_ref, risk_class, expires_at) VALUES
    ($1,$5,$6,'watch-001','lead.ack:1','low',$7),
    ($2,$5,$6,'watch-001','billing.refund:99','high',$7),
    ($3,$5,$6,'watch-001','agent.delete:7','critical',$7),
    ($4,$5,$6,'watch-001','task.done:2','low',$8)`,
    [nLow, nHigh, nHighReject, nExp, userA, orgA, new Date(t0.getTime() + 120_000).toISOString(), new Date(t0.getTime() - 1000).toISOString()]);

  // Cross-tenant / wrong-user / wrong-device MUST return not_found
  const wrongTenant = (await client.query(`SELECT public.decide_watch_approval_nonce($1,$2,$3,'watch-001','approved',NULL,$4::timestamptz) AS r`, [nLow, userA, orgB, t0.toISOString()])).rows[0].r;
  assert.equal(wrongTenant.ok, false);
  assert.equal(wrongTenant.reason, 'not_found');

  const wLow = (await client.query(`SELECT public.decide_watch_approval_nonce($1,$2,$3,'watch-001','approved','ok',$4::timestamptz) AS r`, [nLow, userA, orgA, t0.toISOString()])).rows[0].r;
  assert.equal(wLow.ok, true);
  assert.equal(wLow.status, 'approved');

  const wReplay = (await client.query(`SELECT public.decide_watch_approval_nonce($1,$2,$3,'watch-001','approved','again',$4::timestamptz) AS r`, [nLow, userA, orgA, t0.toISOString()])).rows[0].r;
  assert.equal(wReplay.ok, false);
  assert.equal(wReplay.reason, 'replayed_or_closed');

  const wHigh = (await client.query(`SELECT public.decide_watch_approval_nonce($1,$2,$3,'watch-001','approved',NULL,$4::timestamptz) AS r`, [nHigh, userA, orgA, t0.toISOString()])).rows[0].r;
  assert.equal(wHigh.ok, false);
  assert.equal(wHigh.reason, 'phone_handoff_required');

  const wHighRej = (await client.query(`SELECT public.decide_watch_approval_nonce($1,$2,$3,'watch-001','rejected','declined',$4::timestamptz) AS r`, [nHighReject, userA, orgA, t0.toISOString()])).rows[0].r;
  assert.equal(wHighRej.ok, true);
  assert.equal(wHighRej.status, 'rejected');

  const wExp = (await client.query(`SELECT public.decide_watch_approval_nonce($1,$2,$3,'watch-001','approved',NULL,$4::timestamptz) AS r`, [nExp, userA, orgA, t0.toISOString()])).rows[0].r;
  assert.equal(wExp.ok, false);
  assert.equal(wExp.reason, 'expired');

  // 5. Least-privilege ACLs on all 4 RPCs and internal tables
  const rpcs = [
    'public.check_and_record_otp_send(text,text,integer,integer,integer,integer,timestamptz)',
    'public.approve_native_pairing_code(text,uuid,uuid,timestamptz)',
    'public.exchange_native_pairing_code(text,text,timestamptz)',
    'public.decide_watch_approval_nonce(text,uuid,uuid,text,text,text,timestamptz)',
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
  for (const tbl of ['auth_otp_rate_limits', 'native_pairing_codes', 'watch_approval_nonces']) {
    const p = (await client.query(
      `SELECT has_table_privilege('anon','public.'||$1,'SELECT') AS anon,
              has_table_privilege('authenticated','public.'||$1,'SELECT') AS auth,
              has_table_privilege('service_role','public.'||$1,'SELECT') AS svc`,
      [tbl]
    )).rows[0];
    assert.deepEqual(p, { anon: false, auth: false, svc: true }, `Table ACL violation on ${tbl}`);
  }

  console.log('PASS: Phase 7 M01 native contracts verified on PG17.12 (OTP 30s cooldown & race, device RLS, TV pairing lifecycle, Watch nonce replay/high-risk handoff, ACLs).');
} finally {
  client.release();
  await db.close();
}
