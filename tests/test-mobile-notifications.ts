/**
 * StarX-Flow Mobile Push Notifications & Privacy-Safe Payload Verification Suite
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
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
  console.log(' MOBILE PUSH NOTIFICATIONS & PRIVACY SAFETY SUITE');
  console.log('================================================================\n');

  const { formatSafeNotificationPayload } = await import('../src/lib/mobile/pushNotificationService');
  const { allowAndroidAlertRate } = await import('../src/lib/mobile/androidPushDelivery');
  const { verifyAppCheckTokenString } = await import('../src/lib/firebase/appCheckVerifier');
  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const registerRoute = await import('../src/app/api/mobile/v1/notifications/register/route');
  const prefsRoute = await import('../src/app/api/mobile/v1/notifications/preferences/route');
  const feedRoute = await import('../src/app/api/mobile/v1/notifications/feed/route');

  await check('formatSafeNotificationPayload enforces privacy_safe defaults & redacts health/security alerts', () => {
    const safeMsg = formatSafeNotificationPayload({
      eventType: 'inbox_message',
      channel: 'WhatsApp',
      organizationId: 'org-1',
      entityId: 'conv_123',
      customerName: 'Alice Patient',
      previewText: 'Private appointment message body',
    });
    assert.equal(safeMsg.redacted, true);
    assert.equal(safeMsg.channel, 'WhatsApp');
    assert(!safeMsg.title.includes('Alice'));
    assert(!safeMsg.body.includes('Private appointment'));
    assert.equal(safeMsg.deepLinkRoute, 'starxflow://inbox/conv_123');

    const intakeEvenInStandard = formatSafeNotificationPayload({
      eventType: 'intake_submitted',
      previewMode: 'standard',
      organizationId: 'org-1',
      entityId: 'apt_999',
      customerName: 'Alice Patient',
      previewText: 'Allergic to penicillin',
    });
    assert.equal(intakeEvenInStandard.redacted, true);
    assert(!intakeEvenInStandard.title.includes('Alice'));
    assert(!intakeEvenInStandard.body.includes('penicillin'));
    assert.equal(intakeEvenInStandard.deepLinkRoute, 'starxflow://calendar/apt_999');

    const securityAlert = formatSafeNotificationPayload({
      eventType: 'security_alert',
      previewMode: 'standard',
      organizationId: 'org-1',
      entityId: 'org-1',
      customerName: 'Secret Staff Name',
      previewText: 'Bearer secret-token-123',
    });
    assert.equal(securityAlert.redacted, true);
    assert.equal(securityAlert.category, 'security');
    assert(!securityAlert.body.includes('secret-token-123'));

    const fleetAlert = formatSafeNotificationPayload({
      eventType: 'agent_fleet_alert',
      organizationId: 'org-1',
      entityId: 'agent_1',
    });
    assert.equal(fleetAlert.deepLinkRoute, 'starxflow://agents/agent_1');

    const workflowFailure = formatSafeNotificationPayload({
      eventType: 'automation_failure',
      organizationId: 'org-1',
      entityId: 'wf_1',
    });
    assert.equal(workflowFailure.deepLinkRoute, 'starxflow://automation/wf_1');
  });

  await check('App Check verifier handles monitor/enforce modes and bounded rate limiter works', async () => {
    const monitorMissing = await verifyAppCheckTokenString(null, { projectNumber: '123456', mode: 'monitor' });
    assert.equal(monitorMissing.status, 'missing');
    const enforceMissing = await verifyAppCheckTokenString(null, { projectNumber: '123456', mode: 'enforce' });
    assert.equal(enforceMissing.status, 'missing');
    const enforceMalformed = await verifyAppCheckTokenString('bad.jwt', { projectNumber: '123456', mode: 'enforce' });
    assert.equal(enforceMalformed.status, 'invalid');

    const testOrg = 'rate-org-' + Date.now();
    for (let i = 0; i < 4; i++) assert.equal(allowAndroidAlertRate(testOrg, 'unread_inbox_activity'), true);
    assert.equal(allowAndroidAlertRate(testOrg, 'unread_inbox_activity'), false);
  });

  await check('/api/mobile/v1/notifications/register & /preferences fail closed (401/400/422)', async () => {
    setTestStaffSession(null);
    const unauthPost = await registerRoute.POST(
      new NextRequest('http://localhost/api/mobile/v1/notifications/register', {
        method: 'POST',
        body: JSON.stringify({ token: 'fcm-valid-123', platform: 'android' }),
      })
    );
    assert.equal(unauthPost.status, 401);

    const unauthPrefs = await prefsRoute.GET(
      new NextRequest('http://localhost/api/mobile/v1/notifications/preferences')
    );
    assert.equal(unauthPrefs.status, 401);

    setTestStaffSession({
      user: { id: 'non-uuid-test-user', email: 'owner@starx.io' },
      organizationId: '20000000-0000-4000-8000-000000000001',
      role: 'owner',
    });

    const badTokenPost = await registerRoute.POST(
      new NextRequest('http://localhost/api/mobile/v1/notifications/register', {
        method: 'POST',
        body: JSON.stringify({ token: 'device_token_fake', platform: 'android' }),
      })
    );
    assert.equal(badTokenPost.status, 400);

    const badDelete = await registerRoute.DELETE(
      new NextRequest('http://localhost/api/mobile/v1/notifications/register', {
        method: 'DELETE',
        body: JSON.stringify({}),
      })
    );
    assert.equal(badDelete.status, 400);

    const okDelete = await registerRoute.DELETE(
      new NextRequest('http://localhost/api/mobile/v1/notifications/register', {
        method: 'DELETE',
        body: JSON.stringify({ allForUser: true }),
      })
    );
    assert.equal(okDelete.status, 200);

    const badPrefs = await prefsRoute.PATCH(
      new NextRequest('http://localhost/api/mobile/v1/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ previewMode: 'invalid_mode' }),
      })
    );
    assert.equal(badPrefs.status, 422);

    const okPrefs = await prefsRoute.PATCH(
      new NextRequest('http://localhost/api/mobile/v1/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          previewMode: 'privacy_safe',
          notifyHandoffs: true,
          notifyLeads: false,
          notifyAgents: true,
          notifySecurity: true,
        }),
      })
    );
    assert.equal(okPrefs.status, 200);
    const prefsBody = await okPrefs.json();
    assert.equal(prefsBody.preferences.previewMode, 'privacy_safe');
    assert.equal(prefsBody.preferences.notifyLeads, false);
    assert.equal(prefsBody.preferences.notifyAgents, true);

    const feedGet = await feedRoute.GET(
      new NextRequest('http://localhost/api/mobile/v1/notifications/feed')
    );
    assert.equal(feedGet.status, 200);
    const feedJson = await feedGet.json();
    assert.equal(feedJson.success, true);
    assert(Array.isArray(feedJson.items));

    setTestStaffSession(null);
  });

  await check('PGlite migration replay verifies extended mobile_push_devices columns', async () => {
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

    const cols = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_schema='public' and table_name='mobile_push_devices'`
    );
    const names = cols.rows.map((r) => r.column_name);
    assert(names.includes('organization_id'));
    assert(names.includes('preview_mode'));
    assert(names.includes('notify_inbox'));
    assert(names.includes('notify_handoffs'));
    assert(names.includes('notify_bookings'));
    assert(names.includes('notify_leads'));
    assert(names.includes('notify_tasks'));
    assert(names.includes('notify_orders'));
    assert(names.includes('notify_workflows'));
    assert(names.includes('notify_agents'));
    assert(names.includes('notify_security'));
    assert(names.includes('revoked_at'));

    const feedCols = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_schema='public' and table_name='mobile_notification_feed'`
    );
    assert(feedCols.rows.some((r) => r.column_name === 'dedupe_key'));

    const logCols = await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_schema='public' and table_name='mobile_push_delivery_logs'`
    );
    assert(logCols.rows.some((r) => r.column_name === 'delivered_count'));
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
