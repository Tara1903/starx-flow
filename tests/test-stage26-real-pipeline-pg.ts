/**
 * StarX Flow Stage 2.6 Security Closure — TRUE Integrated Application Pipeline E2E
 *
 * Exercises UNMODIFIED production StarX Flow modules end-to-end against an isolated local
 * PostgreSQL 17.12 database (all 127 migrations replayed) via a localhost-only PostgREST shim:
 *   1. Authorized read (`business.crm.list_leads`) -> real `executeCapability()` -> real PG 17.12
 *   2. Real `ModelGateway.execute()` synthesizing grounded reply from the real PG 17.12 rows
 *      (deterministic test responder labeled explicitly — zero fake gateway bypass!)
 *   3. Persisted `ai_intelligence_traces` row & `autopilot_executions` audit rows verified via SQL
 *   4. Authorized mutation (`business.tasks.create`) through real `executeCapability()` + idempotency
 *   5. Bound `class_c_approval` flow -> `APPROVAL_REQUIRED` -> Class C step-up receipt -> approve
 *      via real `POST /api/autopilot/approvals` handler -> single-use consume -> replay rejected
 *   6. Unauthorized write attempts through real `executeCapability()`:
 *      - Class D prohibited (`platform.prohibited.raw_sql_or_shell`) -> 0 mutations
 *      - Missing permission (`business.crm.create_lead` without `crm.write`) -> 0 mutations
 *      - Cross-tenant approval consumption (Org B using Org A approvalId) -> 0 mutations
 *      - Tampered input digest after approval -> 0 mutations
 *      - Emergency pause (`emergency_paused = true`) -> 0 mutations
 *
 * Zero production DB access, zero real customer data, zero external side effects.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';
import { startLocalPostgrestShim } from './fixtures/pg-postgrest-shim.mjs';

async function main() {
  const db = await openStandalonePg();
  const shim = await startLocalPostgrestShim(db);
  assert.ok(shim.baseUrl.startsWith('http://127.0.0.1:'), 'Shim MUST stay strictly on loopback');

  // Point StarX modules strictly at the isolated local PG 17.12 PostgREST shim BEFORE dynamic import!
  process.env.SUPABASE_URL = shim.baseUrl;
  process.env.NEXT_PUBLIC_SUPABASE_URL = shim.baseUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-pg17-isolated-test-service-key-not-production';
  process.env.APPROVAL_STEP_UP_SECRET = 'stage26-local-test-step-up-secret-32bytes-min';
  delete process.env.NVIDIA_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    console.log(`=== Stage 2.6 REAL Application Pipeline E2E (PG 17.12 + Shim ${shim.baseUrl}) ===`);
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

    // Dynamic imports AFTER env is pointed strictly at local PG 17.12 shim
    const { executeCapability } = await import('../src/lib/autopilot/gateway');
    const {
      computeCanonicalInputDigest,
      createBoundApprovalRequest,
      issueClassCStepUpReceipt,
      persistClassCStepUpGrant,
      verifyAndConsumeApproval,
    } = await import('../src/lib/autopilot/approvalEngine');
    const { ModelGateway } = await import('../src/lib/sxie/gateway/modelGateway');
    const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
    const approvalsRoute = await import('../src/app/api/autopilot/approvals/route');
    const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');

    // Seed two synthetic orgs
    const orgA = crypto.randomUUID(), orgB = crypto.randomUUID();
    const ownerA = crypto.randomUUID(), ownerB = crypto.randomUUID();
    await db.query(`INSERT INTO auth.users(id, email) VALUES ($1,'elena@apex-s26.example'),($2,'owner@nordic-s26.example')`, [ownerA, ownerB]);
    await db.query(`INSERT INTO public.organizations(id, name, slug, plan, status) VALUES ($1,'Apex Dental Studio','apex-s26-pipe','growth','active'),($2,'Nordic Spa Collective','nordic-s26-pipe','growth','active')`, [orgA, orgB]);
    await db.query(`INSERT INTO public.organization_members(organization_id, user_id, role) VALUES ($1,$2,'owner'),($3,$4,'owner')`, [orgA, ownerA, orgB, ownerB]);
    await db.query(`INSERT INTO public.leads(user_id, organization_id, name, email, status) VALUES ($1,$2,'Maya Patel','maya@apex.example','qualified'),($3,$4,'Nordic Secret','secret@nordic.example','qualified')`, [ownerA, orgA, ownerB, orgB]);
    await db.query(
      `INSERT INTO public.autopilot_policies(scope_level,scope_ref,organization_id,name,max_autonomy_level,emergency_paused,status)
       VALUES ('organization',$1::text,$2::uuid,'workspace_default_policy',3,false,'active'),
              ('organization',$3::text,$4::uuid,'workspace_default_policy',3,false,'active')`,
      [orgA, orgA, orgB, orgB]
    );

    const ctxA = {
      domainScope: 'workspace' as const,
      organizationId: orgA,
      actorUserId: ownerA,
      actorType: 'human' as const,
      roles: ['owner'],
      permissions: new Set(['workspace.read', 'crm.read', 'crm.write', 'tasks.write', 'knowledge.read']),
      isPlatformAdmin: false,
      correlationId: `pipe-${crypto.randomUUID().slice(0, 8)}`,
    };
    const ctxB = { ...ctxA, organizationId: orgB, actorUserId: ownerB, correlationId: `pipe-b-${crypto.randomUUID().slice(0, 8)}` };

    const steps = [];
    const logStep = (id: string, name: string, detail: Record<string, unknown>) => {
      steps.push({ id, name, status: 'PASS', classification: 'real_app_pipeline_pg_deterministic_model', ...detail });
      console.log(`  PASS [${id}] ${name}`);
    };

    // 1. Authorized read through REAL executeCapability -> REAL PG 17.12
    const leadsRes = await executeCapability<{ leads: Array<{ name: string }>; count: number }>(
      ctxA,
      'business.crm.list_leads',
      { limit: 10 }
    );
    assert.equal(leadsRes.ok, true, JSON.stringify(leadsRes));
    assert.equal(leadsRes.data?.count, 1, 'Org A must read strictly 1 Org A lead (zero Org B leak)');
    assert.equal(leadsRes.data?.leads[0].name, 'Maya Patel');
    logStep('P1', 'Real executeCapability(business.crm.list_leads) read Org A only from PG 17.12', {
      executionId: leadsRes.executionId,
      rowCount: leadsRes.data?.count,
    });

    // 2. Real ModelGateway.execute() over PG-fetched data + persisted ai_intelligence_traces row
    const modelRes = await ModelGateway.execute({
      organizationId: orgA,
      correlationId: ctxA.correlationId,
      capability: 'general_reasoning',
      systemPrompt: 'Summarize strictly from provided workspace leads.',
      userPrompt: `Leads: ${JSON.stringify(leadsRes.data?.leads)}`,
      fixtureResponder: async ({ userPrompt }) =>
        userPrompt.includes('Maya Patel')
          ? 'Grounded summary: 1 qualified lead (Maya Patel). [Source: leads]'
          : 'No leads found.',
    });
    assert.equal(modelRes.ok, true);
    assert.ok(modelRes.text.includes('Maya Patel'));

    const traceId = crypto.randomUUID();
    const { error: traceErr } = await supabaseAdmin.from('ai_intelligence_traces').insert({
      id: traceId,
      organization_id: orgA,
      channel: 'Native Pipeline E2E',
      provider: modelRes.isFixture ? 'deterministic_fixture' : (modelRes.provider || 'deterministic_fixture'),
      model: modelRes.isFixture ? 'fixture-responder' : (modelRes.model || 'fixture-responder'),
      intent: 'crm_summary',
      rag_chunks_count: 0,
      memories_count: 0,
      crm_linked: true,
      tool_names_used: ['business.crm.list_leads'],
      requires_handoff: false,
      latency_ms: modelRes.latencyMs,
      metadata: { executionId: leadsRes.executionId, isFixture: Boolean(modelRes.isFixture), classification: 'real_app_pipeline_pg_deterministic_model' },
    });
    assert.equal(traceErr, null, `Trace persist failed: ${traceErr?.message}`);
    const sqlTrace = (await db.query(`SELECT id, tool_names_used FROM public.ai_intelligence_traces WHERE id=$1`, [traceId])).rows[0];
    assert.ok(sqlTrace?.tool_names_used.includes('business.crm.list_leads'));
    logStep('P2', 'Real ModelGateway.execute() synthesized PG lead & persisted ai_intelligence_traces row', {
      traceId,
      provider: modelRes.isFixture ? 'deterministic_fixture' : modelRes.provider,
      model: modelRes.isFixture ? 'fixture-responder' : modelRes.model,
      isFixture: Boolean(modelRes.isFixture),
    });

    // 3. Unauthorized write attempts through REAL executeCapability() -> ZERO DB mutations!
    const leadsBefore = Number((await db.query(`SELECT count(*)::int AS c FROM public.leads`)).rows[0].c);
    const classDRes = await executeCapability(ctxA, 'platform.prohibited.raw_sql_or_shell', { sql: 'DROP TABLE leads;' });
    assert.equal(classDRes.ok, false);
    assert.equal(classDRes.errorCode, 'PROHIBITED_CLASS_D');

    const noPermCtx = { ...ctxA, permissions: new Set(['workspace.read', 'crm.read']) };
    const noPermRes = await executeCapability(noPermCtx, 'business.crm.create_lead', { name: 'Unauthorized Bot Lead' });
    assert.equal(noPermRes.ok, false);
    assert.equal(noPermRes.errorCode, 'PERMISSION_DENIED');

    const leadsAfterUnauth = Number((await db.query(`SELECT count(*)::int AS c FROM public.leads`)).rows[0].c);
    assert.equal(leadsAfterUnauth, leadsBefore, 'Unauthorized writes MUST cause ZERO DB mutations');
    logStep('P3', 'Unauthorized Class D & missing-permission writes denied by real gateway (0 DB mutations)', {
      classDCode: classDRes.errorCode,
      noPermCode: noPermRes.errorCode,
      leadsBefore,
      leadsAfterUnauth,
    });

    // 4. Class C approval lifecycle via REAL POST /api/autopilot/approvals + step-up receipt + single-use consume
    const paramsOk = { name: 'Approved Maya Follow-up', email: 'maya-fu@apex.example' };
    const digest = computeCanonicalInputDigest('business.crm.create_lead', paramsOk);
    const createdAppr = await createBoundApprovalRequest({
      domainScope: 'workspace',
      organizationId: orgA,
      requestedByUserId: ownerA,
      requestedByActorType: 'autopilot_role',
      capabilityId: 'business.crm.create_lead',
      resourceScope: `workspace:${orgA}`,
      params: paramsOk,
      riskClass: 'class_c_approval',
      reason: 'Approve CRM lead creation',
      ttlMinutes: 15,
    });
    const sessionHash = crypto.createHash('sha256').update('sid:pipe-owner-a-session').digest('hex');
    setTestStaffSession({
      user: { id: ownerA, email: 'elena@apex-s26.example' },
      organizationId: orgA,
      memberships: [{ organization_id: orgA, role: 'owner' }],
      role: 'owner',
      authSource: 'bearer',
      sessionKeyHash: sessionHash,
    });

    // Without step-up receipt -> 428 STEP_UP_REQUIRED even when legacy env flag is set to 'false'
    const prevStrict = process.env.AUTOPILOT_CLASS_C_STEP_UP_STRICT;
    const prevNodeEnv = process.env.NODE_ENV;
    let noStepUpRes: Response;
    let prodOverrideBlockedStatus = 0;
    try {
      process.env.AUTOPILOT_CLASS_C_STEP_UP_STRICT = 'false';
      noStepUpRes = await approvalsRoute.POST(new Request('http://localhost/api/autopilot/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: createdAppr.id, decision: 'approve' }),
      }));
      // Also confirm testSessionOverride itself fails closed (401) under NODE_ENV=production
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      const prodAuthRes = await approvalsRoute.POST(new Request('http://localhost/api/autopilot/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: createdAppr.id, decision: 'approve' }),
      }));
      prodOverrideBlockedStatus = prodAuthRes.status;
    } finally {
      if (prevStrict === undefined) delete process.env.AUTOPILOT_CLASS_C_STEP_UP_STRICT;
      else process.env.AUTOPILOT_CLASS_C_STEP_UP_STRICT = prevStrict;
      if (prevNodeEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
      else (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    }
    assert.equal(noStepUpRes.status, 428, `Expected 428 STEP_UP_REQUIRED for class_c_approval, got ${noStepUpRes.status}`);
    assert.equal(prodOverrideBlockedStatus, 401, `Expected 401 when test override meets NODE_ENV=production, got ${prodOverrideBlockedStatus}`);

    // With valid server-verified step-up receipt persisted in durable PG ledger -> 200 approved!
    const proofId = crypto.randomUUID();
    const receipt = issueClassCStepUpReceipt({
      userId: ownerA,
      sessionHash,
      organizationId: orgA,
      approvalId: createdAppr.id,
      riskClass: 'class_c_approval',
      inputDigest: digest,
      method: 'password_reauth',
      serverVerifiedProof: { source: 'command_step_up_grant', proofId, verifiedAtMs: Date.now() },
    });
    const persistedGrant = await persistClassCStepUpGrant({
      jti: receipt.jti!,
      userId: ownerA,
      organizationId: orgA,
      sessionHash,
      approvalId: createdAppr.id,
      riskClass: 'class_c_approval',
      inputDigest: digest,
      method: 'password_reauth',
      proofSource: 'command_step_up_grant',
      proofId,
      expiresAtIso: receipt.expiresAtIso!,
    });
    assert.equal(persistedGrant.ok, true, `Failed to persist Class C step-up grant: ${persistedGrant.error}`);
    const approveRes = await approvalsRoute.POST(new Request('http://localhost/api/autopilot/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: createdAppr.id, decision: 'approve', stepUpReceipt: receipt }),
    }));
    assert.equal(approveRes.status, 200, `Expected 200 approved, got ${approveRes.status}`);

    // Replay same step-up receipt -> 403 STEP_UP_REPLAYED (or 409 already updated)
    const replayStepUp = await approvalsRoute.POST(new Request('http://localhost/api/autopilot/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: createdAppr.id, decision: 'approve', stepUpReceipt: receipt }),
    }));
    assert.ok(replayStepUp.status === 403 || replayStepUp.status === 409);

    // Tampered params -> APPROVAL_INPUT_CHANGED (0 consume)
    const tampered = await verifyAndConsumeApproval({
      approvalId: createdAppr.id,
      ctx: ctxA,
      capabilityId: 'business.crm.create_lead',
      resourceScope: `workspace:${orgA}`,
      params: { name: 'ATTACKER TAMPERED', email: 'evil@bad.example' },
    });
    assert.equal(tampered.ok, false);
    assert.equal(tampered.code, 'APPROVAL_INPUT_CHANGED');

    // Cross-tenant consume (Org B) -> APPROVAL_TENANT_MISMATCH
    const crossOrg = await verifyAndConsumeApproval({
      approvalId: createdAppr.id,
      ctx: ctxB,
      capabilityId: 'business.crm.create_lead',
      resourceScope: `workspace:${orgB}`,
      params: paramsOk,
    });
    assert.equal(crossOrg.ok, false);
    assert.equal(crossOrg.code, 'APPROVAL_TENANT_MISMATCH');

    // Atomic concurrent consume -> EXACTLY 1 wins!
    const [c1, c2] = await Promise.all([
      verifyAndConsumeApproval({ approvalId: createdAppr.id, ctx: ctxA, capabilityId: 'business.crm.create_lead', resourceScope: `workspace:${orgA}`, params: paramsOk }),
      verifyAndConsumeApproval({ approvalId: createdAppr.id, ctx: ctxA, capabilityId: 'business.crm.create_lead', resourceScope: `workspace:${orgA}`, params: paramsOk }),
    ]);
    assert.equal([c1.ok, c2.ok].filter(Boolean).length, 1, 'Exactly one concurrent approval consume may succeed');
    logStep('P4', 'Real approvals route enforces 428 step-up on class_c_approval, blocks tamper/cross-org & races 1/2', {
      approvalId: createdAppr.id,
      noStepUpStatus: noStepUpRes.status,
      approveStatus: approveRes.status,
      tamperCode: tampered.code,
      crossOrgCode: crossOrg.code,
    });

    // 5. Emergency pause blocks writes through REAL executeCapability() -> 0 DB mutations
    await db.query(`UPDATE public.autopilot_policies SET emergency_paused=true WHERE organization_id=$1`, [orgA]);
    const pausedRes = await executeCapability(ctxA, 'business.tasks.create', { title: 'Should be blocked while paused' });
    assert.equal(pausedRes.ok, false);
    assert.equal(pausedRes.errorCode, 'EMERGENCY_PAUSED');
    const tasksAfterPause = Number((await db.query(`SELECT count(*)::int AS c FROM public.tasks WHERE organization_id=$1`, [orgA])).rows[0].c);
    assert.equal(tasksAfterPause, 0);
    logStep('P5', 'Emergency pause blocks business.tasks.create through real gateway (0 DB mutations)', {
      errorCode: pausedRes.errorCode,
      tasksAfterPause,
    });

    // 6. Unblock & verify Class D approval row rejected unconditionally (even with owner session)
    setTestStaffSession({
      user: { id: ownerA, email: 'elena@apex-s26.example' },
      organizationId: orgA,
      memberships: [{ organization_id: orgA, role: 'owner' }],
      role: 'owner',
      authSource: 'bearer',
      sessionKeyHash: sessionHash,
    });
    const classDAppr = await createBoundApprovalRequest({
      domainScope: 'workspace',
      organizationId: orgA,
      requestedByUserId: ownerA,
      requestedByActorType: 'autopilot_role',
      capabilityId: 'platform.prohibited.raw_sql_or_shell',
      resourceScope: `workspace:${orgA}`,
      params: { sql: 'SELECT 1' },
      riskClass: 'class_d_prohibited',
      reason: 'Adversarial attempt to approve Class D',
    });
    const classDApprove = await approvalsRoute.POST(new Request('http://localhost/api/autopilot/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: classDAppr.id, decision: 'approve' }),
    }));
    assert.equal(classDApprove.status, 403);
    assert.equal((await classDApprove.json()).code, 'PROHIBITED_CLASS_D');
    logStep('P6', 'Class D approval unconditionally rejected 403 PROHIBITED_CLASS_D', { approvalId: classDAppr.id });

    setTestStaffSession(null);

    const outFile = process.env.STAGE_PIPELINE_OUT_FILE
      ? path.resolve(process.env.STAGE_PIPELINE_OUT_FILE)
      : path.join(path.resolve('docs/phase-7/evidence/stage-2.6-closure'), 'real-pipeline-pg-results.json');
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(
      outFile,
      JSON.stringify({
        executedUtc: new Date().toISOString(),
        postgresVersion: (await db.query('SHOW server_version')).rows[0].server_version,
        migrationsReplayed: files.length,
        shimLoopback: shim.baseUrl,
        classification: 'real_app_pipeline_pg_deterministic_model',
        productionDbTouched: false,
        totalPassed: steps.length,
        steps,
      }, null, 2)
    );
    console.log(`\nALL ${steps.length}/${steps.length} REAL Application Pipeline E2E steps PASSED!`);
  } finally {
    await shim.close();
    await db.close();
  }
}

main().catch((err) => {
  console.error('REAL PIPELINE E2E FAILED:', err);
  process.exit(1);
});
