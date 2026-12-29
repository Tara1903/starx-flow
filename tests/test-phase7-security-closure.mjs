// Phase 7 Security Closure Verification (real PG17.12 + full ordered migrations incl. 20261226010000)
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
  console.log(`Replayed ${files.length} migrations including 20261225060000 & 20261226010000`);

  const userA = randomUUID(), userB = randomUUID();
  const orgA = randomUUID(), orgB = randomUUID();
  await client.query(`INSERT INTO auth.users(id, email) VALUES ($1,'a@p7c.invalid'),($2,'b@p7c.invalid')`, [userA, userB]);
  await client.query(`INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1,'P7C A','p7c-a','growth','active'),($2,'P7C B','p7c-b','starter','active')`, [orgA, orgB]);
  await client.query(`INSERT INTO public.organization_members(organization_id, user_id, role) VALUES ($1,$2,'owner'),($3,$4,'owner')`, [orgA, userA, orgB, userB]);

  const t0 = new Date('2026-12-25T12:00:00Z');

  // 1. Atomic OTP verification: concurrent wrong guesses strictly cap at max_attempts = 5 (M3)
  const goodHash = sha('GOODCODE');
  await client.query(
    `INSERT INTO public.auth_otps(email, otp_hash, attempts, max_attempts, expires_at) VALUES ('race@p7c.invalid', $1, 0, 5, $2)`,
    [goodHash, new Date(t0.getTime() + 600_000).toISOString()]
  );
  const conns = await Promise.all([db.connect(), db.connect(), db.connect(), db.connect(), db.connect(), db.connect()]);
  try {
    const wrongResults = await Promise.all(
      conns.map((c, idx) =>
        c.query(`SELECT public.verify_and_consume_otp('race@p7c.invalid', $1, $2::timestamptz) AS r`, [
          sha(`WRONG${idx}`),
          t0.toISOString(),
        ])
      )
    );
    const reasons = wrongResults.map((x) => x.rows[0].r.reason);
    const attempts = (await client.query(`SELECT attempts FROM public.auth_otps WHERE email = 'race@p7c.invalid'`)).rows[0].attempts;
    assert.equal(attempts, 5, 'Concurrent wrong OTP guesses must serialize and stop at 5');
    assert.ok(reasons.includes('too_many_attempts'), 'Must lock out after 5th attempt');
    // Even the RIGHT code must now fail after lockout!
    const lockedGood = (await client.query(`SELECT public.verify_and_consume_otp('race@p7c.invalid', $1, $2::timestamptz) AS r`, [goodHash, t0.toISOString()])).rows[0].r;
    assert.equal(lockedGood.ok, false);
    assert.equal(lockedGood.reason, 'too_many_attempts');
  } finally {
    conns.forEach((c) => c.release());
  }

  // Concurrent valid consume -> exactly 1 wins, 1 loses
  await client.query(
    `INSERT INTO public.auth_otps(email, otp_hash, attempts, max_attempts, expires_at, metadata) VALUES ('win@p7c.invalid', $1, 0, 5, $2, '{"owner_name":"Tara"}'::jsonb)`,
    [goodHash, new Date(t0.getTime() + 600_000).toISOString()]
  );
  const wA = await db.connect(), wB = await db.connect();
  try {
    const [r1, r2] = await Promise.all([
      wA.query(`SELECT public.verify_and_consume_otp('win@p7c.invalid', $1, $2::timestamptz) AS r`, [goodHash, t0.toISOString()]),
      wB.query(`SELECT public.verify_and_consume_otp('win@p7c.invalid', $1, $2::timestamptz) AS r`, [goodHash, t0.toISOString()]),
    ]);
    assert.equal([r1.rows[0].r.ok, r2.rows[0].r.ok].filter(Boolean).length, 1, 'Exactly one concurrent OTP consume may win');
  } finally {
    wA.release(); wB.release();
  }

  // 2. Platform <-> Scope CHECK constraint (L5)
  await assert.rejects(
    () => client.query(`INSERT INTO public.native_device_sessions(user_id, organization_id, device_id, platform, scope) VALUES ($1,$2,'bad-tv-001','android_tv','full_os')`, [userA, orgA]),
    'android_tv MUST NOT register with full_os scope'
  );

  // 3. Pairing token verifier lifecycle (M5)
  await client.query(`INSERT INTO public.native_device_sessions(user_id, organization_id, device_id, platform, scope) VALUES ($1,$2,'tv-ok-001','android_tv','tv_display_readonly')`, [userA, orgA]);
  const tokHash = sha('stx_pair_valid_token_001');
  await client.query(
    `INSERT INTO public.native_pairing_codes(code_hash, user_code_hash, pairing_scope, device_id, platform, status, organization_id, approved_by, approved_at, exchange_token_hash, exchanged_at, expires_at)
     VALUES ($1,$2,'tv_display_readonly','tv-ok-001','android_tv','exchanged',$3,$4,$5,$6,$5,$7)`,
    [sha('c-ok'), sha('UC112233'), orgA, userA, t0.toISOString(), tokHash, new Date(t0.getTime() + 300_000).toISOString()]
  );
  const vOk = (await client.query(`SELECT public.verify_native_pairing_token($1,$2::timestamptz) AS r`, [tokHash, t0.toISOString()])).rows[0].r;
  assert.equal(vOk.ok, true);
  assert.equal(vOk.organizationId, orgA);

  // Expired > 30d
  const vExp = (await client.query(`SELECT public.verify_native_pairing_token($1,$2::timestamptz) AS r`, [tokHash, new Date(t0.getTime() + 31 * 86400_000).toISOString()])).rows[0].r;
  assert.equal(vExp.ok, false);
  assert.equal(vExp.reason, 'expired');

  // exchanged_at IS NULL must fail closed as expired (20261225060000 updated guard)
  const nullExHash = sha('stx_pair_null_exchanged');
  await client.query(
    `INSERT INTO public.native_pairing_codes(code_hash, user_code_hash, pairing_scope, device_id, platform, status, organization_id, approved_by, approved_at, exchange_token_hash, exchanged_at, expires_at)
     VALUES ($1,$2,'tv_display_readonly','tv-ok-001','android_tv','exchanged',$3,$4,$5,$6,NULL,$7)`,
    [sha('c-null-ex'), sha('UC998877'), orgA, userA, t0.toISOString(), nullExHash, new Date(t0.getTime() + 300_000).toISOString()]
  );
  const vNullEx = (await client.query(`SELECT public.verify_native_pairing_token($1,$2::timestamptz) AS r`, [nullExHash, t0.toISOString()])).rows[0].r;
  assert.equal(vNullEx.ok, false);
  assert.equal(vNullEx.reason, 'expired');

  // Org-scoped device revocation filter check: revoking in orgB must not revoke orgA pairing
  await client.query(`UPDATE public.native_device_sessions SET revoked_at = $1 WHERE user_id = $2 AND organization_id = $3 AND device_id = 'tv-ok-001'`, [t0.toISOString(), userA, orgB]);
  const vStillOk = (await client.query(`SELECT public.verify_native_pairing_token($1,$2::timestamptz) AS r`, [tokHash, t0.toISOString()])).rows[0].r;
  assert.equal(vStillOk.ok, true);

  // Device revoked in orgA -> pairing token immediately denied!
  await client.query(`UPDATE public.native_device_sessions SET revoked_at = $1 WHERE user_id = $2 AND organization_id = $3 AND device_id = 'tv-ok-001'`, [t0.toISOString(), userA, orgA]);
  const vDevRev = (await client.query(`SELECT public.verify_native_pairing_token($1,$2::timestamptz) AS r`, [tokHash, t0.toISOString()])).rows[0].r;
  assert.equal(vDevRev.ok, false);
  assert.equal(vDevRev.reason, 'device_revoked');

  // Approver demoted to member -> membership_revoked!
  await client.query(`UPDATE public.native_device_sessions SET revoked_at = NULL WHERE user_id = $1 AND device_id = 'tv-ok-001'`, [userA]);
  await client.query(`UPDATE public.organization_members SET role = 'member' WHERE organization_id = $1 AND user_id = $2`, [orgA, userA]);
  const vDemoted = (await client.query(`SELECT public.verify_native_pairing_token($1,$2::timestamptz) AS r`, [tokHash, t0.toISOString()])).rows[0].r;
  assert.equal(vDemoted.ok, false);
  assert.equal(vDemoted.reason, 'membership_revoked');

  // Approver removed from org -> membership_revoked!
  await client.query(`DELETE FROM public.organization_members WHERE organization_id = $1 AND user_id = $2`, [orgA, userA]);
  const vMemRev = (await client.query(`SELECT public.verify_native_pairing_token($1,$2::timestamptz) AS r`, [tokHash, t0.toISOString()])).rows[0].r;
  assert.equal(vMemRev.ok, false);
  assert.equal(vMemRev.reason, 'membership_revoked');

  // 3b. Durable pairing/verify rate limiter (20261226010000) incl. concurrency
  const nrlKey = sha('pair-init:198.51.100.42');
  const nr1 = (await client.query(`SELECT public.check_and_record_native_rate_limit('pairing_init',$1,2,300,$2::timestamptz) AS r`, [nrlKey, t0.toISOString()])).rows[0].r;
  const nr2 = (await client.query(`SELECT public.check_and_record_native_rate_limit('pairing_init',$1,2,300,$2::timestamptz) AS r`, [nrlKey, t0.toISOString()])).rows[0].r;
  const nr3 = (await client.query(`SELECT public.check_and_record_native_rate_limit('pairing_init',$1,2,300,$2::timestamptz) AS r`, [nrlKey, new Date(t0.getTime() + 10_000).toISOString()])).rows[0].r;
  assert.equal(nr1.allowed, true);
  assert.equal(nr2.allowed, true);
  assert.equal(nr3.allowed, false);
  assert.equal(nr3.reason, 'rate_limited');
  assert.ok(nr3.retryAfterSeconds >= 289 && nr3.retryAfterSeconds <= 291, `Unexpected retryAfter ${nr3.retryAfterSeconds}`);
  const nrReset = (await client.query(`SELECT public.check_and_record_native_rate_limit('pairing_init',$1,2,300,$2::timestamptz) AS r`, [nrlKey, new Date(t0.getTime() + 301_000).toISOString()])).rows[0].r;
  assert.equal(nrReset.allowed, true);
  assert.equal(nrReset.count, 1);

  const raceKey = sha('otp-verify:race');
  const rc = await Promise.all([db.connect(), db.connect(), db.connect()]);
  try {
    const res = await Promise.all(rc.map((c) => c.query(`SELECT public.check_and_record_native_rate_limit('otp_verify_ip',$1,1,300,$2::timestamptz) AS r`, [raceKey, t0.toISOString()])));
    assert.equal(res.filter((x) => x.rows[0].r.allowed).length, 1, 'Concurrent durable rate limit max=1 must allow exactly 1');
  } finally {
    rc.forEach((c) => c.release());
  }

  // 3c. Server-side session <-> device binding (20261226010000)
  await client.query(`INSERT INTO public.organization_members(organization_id, user_id, role) VALUES ($1,$2,'owner')`, [orgA, userA]);
  await client.query(`INSERT INTO public.native_device_sessions(user_id, organization_id, device_id, platform, scope) VALUES ($1,$2,'phone-bind-01','android_phone','full_os')`, [userA, orgA]);
  const sHash = sha('sid:session-abc-123456');
  const b1 = (await client.query(`SELECT public.bind_native_session_device($1,$2,$3,'phone-bind-01',86400,$4::timestamptz) AS r`, [sHash, userA, orgA, t0.toISOString()])).rows[0].r;
  assert.equal(b1.ok, true);
  // Org switch with same bound device remains allowed when not revoked
  const sSwitch = (await client.query(`SELECT public.check_native_session_device_status($1,$2,$3,'phone-bind-01') AS r`, [sHash, userA, orgB])).rows[0].r;
  assert.equal(sSwitch.ok, true);
  // Cross-user reuse of same session key must fail closed
  const sCrossUser = (await client.query(`SELECT public.check_native_session_device_status($1,$2,$3,NULL) AS r`, [sHash, userB, orgB])).rows[0].r;
  assert.equal(sCrossUser.ok, false);
  assert.equal(sCrossUser.reason, 'session_user_mismatch');
  // Spoofing a different x-device-id header must fail closed
  const sSpoof = (await client.query(`SELECT public.check_native_session_device_status($1,$2,$3,'other-device-99') AS r`, [sHash, userA, orgA])).rows[0].r;
  assert.equal(sSpoof.ok, false);
  assert.equal(sSpoof.reason, 'device_mismatch');
  // Direct SQL revocation of device blocks even when client OMITS x-device-id AND switches x-organization-id!
  await client.query(`UPDATE public.native_device_sessions SET revoked_at = $1 WHERE user_id = $2 AND device_id = 'phone-bind-01'`, [t0.toISOString(), userA]);
  const sOmit = (await client.query(`SELECT public.check_native_session_device_status($1,$2,$3,NULL) AS r`, [sHash, userA, orgB])).rows[0].r;
  assert.equal(sOmit.ok, false);
  assert.equal(sOmit.reason, 'device_revoked');
  // Marking binding revoked directly blocks re-binding
  await client.query(`UPDATE public.native_session_device_bindings SET revoked_at = $1 WHERE session_key_hash = $2`, [t0.toISOString(), sHash]);
  const bRevoked = (await client.query(`SELECT public.bind_native_session_device($1,$2,$3,'phone-bind-01',86400,$4::timestamptz) AS r`, [sHash, userA, orgA, t0.toISOString()])).rows[0].r;
  assert.equal(bRevoked.ok, false);
  assert.equal(bRevoked.reason, 'device_revoked');
  // Active device with revoked binding returns session_revoked
  await client.query(`UPDATE public.native_device_sessions SET revoked_at = NULL WHERE user_id = $1 AND device_id = 'phone-bind-01'`, [userA]);
  const sRev = (await client.query(`SELECT public.check_native_session_device_status($1,$2,$3,NULL) AS r`, [sHash, userA, orgA])).rows[0].r;
  assert.equal(sRev.ok, false);
  assert.equal(sRev.reason, 'session_revoked');

  // 4. TTL cleanup RPC (M4 + extended 20261226010000 keys)
  await client.query(`INSERT INTO public.auth_otp_rate_limits(scope, key_hash, request_count, updated_at) VALUES ('email',$1,1,$2),('email',$3,1,$4)`, [sha('old-rl'), new Date(t0.getTime() - 3 * 3600_000).toISOString(), sha('fresh-rl'), t0.toISOString()]);
  await client.query(`INSERT INTO public.native_endpoint_rate_limits(bucket, key_hash, request_count, updated_at) VALUES ('pairing_init',$1,1,$2),('pairing_init',$3,1,$4)`, [sha('old-nrl'), new Date(t0.getTime() - 3 * 3600_000).toISOString(), sha('fresh-nrl'), t0.toISOString()]);
  await client.query(`INSERT INTO public.watch_approval_nonces(nonce_hash, user_id, organization_id, device_id, action_ref, risk_class, expires_at) VALUES ($1,$2,$3,'tv-ok-001','lead.ack:1','low',$4),($5,$2,$3,'tv-ok-001','lead.ack:2','low',$6)`, [sha('old-n'), userA, orgA, new Date(t0.getTime() - 7200_000).toISOString(), sha('new-n'), new Date(t0.getTime() + 120_000).toISOString()]);
  await client.query(`INSERT INTO public.auth_otps(email, otp_hash, attempts, max_attempts, expires_at) VALUES ('old-otp@p7c.invalid',$1,0,5,$2)`, [goodHash, new Date(t0.getTime() - 7200_000).toISOString()]);
  await client.query(`INSERT INTO public.native_session_device_bindings(session_key_hash, user_id, organization_id, device_id, bound_at, expires_at) VALUES ($1,$2,$3,'phone-bind-01',$4,$5),($6,$2,$3,'phone-bind-01',$4,$7)`, [sha('exp-bind'), userA, orgA, new Date(t0.getTime() - 90000_000).toISOString(), new Date(t0.getTime() - 7200_000).toISOString(), sha('live-bind'), new Date(t0.getTime() + 86400_000).toISOString()]);
  const pruned = (await client.query(`SELECT public.prune_expired_native_phase7_records(3600, 1000, $1::timestamptz) AS r`, [t0.toISOString()])).rows[0].r;
  assert.equal(pruned.ok, true);
  assert.equal(pruned.rateLimitsDeleted, 1);
  assert.equal(pruned.endpointRateLimitsDeleted, 1);
  assert.equal(pruned.watchNoncesDeleted, 1);
  assert.equal(pruned.otpsDeleted, 1);
  assert.equal(pruned.sessionBindingsDeleted, 1);
  assert.equal(typeof pruned.pairingsDeleted, 'number');

  // 5. SQL multi-currency paid revenue aggregation past 1,000 rows (M8)
  await client.query(
    `INSERT INTO public.orders(user_id, organization_id, order_number, customer_name, total_amount, currency, payment_status, status)
     SELECT $1, $2, 'O-'||g, 'Cust', 10.00, 'EUR', 'paid', 'completed' FROM generate_series(1, 1050) g`,
    [userA, orgA]
  );
  await client.query(
    `INSERT INTO public.orders(user_id, organization_id, order_number, customer_name, total_amount, currency, payment_status, status)
     VALUES ($1,$2,'B-1','B',20,'EUR','paid','completed'),($1,$2,'B-2','B',15,'USD','paid','completed')`,
    [userB, orgB]
  );
  const revA = (await client.query(`SELECT public.get_workspace_paid_revenue_summary($1,$2) AS r`, [orgA, userA])).rows[0].r;
  assert.equal(revA.revenueCurrency, 'EUR');
  assert.equal(Number(revA.totalRevenue), 10500, 'Must aggregate past 1,000 PostgREST rows exactly');
  const revB = (await client.query(`SELECT public.get_workspace_paid_revenue_summary($1,$2) AS r`, [orgB, userB])).rows[0].r;
  assert.equal(revB.revenueCurrency, null, 'Mixed currency must return null single currency');
  assert.equal(Number(revB.totalRevenue), 0);
  assert.equal(revB.revenueByCurrency.length, 2);

  // 6. Least-privilege ACLs on all 8 closure RPCs (incl. 20261226010000)
  const rpcs = [
    'public.check_and_record_otp_send(text,text,integer,integer,integer,integer,timestamptz)',
    'public.verify_and_consume_otp(text,text,timestamptz)',
    'public.verify_native_pairing_token(text,timestamptz)',
    'public.prune_expired_native_phase7_records(integer,integer,timestamptz)',
    'public.get_workspace_paid_revenue_summary(uuid,uuid)',
    'public.check_and_record_native_rate_limit(text,text,integer,integer,timestamptz)',
    'public.bind_native_session_device(text,uuid,uuid,text,integer,timestamptz)',
    'public.check_native_session_device_status(text,uuid,uuid,text)',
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
  for (const tbl of ['native_endpoint_rate_limits', 'native_session_device_bindings']) {
    const tp = (await client.query(
      `SELECT has_table_privilege('anon','public.'||$1,'SELECT') AS anon,
              has_table_privilege('authenticated','public.'||$1,'SELECT') AS auth,
              has_table_privilege('service_role','public.'||$1,'SELECT') AS svc`,
      [tbl]
    )).rows[0];
    assert.deepEqual(tp, { anon: false, auth: false, svc: true }, `Table ACL violation on ${tbl}`);
  }

  console.log('PASS: Phase 7 security closure verified on PG17.12 (atomic OTP cap=5, concurrent win=1, scope CHECK, pairing revocations/null-exchange/demotion, durable rate limit & concurrency, session-device binding, TTL pruning 6 keys, >1k revenue SQL, ACLs).');
} finally {
  client.release();
  await db.close();
}
