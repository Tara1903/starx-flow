import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { PGlite } from '@electric-sql/pglite';

// Isolate synthetic route & RLS verification cleanly from production Supabase/AI services
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
delete process.env.SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'placeholder-key';
delete process.env.GEMINI_API_KEY;
delete process.env.NVIDIA_API_KEY;

async function main() {
  let passed = 0;
  let failed = 0;

  async function check(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  âœ“ ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  âœ— ${name}: ${err?.message || err}`);
    }
  }

  console.log('================================================================');
  console.log(' FLAGSHIP PRIORITY 1 & 2 UPGRADE VERIFICATION SUITE');
  console.log('================================================================');

  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const { InboxService } = await import('../src/lib/inbox/inboxService');
  const { TeamService } = await import('../src/lib/team/teamService');
  const { ToolExecutor } = await import('../src/lib/ai/tools/toolExecutor');
  const { ReceptionistJobScheduler } = await import('../src/lib/jobs/receptionistJobScheduler');
  const { DocumentParser } = await import('../src/lib/rag/documentParser');
  const { BusinessProfileService } = await import('../src/lib/ai/businessProfileService');

  const suggestRoute = await import('../src/app/api/conversations/[id]/suggest/route');
  const teamRoute = await import('../src/app/api/team/route');
  const teamAcceptRoute = await import('../src/app/api/team/accept/route');
  const channelConnectRoute = await import('../src/app/api/integrations/channels/connect/route');
  const channelVerifyRoute = await import('../src/app/api/integrations/channels/verify/route');
  const bookingRoute = await import('../src/app/api/booking/[orgId]/route');
  const recoveryRoute = await import('../src/app/api/automation/recovery/route');
  const usageSummaryRoute = await import('../src/app/api/usage/summary/route');
  const settingsRoute = await import('../src/app/api/settings/profile/route');

  const savedGemini = process.env.GEMINI_API_KEY;
  const savedNvidia = process.env.NVIDIA_API_KEY;
  const restoreKeys = () => {
    if (savedGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedGemini;
    if (savedNvidia === undefined) delete process.env.NVIDIA_API_KEY;
    else process.env.NVIDIA_API_KEY = savedNvidia;
  };

  // 1. Live Inbox Dispatch Metadata & AI Copilot
  await check('Inbox AI Copilot enforces 401/403 & generates grounded reply; postMessage returns delivery', async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.NVIDIA_API_KEY;

    const convoId = 'convo-p1-inbox-test';
    const fixtureTime = new Date().toISOString();
    InboxService.seedConversation({
      id: convoId, user_id: 'owner-p1', organization_id: 'org-p1', lead_id: null,
      customer_name: 'Fixture customer', channel: 'Web', status: 'active', unread_count: 0,
      last_message_at: fixtureTime, created_at: fixtureTime, updated_at: fixtureTime, messages: [],
    });
    await InboxService.postMessage({
      conversationId: convoId,
      userId: 'owner-p1',
      organizationId: 'org-p1',
      role: 'user',
      content: 'What is your consultation pricing?',
    });

    try {
      const anon = await suggestRoute.POST(new NextRequest(`http://localhost/api/conversations/${convoId}/suggest`, { method: 'POST' }), {
        params: Promise.resolve({ id: convoId }),
      });
      assert.equal(anon.status, 401);

      setTestStaffSession({ user: { id: 'intruder', email: 'x@test' }, organizationId: 'other-org', role: 'owner' });
      const forbidden = await suggestRoute.POST(new NextRequest(`http://localhost/api/conversations/${convoId}/suggest`, { method: 'POST' }), {
        params: Promise.resolve({ id: convoId }),
      });
      assert.equal(forbidden.status, 403);

      setTestStaffSession({ user: { id: 'owner-p1', email: 'owner@p1.test' }, organizationId: 'org-p1', role: 'owner' });
      const ok = await suggestRoute.POST(
        new NextRequest(`http://localhost/api/conversations/${convoId}/suggest`, { method: 'POST', body: JSON.stringify({}) }),
        { params: Promise.resolve({ id: convoId }) }
      );
      assert.equal(ok.status, 200);
      const body = await ok.json();
      assert.equal(body.success, true);
      assert.ok(typeof body.draft === 'string' && body.draft.length > 0);

      const postRes = await InboxService.postMessage({
        conversationId: convoId,
        userId: 'owner-p1',
        organizationId: 'org-p1',
        role: 'human',
        content: body.draft,
      });
      assert.equal(postRes.isInternal, false);
      assert.ok(postRes.delivery !== undefined);
    } finally {
      setTestStaffSession(null);
      restoreKeys();
    }
  });

  // 2. Team Invitations Lifecycle
  await check('Team Invites API enforces RBAC/Zod, prevents duplicates, validates acceptance & revokes cleanly', async () => {
    TeamService.clearInMemory();
    try {
      const anon = await teamRoute.GET(new NextRequest('http://localhost/api/team'));
      assert.equal(anon.status, 401);

      setTestStaffSession({ user: { id: 'member-1', email: 'm@test' }, organizationId: 'org-team', role: 'agent' });
      const agentPost = await teamRoute.POST(
        new NextRequest('http://localhost/api/team', {
          method: 'POST',
          body: JSON.stringify({ email: 'new@test.io', role: 'member' }),
        })
      );
      assert.equal(agentPost.status, 403);

      setTestStaffSession({ user: { id: 'owner-t', email: 'owner@test.io' }, organizationId: 'org-team', role: 'owner' });
      const badInvite = await teamRoute.POST(
        new NextRequest('http://localhost/api/team', {
          method: 'POST',
          body: JSON.stringify({ email: 'not-an-email' }),
        })
      );
      assert.equal(badInvite.status, 422);

      const okInvite = await teamRoute.POST(
        new NextRequest('http://localhost/api/team', {
          method: 'POST',
          body: JSON.stringify({ email: 'elena@clinic.de', fullName: 'Elena Weber', role: 'admin' }),
        })
      );
      assert.equal(okInvite.status, 201);
      const inviteJson = await okInvite.json();
      assert.ok(inviteJson.token && inviteJson.member.inviteUrl.includes(inviteJson.token));

      const dupInvite = await teamRoute.POST(
        new NextRequest('http://localhost/api/team', {
          method: 'POST',
          body: JSON.stringify({ email: 'elena@clinic.de', role: 'member' }),
        })
      );
      assert.equal(dupInvite.status, 409);

      // Pagination & non-admin hiding of invite token URLs
      setTestStaffSession({ user: { id: 'member-1', email: 'm@test' }, organizationId: 'org-team', role: 'agent' });
      const memberList = await teamRoute.GET(new NextRequest('http://localhost/api/team?page=1&pageSize=10'));
      assert.equal(memberList.status, 200);
      const memberListJson = await memberList.json();
      assert.ok(memberListJson.pagination && memberListJson.pagination.pageSize === 10);
      for (const item of memberListJson.members) {
        assert.equal(item.inviteUrl, undefined);
      }

      // Mismatched email cannot accept invite (403 FORBIDDEN)
      setTestStaffSession({ user: { id: 'wrong-user', email: 'wrong@clinic.de', emailConfirmed: true }, organizationId: 'other', role: 'owner' });
      const wrongAccept = await teamAcceptRoute.POST(
        new NextRequest('http://localhost/api/team/accept', {
          method: 'POST',
          headers: { authorization: 'Bearer test-wrong-token' },
          body: JSON.stringify({ token: inviteJson.token }),
        })
      );
      assert.equal(wrongAccept.status, 403);

      // Matching user accepts invite cleanly, and duplicate accept is rejected (409)
      setTestStaffSession({ user: { id: 'elena-id', email: 'elena@clinic.de', emailConfirmed: true }, organizationId: 'other', role: 'agent' });
      const goodAccept = await teamAcceptRoute.POST(
        new NextRequest('http://localhost/api/team/accept', {
          method: 'POST',
          headers: { authorization: 'Bearer test-elena-token' },
          body: JSON.stringify({ token: inviteJson.token }),
        })
      );
      assert.equal(goodAccept.status, 200);
      const acceptBody = await goodAccept.json();
      assert.equal(acceptBody.role, 'admin');

      const secondAccept = await teamAcceptRoute.POST(
        new NextRequest('http://localhost/api/team/accept', {
          method: 'POST',
          headers: { authorization: 'Bearer test-elena-token' },
          body: JSON.stringify({ token: inviteJson.token }),
        })
      );
      assert.equal(secondAccept.status, 409);

      setTestStaffSession({ user: { id: 'owner-t', email: 'owner@test.io' }, organizationId: 'org-team', role: 'owner' });
      const delRes = await teamRoute.DELETE(
        new NextRequest(`http://localhost/api/team?id=${encodeURIComponent(inviteJson.member.id)}&kind=invite`, {
          method: 'DELETE',
        })
      );
      assert.equal(delRes.status, 200);
    } finally {
      setTestStaffSession(null);
    }
  });

  // 3. Encrypted Channel Onboarding & Health Diagnostics
  await check('Channel Onboarding rejects synthetic WhatsApp ID & verifies webhook health', async () => {
    try {
      const anon = await channelConnectRoute.POST(
        new NextRequest('http://localhost/api/integrations/channels/connect', {
          method: 'POST',
          body: JSON.stringify({ channelKey: 'WhatsApp', credentials: {} }),
        })
      );
      assert.equal(anon.status, 401);

      setTestStaffSession({ user: { id: 'owner-ch', email: 'owner@ch.test' }, organizationId: 'org-ch', role: 'owner' });
      const syntheticReject = await channelConnectRoute.POST(
        new NextRequest('http://localhost/api/integrations/channels/connect', {
          method: 'POST',
          body: JSON.stringify({
            channelKey: 'WhatsApp',
            credentials: { phone_number_id: '1234567890_embedded_flow', access_token: 'EAAG_live_test' },
          }),
        })
      );
      assert.equal(syntheticReject.status, 422);

      const okConnect = await channelConnectRoute.POST(
        new NextRequest('http://localhost/api/integrations/channels/connect', {
          method: 'POST',
          body: JSON.stringify({
            channelKey: 'WhatsApp',
            credentials: { phone_number_id: '104958291038451', access_token: 'EAAG_valid_token_abc' },
          }),
        })
      );
      assert.equal(okConnect.status, 200);

      const verifyRes = await channelVerifyRoute.GET(
        new NextRequest('http://localhost/api/integrations/channels/verify?channel=WhatsApp')
      );
      assert.equal(verifyRes.status, 200);
      const verifyData = await verifyRes.json();
      assert.ok(verifyData.webhookUrl.endsWith('/api/whatsapp/webhook'));

      const badChannelVerify = await channelVerifyRoute.GET(
        new NextRequest('http://localhost/api/integrations/channels/verify?channel=BogusNet')
      );
      assert.equal(badChannelVerify.status, 422);
    } finally {
      setTestStaffSession(null);
    }
  });

  // 4. Public booking, conflict handling and unavailable deposits
  await check('Public booking reserves slots, rejects conflicts and reports no online checkout', async () => {
    ToolExecutor.clearInMemory();
    ReceptionistJobScheduler.clearInMemory();

    const orgBook = 'org-booking-qa';
    const nextThursday = new Date();
    nextThursday.setUTCDate(nextThursday.getUTCDate() + ((4 - nextThursday.getUTCDay() + 7) % 7 || 7));
    const bookingDate = nextThursday.toISOString().slice(0, 10);
    await BusinessProfileService.updateProfile(orgBook, {
      organizationId: orgBook,
      businessName: 'Studio QA Berlin',
      businessType: 'Wellness',
      services: [{ name: 'Facial Session', price: 85, currency: 'EUR', durationMinutes: 60 }],
      openingHours: {
        monday: { open: '09:00', close: '18:00', closed: false },
        thursday: { open: '09:00', close: '18:00', closed: false },
      } as any,
      timezone: 'Europe/Berlin',
      location: 'Berlin',
      faqs: [],
      policies: {},
      isActive: true,
    });

    const getRes = await bookingRoute.GET(new NextRequest(`http://localhost/api/booking/${orgBook}?date=${bookingDate}`), {
      params: Promise.resolve({ orgId: orgBook }),
    });
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.businessName, 'Studio QA Berlin');
    assert.ok(Array.isArray(getBody.availableSlots) && getBody.availableSlots.length > 0);

    const postOk = await bookingRoute.POST(
      new NextRequest(`http://localhost/api/booking/${orgBook}`, {
        method: 'POST',
        headers: { 'Idempotency-Key': 'book-anna-key-1' },
        body: JSON.stringify({
          customerName: 'Anna Klein',
          customerEmail: 'anna@klein.de',
          serviceName: 'Facial Session',
          date: bookingDate,
          startHour: '10:00',
          createDepositLink: true,
        }),
      }),
      { params: Promise.resolve({ orgId: orgBook }) }
    );
    assert.equal(postOk.status, 201);
    const booked = await postOk.json();
    assert.ok(booked.confirmationCode.startsWith('SF-'));
    assert.equal(booked.amountEur, 85);
    assert.equal(booked.paymentLink, null);

    // Same Idempotency-Key + same payload returns cached appointment cleanly
    const postReplay = await bookingRoute.POST(
      new NextRequest(`http://localhost/api/booking/${orgBook}`, {
        method: 'POST',
        headers: { 'Idempotency-Key': 'book-anna-key-1' },
        body: JSON.stringify({
          customerName: 'Anna Klein',
          customerEmail: 'anna@klein.de',
          serviceName: 'Facial Session',
          date: bookingDate,
          startHour: '10:00',
          createDepositLink: true,
        }),
      }),
      { params: Promise.resolve({ orgId: orgBook }) }
    );
    assert.equal(postReplay.status, 200);
    const replayed = await postReplay.json();
    assert.equal(replayed.deduplicated, true);
    assert.equal(replayed.appointmentId, booked.appointmentId);

    // Same Idempotency-Key with DIFFERENT payload fails loudly with 422
    const postIdemMismatch = await bookingRoute.POST(
      new NextRequest(`http://localhost/api/booking/${orgBook}`, {
        method: 'POST',
        headers: { 'Idempotency-Key': 'book-anna-key-1' },
        body: JSON.stringify({
          customerName: 'Different Person',
          customerEmail: 'diff@klein.de',
          serviceName: 'Facial Session',
          date: bookingDate,
          startHour: '11:00',
          createDepositLink: true,
        }),
      }),
      { params: Promise.resolve({ orgId: orgBook }) }
    );
    assert.equal(postIdemMismatch.status, 422);

    // Non-existent calendar date 2026-02-31 rejected at boundary with 422 instead of 500
    const badCalendarRes = await bookingRoute.POST(
      new NextRequest(`http://localhost/api/booking/${orgBook}`, {
        method: 'POST',
        body: JSON.stringify({
          customerName: 'Boundary Check',
          customerEmail: 'b@klein.de',
          serviceName: 'Facial Session',
          date: '2026-02-31',
          startHour: '10:00',
        }),
      }),
      { params: Promise.resolve({ orgId: orgBook }) }
    );
    assert.equal(badCalendarRes.status, 422);

    // Same slot second request conflicts (409)
    const postConflict = await bookingRoute.POST(
      new NextRequest(`http://localhost/api/booking/${orgBook}`, {
        method: 'POST',
        body: JSON.stringify({
          customerName: 'Max Meyer',
          customerEmail: 'max@meyer.de',
          serviceName: 'Facial Session',
          date: bookingDate,
          startHour: '10:00',
        }),
      }),
      { params: Promise.resolve({ orgId: orgBook }) }
    );
    assert.equal(postConflict.status, 409);

    const toolPay = await ToolExecutor.executeTool(
      'createBookingPaymentLink',
      { customerName: 'Julia Becker', serviceName: 'Laser Glow', amountEur: 120 },
      { userId: 'owner-book', organizationId: orgBook, actorType: 'ai_agent' }
    );
    assert.equal(toolPay.success, false);
    assert.match(toolPay.error || '', /unavailable/i);
  });

  // 5. Post-Visit Review Request, No-Show Recovery, SSRF Webhook Check & Usage/Settings
  await check('Reputation reviews, no-show outreach, SSRF webhook check & usage summary work end-to-end', async () => {
    ReceptionistJobScheduler.clearInMemory();
    ToolExecutor.clearInMemory();
    try {
      setTestStaffSession({ user: { id: 'owner-rec', email: 'rec@test.io' }, organizationId: 'org-rec', role: 'owner' });

      const aptRecId = crypto.randomUUID();
      const aptNoShowId = crypto.randomUUID();
      const aptPendingId = crypto.randomUUID();

      ToolExecutor.seedAppointment({
        id: aptRecId,
        user_id: 'owner-rec',
        organization_id: 'org-rec',
        lead_id: null,
        customer_name: 'Lukas Hoffmann',
        customer_phone: '+491712223344',
        customer_email: null,
        service_name: 'Consultation',
        start_time: new Date(Date.now() - 7200000).toISOString(),
        end_time: new Date(Date.now() - 3600000).toISOString(),
        status: 'completed',
        notes: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      ToolExecutor.seedAppointment({
        id: aptNoShowId,
        user_id: 'owner-rec',
        organization_id: 'org-rec',
        lead_id: null,
        customer_name: 'Mia Weber',
        customer_phone: '+491715556677',
        customer_email: null,
        service_name: 'Facial Session',
        start_time: new Date(Date.now() - 7200000).toISOString(),
        end_time: new Date(Date.now() - 3600000).toISOString(),
        status: 'no_show',
        notes: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      ToolExecutor.seedAppointment({
        id: aptPendingId,
        user_id: 'owner-rec',
        organization_id: 'org-rec',
        lead_id: null,
        customer_name: 'Pending Guest',
        customer_phone: '+491710000000',
        customer_email: null,
        service_name: 'Consultation',
        start_time: new Date(Date.now() + 7200000).toISOString(),
        end_time: new Date(Date.now() + 10800000).toISOString(),
        status: 'confirmed',
        notes: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const invalidIdRes = await recoveryRoute.POST(
        new NextRequest('http://localhost/api/automation/recovery', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'review_request',
            appointmentId: 'not-a-uuid',
            customerName: 'Bad ID',
          }),
        })
      );
      assert.equal(invalidIdRes.status, 422);

      const wrongStatusRes = await recoveryRoute.POST(
        new NextRequest('http://localhost/api/automation/recovery', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'review_request',
            appointmentId: aptPendingId,
            customerName: 'Pending Guest',
          }),
        })
      );
      assert.equal(wrongStatusRes.status, 409);

      const revRes = await recoveryRoute.POST(
        new NextRequest('http://localhost/api/automation/recovery', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'review_request',
            appointmentId: aptRecId,
            customerName: 'Lukas Hoffmann',
            customerPhone: '+491712223344',
            serviceName: 'Consultation',
            delayHours: 2,
          }),
        })
      );
      assert.equal(revRes.status, 200);
      const revJson = await revRes.json();
      assert.equal(revJson.result.action, 'review_scheduled');

      const noShowRes = await recoveryRoute.POST(
        new NextRequest('http://localhost/api/automation/recovery', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'noshow_recovery',
            appointmentId: aptNoShowId,
            customerName: 'Mia Weber',
            customerPhone: '+491715556677',
            serviceName: 'Facial Session',
          }),
        })
      );
      assert.equal(noShowRes.status, 200);
      assert.equal((await noShowRes.json()).result.scheduled, true);

      const memJobs = ReceptionistJobScheduler.getInMemoryJobs();
      assert.ok(memJobs.some((j) => j.jobType === 'review_request' && j.targetId === aptRecId));
      assert.ok(memJobs.some((j) => j.jobType === 'lead_followup' && j.targetId === aptNoShowId));

      // SSRF protection on workflow webhook destination
      await assert.rejects(
        () => DocumentParser.assertSafePublicUrl('http://127.0.0.1:8080/internal'),
        /SSRF protection/
      );
      await assert.rejects(
        () => DocumentParser.assertSafePublicUrl('http://169.254.169.254/latest/meta-data'),
        /SSRF protection/
      );

      // Usage summary & extended settings fields
      const usageRes = await usageSummaryRoute.GET(new NextRequest('http://localhost/api/usage/summary'));
      assert.equal(usageRes.status, 200);
      const usageBody = await usageRes.json();
      assert.ok(usageBody.summary.metrics.web_chat_messages);

      const xssReviewReject = await settingsRoute.PUT(
        new NextRequest('http://localhost/api/settings/profile', {
          method: 'PUT',
          body: JSON.stringify({
            googleReviewUrl: 'javascript:alert(1)',
          }),
        })
      );
      assert.equal(xssReviewReject.status, 422);

      const setPut = await settingsRoute.PUT(
        new NextRequest('http://localhost/api/settings/profile', {
          method: 'PUT',
          body: JSON.stringify({
            name: 'Owner Test',
            googleReviewUrl: 'https://g.page/r/starx-demo/review',
            allowedWidgetOrigins: ['clinic.de', 'app.clinic.de'],
          }),
        })
      );
      assert.equal(setPut.status, 200);
      const setJson = await setPut.json();
      assert.deepEqual(setJson.profile.allowedWidgetOrigins, ['clinic.de', 'app.clinic.de']);
    } finally {
      setTestStaffSession(null);
    }
  });

  // 6. PGlite Migration & Cross-Tenant RLS Proof for 20261129000000_flagship_platform_p1_p2.sql
  await check('PGlite applies 20261129000000 migration & isolates team_invitations & booking_payment_links by org', async () => {
    const db = new PGlite();
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      CREATE TABLE IF NOT EXISTS auth.users (id uuid primary key, email text);
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('request.jwt.claims', true)::json->>'sub', '')::uuid;
      $$;
      CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
        SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true)::json->>'role', ''), current_user::text);
      $$;
      CREATE OR REPLACE FUNCTION uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$
        SELECT gen_random_uuid();
      $$;
    `);

    for (const mig of [
      '001_initial_schema.sql',
      '002_production_core_schema.sql',
      '003_commercial_capabilities.sql',
      '004_security_integrity_and_remediation.sql',
      '005_external_integrations_and_sync.sql',
      '006_oauth_states_and_channel_window_persistence.sql',
      '007_phase_4b54_security_hardening.sql',
      '008_workflow_stats_hardening_and_idempotency.sql',
      '009_receptionist_chat_operations.sql',
      '011_demo_requests_and_lead_capture.sql',
      '012_polar_billing_provider_and_idempotency.sql',
      '013_auth_otps.sql',
      '20261122214758_mobile_push_devices.sql',
      '20261122214915_workflow_edit_version.sql',
      '20261126000000_security_hardening_rls_and_rpcs.sql',
      '20261126110000_database_and_backend_hardening.sql',
      '20261128000000_flagship_full_stack_crm.sql',
      '20261128120000_flagship_ai_intelligence.sql',
      '20261129000000_flagship_platform_p1_p2.sql',
    ]) {
      const rawSql = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations', mig), 'utf-8');
      const cleanSql = rawSql.replace(/create\s+extension\s+if\s+not\s+exists\s+[^;]+;/gi, '');
      await db.exec(cleanSql);
    }

    const ownerA = '10000000-0000-4000-8000-000000000111';
    const ownerB = '20000000-0000-4000-8000-000000000222';
    const orgA = '30000000-0000-4000-8000-000000000111';
    const orgB = '40000000-0000-4000-8000-000000000222';

    await db.query('INSERT INTO auth.users (id, email) VALUES ($1, $2), ($3, $4)', [
      ownerA,
      'ownera@p1p2.test',
      ownerB,
      'ownerb@p1p2.test',
    ]);
    await db.query(
      "INSERT INTO public.organizations (id, name, slug) VALUES ($1, 'OrgA', 'org-a'), ($2, 'OrgB', 'org-b')",
      [orgA, orgB]
    );
    await db.query(
      "INSERT INTO public.organization_members (organization_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')",
      [orgA, ownerA, orgB, ownerB]
    );

    await db.query(
      "INSERT INTO public.team_invitations (organization_id, email, role, token) VALUES ($1, 'invite@orga.de', 'member', 'tok-orga-1')",
      [orgA]
    );
    await db.query(
      "INSERT INTO public.booking_payment_links (organization_id, token, customer_name, service_name, amount_eur) VALUES ($1, 'paytok-orga-1', 'Max', 'Facial', 75)",
      [orgA]
    );
    await db.query(
      "INSERT INTO public.receptionist_jobs (organization_id, job_type, target_id, channel, recipient) VALUES ($1, 'review_request', 'apt-1', 'whatsapp', '+49170111')",
      [orgA]
    );
    await db.query(
      "INSERT INTO public.receptionist_jobs (organization_id, job_type, target_id, channel, recipient) VALUES ($1, 'winback_followup', 'lead-1', 'email', 'max@test.de')",
      [orgA]
    );

    await db.exec('GRANT USAGE ON SCHEMA public TO authenticated; GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;');

    const checkCount = async (uid: string, sql: string) => {
      await db.exec('BEGIN');
      await db.exec('SET LOCAL ROLE authenticated');
      await db.query("SELECT set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: uid, role: 'authenticated' }),
      ]);
      const res = await db.query<{ count: string }>(sql);
      await db.exec('COMMIT');
      return Number(res.rows[0]?.count || 0);
    };

    assert.equal(await checkCount(ownerA, 'SELECT count(*) FROM public.team_invitations'), 1);
    assert.equal(await checkCount(ownerB, 'SELECT count(*) FROM public.team_invitations'), 0);
    assert.equal(await checkCount(ownerA, 'SELECT count(*) FROM public.booking_payment_links'), 1);
    assert.equal(await checkCount(ownerB, 'SELECT count(*) FROM public.booking_payment_links'), 0);
  });

  console.log('----------------------------------------------------------------');
  console.log(`FLAGSHIP PRIORITY 1 & 2 RESULTS: ${passed}/${passed + failed} PASSED (${failed} FAILED)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
