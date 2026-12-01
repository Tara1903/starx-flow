/**
 * StarX-Flow Digital Waivers, Health Intake & GDPR Verification Suite
 * Verifies:
 * 1. Token hashing and AES-256-GCM encrypted payload isolation (no raw health text at rest)
 * 2. /api/intake/* and /api/gdpr/* fail-closed RBAC (401/403/400) & legal notice semantics
 * 3. PGlite migration replay for intake_templates, intake_requests, intake_submissions, intake_audit_logs
 * 4. Admin-only RLS enforcement on intake_submissions (agent role & cross-tenant denied)
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { NextRequest } from 'next/server';

async function main() {
  let passed = 0;
  let failed = 0;

  async function check(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  ✗ ${name}: ${err?.message || err}`);
    }
  }

  console.log('================================================================');
  console.log(' DIGITAL WAIVERS, HEALTH INTAKE & GDPR VERIFICATION SUITE');
  console.log('================================================================\n');

  process.env.CREDENTIAL_ENCRYPTION_KEY =
    process.env.CREDENTIAL_ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex');

  const { hashIntakeToken } = await import('../src/lib/intake/intakeService');
  const { CredentialEncryption } = await import('../src/lib/security/encryption');
  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const templatesRoute = await import('../src/app/api/intake/templates/route');
  const requestsRoute = await import('../src/app/api/intake/requests/route');
  const submissionsIdRoute = await import('../src/app/api/intake/submissions/[id]/route');
  const publicTokenRoute = await import('../src/app/api/intake/public/[token]/route');
  const gdprExportRoute = await import('../src/app/api/gdpr/export/route');
  const gdprDeleteRoute = await import('../src/app/api/gdpr/delete/route');

  await check('hashIntakeToken uses SHA-256 and CredentialEncryption protects synthetic health text', () => {
    const rawToken = 'sx-intake-synthetic-token-001';
    const digest = hashIntakeToken(rawToken);
    assert.equal(digest.length, 64);
    assert.notEqual(digest, rawToken);
    assert.equal(hashIntakeToken(` ${rawToken} `), digest);

    const syntheticPayload = JSON.stringify({
      syntheticCondition: 'Synthetic allergy check - peanut sensitivity (test fixture)',
      consentVersion: 1,
    });
    const encrypted = CredentialEncryption.encrypt(syntheticPayload);
    assert(!encrypted.includes('Synthetic allergy check'), 'Plaintext health data leaked in ciphertext');
    const decrypted = CredentialEncryption.decrypt(encrypted);
    assert.deepEqual(decrypted, JSON.parse(syntheticPayload));
  });

  await check('/api/intake/* routes enforce 401 unauthenticated, 403 admin-only, and 400 validation gates', async () => {
    setTestStaffSession(null);

    const unauthTemplates = await templatesRoute.GET(new NextRequest('http://localhost/api/intake/templates'));
    assert.equal(unauthTemplates.status, 401);

    const unauthRequests = await requestsRoute.GET(new NextRequest('http://localhost/api/intake/requests'));
    assert.equal(unauthRequests.status, 401);

    const unauthSubmission = await submissionsIdRoute.GET(
      new NextRequest('http://localhost/api/intake/submissions/30000000-0000-4000-8000-000000000001'),
      { params: Promise.resolve({ id: '30000000-0000-4000-8000-000000000001' }) }
    );
    assert.equal(unauthSubmission.status, 401);

    setTestStaffSession({
      user: { id: '10000000-0000-4000-8000-000000000001', email: 'agent@starx.io' },
      organizationId: '20000000-0000-4000-8000-000000000001',
      role: 'agent',
    });

    const agentCreateTemplate = await templatesRoute.POST(
      new NextRequest('http://localhost/api/intake/templates', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Synthetic Intake',
          category: 'health_intake',
          containsHealthData: true,
          fields: [{ key: 'notes', label: 'Notes', type: 'text', required: true }],
          consentText: 'I consent to synthetic test data intake handling.',
        }),
      })
    );
    assert.equal(agentCreateTemplate.status, 403);

    const agentReadSubmission = await submissionsIdRoute.GET(
      new NextRequest('http://localhost/api/intake/submissions/30000000-0000-4000-8000-000000000001'),
      { params: Promise.resolve({ id: '30000000-0000-4000-8000-000000000001' }) }
    );
    assert.equal(agentReadSubmission.status, 403);

    const agentEraseSubmission = await submissionsIdRoute.DELETE(
      new NextRequest('http://localhost/api/intake/submissions/30000000-0000-4000-8000-000000000001', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ id: '30000000-0000-4000-8000-000000000001' }) }
    );
    assert.equal(agentEraseSubmission.status, 403);

    const missingConsentSubmit = await publicTokenRoute.POST(
      new NextRequest('http://localhost/api/intake/public/test-token', {
        method: 'POST',
        body: JSON.stringify({
          responses: { notes: 'Synthetic test note' },
          consentAcknowledged: false,
          signatureValue: 'Jane Doe',
        }),
      }),
      { params: Promise.resolve({ token: 'test-token' }) }
    );
    assert.equal(missingConsentSubmit.status, 422);

    setTestStaffSession(null);
  });

  await check('/api/gdpr/export and /api/gdpr/delete enforce auth, explicit erasure confirmation & export metadata', async () => {
    setTestStaffSession(null);
    const unauthExport = await gdprExportRoute.GET(new NextRequest('http://localhost/api/gdpr/export'));
    assert.equal(unauthExport.status, 401);

    const unauthDelete = await gdprDeleteRoute.POST(
      new NextRequest('http://localhost/api/gdpr/delete', {
        method: 'POST',
        body: JSON.stringify({ confirmErasure: true }),
      })
    );
    assert.equal(unauthDelete.status, 401);

    setTestStaffSession({
      user: { id: 'non-uuid-local-test-user', email: 'owner@starx.io' },
      organizationId: '20000000-0000-4000-8000-000000000001',
      role: 'owner',
    });

    const badDelete = await gdprDeleteRoute.POST(
      new NextRequest('http://localhost/api/gdpr/delete', {
        method: 'POST',
        body: JSON.stringify({ confirmErasure: false }),
      })
    );
    assert.equal(badDelete.status, 400);

    const exportRes = await gdprExportRoute.GET(new NextRequest('http://localhost/api/gdpr/export'));
    assert.equal(exportRes.status, 200);
    const exportBody = await exportRes.json();
    assert.equal(exportBody.gdpr_compliance, 'EU General Data Protection Regulation (GDPR) Art. 20');
    assert(String(exportBody.legal_notice).includes('does not independently establish legal compliance'));
    assert(Array.isArray(exportBody.consent_logs));
    assert(Array.isArray(exportBody.intake_requests));

    setTestStaffSession(null);
  });

  await check('PGlite replay verifies intake RLS restricts special-category submissions strictly to workspace admins/owners', async () => {
    const db = new PGlite({ extensions: { btree_gist } });
    await db.exec(`
      create extension if not exists btree_gist;
      create schema if not exists auth;
      create schema if not exists cron;
      create schema if not exists net;
      create schema if not exists vault;
      create schema if not exists extensions;
      do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
      do $$ begin create role anon; exception when duplicate_object then null; end $$;
      do $$ begin create role service_role; exception when duplicate_object then null; end $$;
      do $$ begin create role supabase_auth_admin; exception when duplicate_object then null; end $$;
      create table if not exists auth.users (
        id uuid primary key,
        email text,
        raw_user_meta_data jsonb default '{}'::jsonb,
        created_at timestamptz default now()
      );
      create or replace function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      create or replace function auth.role() returns text language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'authenticated');
      $$;
      create or replace function public.uuid_generate_v4() returns uuid language sql volatile as $$
        select gen_random_uuid();
      $$;
      create table if not exists cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
      create or replace function cron.unschedule(job_id bigint) returns boolean language plpgsql as $$
      begin delete from cron.job where jobid = job_id; return true; end $$;
      create or replace function cron.schedule(job_name text, job_schedule text, job_command text) returns bigint language plpgsql as $$
      declare jid bigint; begin
        insert into cron.job (jobname, schedule, command) values (job_name, job_schedule, job_command)
        on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
        returning jobid into jid;
        return jid;
      end $$;
    `);

    const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations');
    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of migrationFiles) {
      let sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      sql = sql.replace(/create\s+extension\s+if\s+not\s+exists\s+[^;]+;/gi, '');
      sql = sql.replace(/\bvector\(\d+\)/gi, 'text');
      await db.exec(sql);
    }

    const ownerId = '11111111-1111-4111-8111-111111111111';
    const agentId = '22222222-2222-4222-8222-222222222222';
    const outsiderId = '33333333-3333-4333-8333-333333333333';
    const orgId = '44444444-4444-4444-8444-444444444444';
    const templateId = '55555555-5555-4555-8555-555555555555';
    const requestId = '66666666-6666-4666-8666-666666666666';
    const submissionId = '77777777-7777-4777-8777-777777777777';

    await db.exec(`
      insert into auth.users (id, email) values
        ('${ownerId}', 'owner@starx.io'),
        ('${agentId}', 'agent@starx.io'),
        ('${outsiderId}', 'outsider@other.io');
      insert into public.organizations (id, name, slug, plan) values
        ('${orgId}', 'Clinic One', 'clinic-one', 'pro');
      insert into public.organization_members (organization_id, user_id, role) values
        ('${orgId}', '${ownerId}', 'owner'),
        ('${orgId}', '${agentId}', 'member');
      insert into public.intake_templates (
        id, organization_id, slug, title, category, version, contains_health_data, fields, consent_text
      ) values (
        '${templateId}', '${orgId}', 'health-intake', 'Pre-Visit Health Intake', 'health_intake', 1, true, '[]'::jsonb, 'Synthetic consent notice for testing.'
      );
      insert into public.intake_requests (
        id, organization_id, template_id, template_version, customer_name, token_hash, status, expires_at
      ) values (
        '${requestId}', '${orgId}', '${templateId}', 1, 'Synthetic Patient', '${hashIntakeToken('tok-1')}', 'submitted', now() + interval '1 day'
      );
      insert into public.intake_submissions (
        id, organization_id, request_id, template_id, template_version, encrypted_responses,
        consent_acknowledged, consent_text_snapshot, signature_type, signature_value, contains_health_data, retain_until
      ) values (
        '${submissionId}', '${orgId}', '${requestId}', '${templateId}', 1, 'enc:v1:synthetic-ciphertext',
        true, 'Synthetic consent notice for testing.', 'typed_attestation', 'Synthetic Patient', true, now() + interval '365 days'
      );
    `);

    // Grant table privileges to authenticated role for RLS simulation in PGlite
    await db.exec(`grant usage on schema public to authenticated; grant select on public.intake_submissions, public.organization_members to authenticated;`);

    await db.exec(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', '${agentId}', true);`);
    const agentRows = await db.query<{ id: string }>(`select id from public.intake_submissions`);
    await db.exec(`commit;`);
    assert.equal(agentRows.rows.length, 0, 'Standard member role must NOT read encrypted health intake submissions');

    await db.exec(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', '${outsiderId}', true);`);
    const outsiderRows = await db.query<{ id: string }>(`select id from public.intake_submissions`);
    await db.exec(`commit;`);
    assert.equal(outsiderRows.rows.length, 0, 'Cross-tenant user must NOT read encrypted health intake submissions');

    await db.exec(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', '${ownerId}', true);`);
    const ownerRows = await db.query<{ id: string }>(`select id from public.intake_submissions`);
    await db.exec(`commit;`);
    assert.equal(ownerRows.rows.length, 1, 'Workspace owner/admin must be able to read workspace intake submissions');

    await db.close();
  });

  console.log('\n================================================================');
  console.log(` RESULT: ${passed} passed, ${failed} failed`);
  console.log('================================================================');
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
