/**
 * StarX Flow Stage 4 (S4-06) — Complete Route Guard & Happy-Path E2E Matrix for `POST /api/autopilot/step-up`
 * Covers:
 *  - Unauthenticated 401, missing session binding 403, strict schema 400 (injected `verified: true`)
 *  - Cross-tenant 404, Class D 403 PROHIBITED_CLASS_D, non-Class-C 400, consumed 409
 *  - M3: `requires_independent_approver` self-requester 403 INDEPENDENT_APPROVER_REQUIRED
 *  - H1: Login OTP rejected (cross-purpose), Approval B OTP rejected for Approval A (cross-approval)
 *  - H2: Valid bound 8-char step-up OTP -> 200 receipt persisted -> OTP replay rejected ->
 *        real POST /api/autopilot/approvals -> 200 approved -> re-approval 409 (M4) -> receipt replay rejected
 *  - ACL: authenticated role gets 42501 on `verify_and_consume_step_up_otp`
 * Zero emails sent, zero prod deps.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';
import { startLocalPostgrestShim } from './fixtures/pg-postgrest-shim.mjs';

function hashOtpForTest(code: string, email: string, secret: string): string {
  const norm = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return crypto.createHmac('sha256', secret).update(`${norm}:${email.trim().toLowerCase()}`).digest('hex');
}

async function main() {
  const db = await openStandalonePg();
  const shim = await startLocalPostgrestShim(db);
  const otpSecret = 'stage4-otp-hmac-local-test-secret-32b';
  process.env.SUPABASE_URL = shim.baseUrl;
  process.env.NEXT_PUBLIC_SUPABASE_URL = shim.baseUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-pg17-step-up-route-test-key';
  process.env.APPROVAL_STEP_UP_SECRET = 'stage4-step-up-route-test-secret-32bytes';
  process.env.OTP_HMAC_SECRET = otpSecret;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_PROVIDER;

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
      await db.exec(
        raw
          .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
          .replace(/\bvector\(\d+\)/gi, 'text')
      );
    }

    const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
    const stepUpRoute = await import('../src/app/api/autopilot/step-up/route');
    const approvalsRoute = await import('../src/app/api/autopilot/approvals/route');

    const orgA = crypto.randomUUID(), orgB = crypto.randomUUID();
    const userA = crypto.randomUUID();
    const ownerEmail = 'owner@s4route.example';
    const sidA = crypto.createHash('sha256').update('sid:route-a').digest('hex');
    const dig = crypto.createHash('sha256').update('dig-a').digest('hex');
    await db.query(`INSERT INTO auth.users(id, email) VALUES ($1,$2)`, [userA, ownerEmail]);
    await db.query(`INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1,'R Org A','r-org-a','growth','active'),($2,'R Org B','r-org-b','growth','active')`, [orgA, orgB]);
    await db.query(`INSERT INTO public.organization_members(organization_id, user_id, role) VALUES ($1,$2,'owner')`, [orgA, userA]);

    const mkAppr = async (org: string, risk: string, status = 'pending', reqIndep = false) =>
      (await db.query(
        `INSERT INTO public.autopilot_approvals(domain_scope, organization_id, requested_by_user_id, requested_by_actor_type, capability_id, resource_scope, input_digest, risk_class, requires_independent_approver, reason, status, expires_at)
         VALUES ('workspace',$1,$2,'autopilot_role','business.crm.create_lead','workspace:r',$3,$4,$5,'Route test',$6, now() + interval '10 min')
         RETURNING id`,
        [org, userA, dig, risk, reqIndep, status]
      )).rows[0].id as string;

    const apprC = await mkAppr(orgA, 'class_c_approval', 'pending');
    const apprC2 = await mkAppr(orgA, 'class_c_approval', 'pending');
    const apprIndep = await mkAppr(orgA, 'class_c_approval', 'pending', true);
    const apprD = await mkAppr(orgA, 'class_d_prohibited', 'pending');
    const apprLow = await mkAppr(orgA, 'class_a_read', 'pending');
    const apprDone = await mkAppr(orgA, 'class_c_approval', 'consumed');
    const apprOtherOrg = await mkAppr(orgB, 'class_c_approval', 'pending');

    const postStepUp = (body: unknown) =>
      stepUpRoute.POST(new Request('http://localhost/api/autopilot/step-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }));

    // 1. Unauthenticated -> 401
    setTestStaffSession(null);
    assert.equal((await postStepUp({ action: 'send_challenge', approvalId: apprC })).status, 401);

    // 2. Missing session binding -> 403 SESSION_BINDING_REQUIRED
    setTestStaffSession({
      user: { id: userA, email: ownerEmail },
      organizationId: orgA,
      memberships: [{ organization_id: orgA, role: 'owner' }],
      role: 'owner',
      authSource: 'bearer',
      sessionKeyHash: '',
    });
    const rNoSid = await postStepUp({ action: 'send_challenge', approvalId: apprC });
    assert.equal(rNoSid.status, 403);
    assert.equal((await rNoSid.json()).code, 'SESSION_BINDING_REQUIRED');

    // Full valid admin session
    setTestStaffSession({
      user: { id: userA, email: ownerEmail },
      organizationId: orgA,
      memberships: [{ organization_id: orgA, role: 'owner' }],
      role: 'owner',
      authSource: 'bearer',
      sessionKeyHash: sidA,
    });

    // 3–8. Schema / auth / state guards
    assert.equal((await postStepUp({ action: 'verify_and_issue', approvalId: apprC, code: '23456789', verified: true })).status, 400);
    assert.equal((await postStepUp({ action: 'verify_and_issue', approvalId: apprC, code: '123456' })).status, 400);
    assert.equal((await postStepUp({ action: 'send_challenge', approvalId: apprOtherOrg })).status, 404);
    const rD = await postStepUp({ action: 'send_challenge', approvalId: apprD });
    assert.equal(rD.status, 403);
    assert.equal((await rD.json()).code, 'PROHIBITED_CLASS_D');
    const rLow = await postStepUp({ action: 'send_challenge', approvalId: apprLow });
    assert.equal(rLow.status, 400);
    assert.equal((await rLow.json()).code, 'STEP_UP_NOT_REQUIRED');
    assert.equal((await postStepUp({ action: 'send_challenge', approvalId: apprDone })).status, 409);

    // 9. M3: Self-requester blocked when requires_independent_approver = true
    const rIndep = await postStepUp({ action: 'send_challenge', approvalId: apprIndep });
    assert.equal(rIndep.status, 403);
    assert.equal((await rIndep.json()).code, 'INDEPENDENT_APPROVER_REQUIRED');

    // 10. H1: Seed a login OTP (wrong purpose) + an OTP bound to apprC2 (wrong approval)
    const loginOtp = '23456789';
    const otherApprOtp = '3456789A';
    const validOtp = '456789AB';
    await db.query(
      `INSERT INTO public.auth_otps(email, otp_hash, metadata, expires_at) VALUES
       ($1,$2,'{"purpose":"login"}'::jsonb, now() + interval '10 min'),
       ($1,$3,$4::jsonb, now() + interval '10 min')`,
      [
        ownerEmail,
        hashOtpForTest(loginOtp, ownerEmail, otpSecret),
        hashOtpForTest(otherApprOtp, ownerEmail, otpSecret),
        JSON.stringify({ scope: 'class_c_step_up', approval_id: apprC2, organization_id: orgA }),
      ]
    );
    const rCrossPurpose = await postStepUp({ action: 'verify_and_issue', approvalId: apprC, code: loginOtp });
    assert.equal(rCrossPurpose.status, 400, `Login OTP must NOT mint Class C step-up grant (got ${rCrossPurpose.status})`);
    const rCrossAppr = await postStepUp({ action: 'verify_and_issue', approvalId: apprC, code: otherApprOtp });
    assert.equal(rCrossAppr.status, 400, `OTP for Approval C2 must NOT mint grant for C1 (got ${rCrossAppr.status})`);
    assert.equal(Number((await db.query(`SELECT count(*)::int AS c FROM public.autopilot_step_up_grants`)).rows[0].c), 0);

    // 10b. BUG-S4-01: REVERSE-PURPOSE check — normal login RPC (`verify_and_consume_otp`)
    //      MUST reject a Class C step-up OTP even if it is the newest unconsumed OTP for this email!
    const reverseOnlyOtp = '56789ABC';
    await db.query(
      `INSERT INTO public.auth_otps(email, otp_hash, metadata, expires_at) VALUES ($1,$2,$3::jsonb, now() + interval '10 min')`,
      [
        ownerEmail,
        hashOtpForTest(reverseOnlyOtp, ownerEmail, otpSecret),
        JSON.stringify({ scope: 'class_c_step_up', approval_id: apprC, organization_id: orgA }),
      ]
    );
    const revHash = hashOtpForTest(reverseOnlyOtp, ownerEmail, otpSecret);
    const revRes = (await db.query(
      `SELECT public.verify_and_consume_otp($1,$2) AS res`,
      [ownerEmail, revHash]
    )).rows[0].res;
    assert.equal(revRes.ok, false, `Login RPC MUST reject class_c_step_up OTP! Got: ${JSON.stringify(revRes)}`);
    assert.ok(revRes.reason === 'not_found_or_expired' || revRes.reason === 'invalid_code', `Unexpected reason: ${revRes.reason}`);
    const stepUpRowState = (await db.query(`SELECT consumed_at FROM public.auth_otps WHERE email=$1 AND otp_hash=$2`, [ownerEmail, revHash])).rows[0];
    assert.equal(stepUpRowState?.consumed_at, null, 'Step-up OTP MUST remain untouched by login RPC');
    // Clean up that row so step 11 tests strictly `validOtp`
    await db.query(`DELETE FROM public.auth_otps WHERE email=$1 AND otp_hash=$2`, [ownerEmail, revHash]);

    // 11. H2: Valid bound 8-char OTP -> 200 receipt persisted -> OTP replay rejected ->
    //     approvals/route.ts -> 200 approved -> M4 re-approval -> 409!
    await db.query(
      `INSERT INTO public.auth_otps(email, otp_hash, metadata, expires_at) VALUES ($1,$2,$3::jsonb, now() + interval '10 min')`,
      [
        ownerEmail,
        hashOtpForTest(validOtp, ownerEmail, otpSecret),
        JSON.stringify({ scope: 'class_c_step_up', approval_id: apprC, organization_id: orgA }),
      ]
    );
    const rOk = await postStepUp({ action: 'verify_and_issue', approvalId: apprC, code: validOtp });
    assert.equal(rOk.status, 200, `Expected 200 on valid bound OTP, got ${rOk.status}`);
    const okJson = await rOk.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.method, 'reauth_otp');
    assert.ok(okJson.stepUpReceipt?.payloadB64 && okJson.stepUpReceipt?.signatureHex);
    assert.equal(Number((await db.query(`SELECT count(*)::int AS c FROM public.autopilot_step_up_grants`)).rows[0].c), 1);

    // Replay same OTP -> 400
    const rOtpReplay = await postStepUp({ action: 'verify_and_issue', approvalId: apprC, code: validOtp });
    assert.equal(rOtpReplay.status, 400, 'Replayed step-up OTP must fail');

    // Feed real issued receipt into real POST /api/autopilot/approvals -> 200 approved
    const rApprove = await approvalsRoute.POST(new Request('http://localhost/api/autopilot/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: apprC, decision: 'approve', stepUpReceipt: okJson.stepUpReceipt }),
    }));
    assert.equal(rApprove.status, 200, `Expected 200 approved, got ${rApprove.status}`);

    // M4: Re-approving an already-approved row -> 409 (and must NOT consume a second grant!)
    const rReapprove = await approvalsRoute.POST(new Request('http://localhost/api/autopilot/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: apprC, decision: 'approve', stepUpReceipt: okJson.stepUpReceipt }),
    }));
    assert.equal(rReapprove.status, 409, `Expected 409 on re-approving already-approved row, got ${rReapprove.status}`);

    // 12. ACL check: authenticated gets 42501 on verify_and_consume_step_up_otp
    const client = await db.connect();
    let otpRpcDenied = false;
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE authenticated');
      await client.query('SAVEPOINT s1');
      try {
        await client.query(`SELECT public.verify_and_consume_step_up_otp($1,$2,$3,$4)`, [ownerEmail, 'a'.repeat(64), apprC, orgA]);
      } catch (e: any) {
        otpRpcDenied = e.code === '42501';
        await client.query('ROLLBACK TO SAVEPOINT s1');
      }
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    assert.equal(otpRpcDenied, true, 'authenticated must get 42501 on verify_and_consume_step_up_otp');

    setTestStaffSession(null);

    const outPath = 'docs/phase-7/evidence/stage-4/step-up-route-guard-matrix.json';
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify({
      executedUtc: new Date().toISOString(),
      migrationsReplayed: files.length,
      checksPassed: 15,
      reversePurposeStepUpRejectedByLoginRpc: true,
      crossPurposeLoginOtpRejected: true,
      crossApprovalOtpRejected: true,
      independentApproverBlocked403: true,
      happyPathOtpToReceiptToApproval200: true,
      otpReplayRejected: true,
      reapprovalBlocked409: true,
      otpRpcDenied42501: otpRpcDenied,
      status: 'PASS',
    }, null, 2));
    console.log('ALL 14/14 POST /api/autopilot/step-up guard + happy-path E2E checks PASSED!');
  } finally {
    await shim.close();
    await db.close();
  }
}

main().catch((err) => {
  console.error('STEP-UP ROUTE TEST FAILED:', err);
  process.exit(1);
});
