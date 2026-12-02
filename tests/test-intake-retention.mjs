import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.role() returns text language sql stable as $$ select current_user::text $$;
    create table public.organizations (id uuid primary key);
    create table public.appointments (id uuid primary key);
    create table public.leads (id uuid primary key);
    create function public.auth_user_org_ids() returns setof uuid language sql stable as $$ select null::uuid where false $$;
    create function public.is_org_admin(uuid) returns boolean language sql stable as $$ select false $$;
  `);
  const migrations = new URL('../supabase/migrations/', import.meta.url);
  for (const filename of ['20261201183000_digital_waivers_and_health_intake.sql', '20261202202000_atomic_intake_retention.sql']) {
    await db.exec(await readFile(new URL(filename, migrations), 'utf8'));
  }
  const organizationId = '20850ef4-53a1-4056-adcf-ccc0dc3d1f24';
  const { rows: [template] } = await db.query(`
    with organization as (insert into public.organizations values ($1) returning id)
    insert into public.intake_templates (organization_id, title, slug, version, consent_text)
    select id, 'Fixture', 'fixture', 1, 'Synthetic consent' from organization returning id
  `, [organizationId]);
  for (const [token, date] of [['expired', '2020-01-01'], ['current', '2080-01-01']]) {
    await db.query(`
      with request as (
        insert into public.intake_requests
          (organization_id, template_id, template_version, customer_name, customer_email, token_hash, status, expires_at)
        values ($1, $2, 1, 'Synthetic Guest', 'guest@example.test', $3, 'submitted', now())
        returning id
      )
      insert into public.intake_submissions
        (request_id, organization_id, template_id, template_version, encrypted_responses,
          signature_value, consent_acknowledged, consent_text_snapshot, retain_until)
      select id, $1, $2, 1, 'fixture-ciphertext', 'fixture-signature', true, 'fixture-consent', $4 from request
    `, [organizationId, template.id, token, date]);
  }
  const purge = async () => (await db.query('select public.purge_expired_intake_submissions(100) as count')).rows[0].count;
  await db.exec('alter table public.intake_audit_logs add constraint simulate_audit_failure check (false)');
  await assert.rejects(purge(), /simulate_audit_failure/);
  assert.equal((await db.query('select count(*)::int as count from public.intake_submissions where erased_at is not null')).rows[0].count, 0);
  await db.exec('alter table public.intake_audit_logs drop constraint simulate_audit_failure');
  await db.exec('set role authenticated');
  await assert.rejects(purge(), /permission denied/);
  await db.exec('set role service_role');
  assert.equal(await purge(), 1);
  assert.equal(await purge(), 0);
  await db.exec('reset role');
  const { rows: cleaned } = await db.query(`
    select r.token_hash, r.customer_email, r.status, s.encrypted_responses, s.signature_value, s.consent_text_snapshot
    from public.intake_requests r join public.intake_submissions s on s.request_id = r.id
    order by r.token_hash
  `);
  assert.deepEqual(cleaned, [
    { token_hash: 'current', customer_email: 'guest@example.test', status: 'submitted',
      encrypted_responses: 'fixture-ciphertext', signature_value: 'fixture-signature', consent_text_snapshot: 'fixture-consent' },
    { token_hash: 'expired', customer_email: null, status: 'revoked',
      encrypted_responses: '[ERASED]', signature_value: '[ERASED]', consent_text_snapshot: '[ERASED]' },
  ]);
  assert.deepEqual((await db.query('select action, actor_type from public.intake_audit_logs')).rows,
    [{ action: 'retention_purged', actor_type: 'system' }]);
  console.log('Intake retention fixture passed: expiry, deidentification, audit rollback, permissions and replay.');
} finally {
  await db.close();
}
