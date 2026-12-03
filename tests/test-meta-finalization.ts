import assert from 'node:assert/strict';
import crypto from 'crypto';
import { NextRequest } from 'next/server';

// Strictly isolate synthetic tests from production Supabase / live Meta keys
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
delete process.env.SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'placeholder-key';
process.env.META_APP_ID = '2498394317357254';
process.env.META_APP_SECRET = 'test-meta-app-secret-for-hmac-only';
process.env.NEXT_PUBLIC_META_APP_ID = '2498394317357254';
process.env.NEXT_PUBLIC_META_CONFIG_ID = '999999999999999';
process.env.META_EMBEDDED_SIGNUP_ENABLED = 'false';
process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED = 'false';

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
  console.log(' META EMBEDDED SIGNUP, DATA DELETION & WEBCHAT CONSENT SUITE');
  console.log('================================================================');

  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const {
    isAllowedMetaOrigin,
    parseEmbeddedSignupMessage,
  } = await import('../src/lib/integrations/whatsapp/embeddedSignupHelpers');
  const embeddedRoute = await import('../src/app/api/integrations/whatsapp/embedded-signup/route');
  const deletionRoute = await import('../src/app/api/meta/data-deletion/route');
  const { base64UrlEncode, parseAndVerifyMetaSignedRequest } = await import('../src/lib/meta/signedRequest');
  const { WebChatAdapter } = await import('../src/lib/ingestion/adapters/webChatAdapter');
  const { AIOrchestrator } = await import('../src/lib/ai/orchestrator');
  const { BusinessProfileService } = await import('../src/lib/ai/businessProfileService');
  const { IdentityResolver } = await import('../src/lib/crm/identityResolver');
  const { WhatsAppCloudProvider } = await import('../src/lib/integrations/whatsapp/whatsappCloudProvider');

  await check('Meta Embedded Signup origin & postMessage parser rejects spoofed origins', () => {
    assert.equal(isAllowedMetaOrigin('https://www.facebook.com'), true);
    assert.equal(isAllowedMetaOrigin('https://web.facebook.com'), true);
    assert.equal(isAllowedMetaOrigin('https://evil.facebook.com.attacker.test'), false);
    assert.equal(isAllowedMetaOrigin('http://www.facebook.com'), false);

    const spoofed = parseEmbeddedSignupMessage('https://evil.test', {
      type: 'WA_EMBEDDED_SIGNUP',
      event: 'FINISH',
      data: { waba_id: '1123185203876500', phone_number_id: '1496185106908509' },
    });
    assert.equal(spoofed, null);

    const validFinish = parseEmbeddedSignupMessage(
      'https://www.facebook.com',
      JSON.stringify({
        type: 'WA_EMBEDDED_SIGNUP',
        event: 'FINISH',
        data: { waba_id: '1123185203876500', phone_number_id: '1496185106908509', business_id: '998877665544' },
      })
    );
    assert.equal(validFinish?.kind, 'finish');
    if (validFinish?.kind === 'finish') {
      assert.equal(validFinish.wabaId, '1123185203876500');
      assert.equal(validFinish.phoneNumberId, '1496185106908509');
    }

    const cancelled = parseEmbeddedSignupMessage('https://web.facebook.com', {
      type: 'WA_EMBEDDED_SIGNUP',
      event: 'CANCEL',
      data: { current_step: 'PHONE_NUMBER_VERIFICATION' },
    });
    assert.equal(cancelled?.kind, 'cancel');
  });

  await check('Embedded Signup enforces feature gate, RBAC, CSRF cookie, state session binding & replay protection', async () => {
    const anon = await embeddedRoute.POST(
      new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', {
        method: 'POST',
        body: JSON.stringify({ code: 'meta_code_1234567890', stateToken: 'a'.repeat(30) }),
      })
    );
    assert.equal(anon.status, 401);

    setTestStaffSession({ user: { id: 'agent-1', email: 'a@test.io' }, organizationId: 'org-emb', role: 'agent' });
    const agentDenied = await embeddedRoute.POST(
      new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', {
        method: 'POST',
        body: JSON.stringify({ code: 'meta_code_1234567890', stateToken: 'a'.repeat(30) }),
      })
    );
    assert.equal(agentDenied.status, 403);

    // Strictly disabled for ordinary workspaces until META_EMBEDDED_SIGNUP_ENABLED=true
    setTestStaffSession({ user: { id: 'owner-1', email: 'o@test.io' }, organizationId: 'org-emb', role: 'owner' });
    const gatedGet = await embeddedRoute.GET(
      new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', { method: 'GET' })
    );
    assert.equal(gatedGet.status, 503);

    process.env.META_EMBEDDED_SIGNUP_ENABLED = 'true';
    process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED = 'true';

    // Issue signed single-use state + HttpOnly CSRF cookie
    const challengeRes = await embeddedRoute.GET(
      new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', { method: 'GET' })
    );
    assert.equal(challengeRes.status, 200);
    const challengeJson = await challengeRes.json();
    const stateToken = challengeJson.stateToken as string;
    const setCookieHeader = challengeRes.headers.get('set-cookie') || '';
    const cookieMatch = setCookieHeader.match(/wa_es_csrf=([^;]+)/);
    assert.ok(stateToken && cookieMatch?.[1], 'GET issued signed stateToken and CSRF cookie');
    const csrfCookieHeader = `wa_es_csrf=${cookieMatch![1]}`;

    // Cross-organization / cross-user replay of stateToken rejected (403)
    setTestStaffSession({ user: { id: 'other-owner', email: 'other@test.io' }, organizationId: 'org-other', role: 'owner' });
    const wrongSessionRes = await embeddedRoute.POST(
      new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', {
        method: 'POST',
        headers: { cookie: csrfCookieHeader },
        body: JSON.stringify({
          code: 'meta_code_1234567890',
          stateToken,
          wabaId: '1123185203876500',
          phoneNumberId: '1496185106908509',
        }),
      })
    );
    assert.equal(wrongSessionRes.status, 403);

    // Restore matching owner, but omit CSRF cookie -> rejected (403)
    setTestStaffSession({ user: { id: 'owner-1', email: 'o@test.io' }, organizationId: 'org-emb', role: 'owner' });
    const missingCsrf = await embeddedRoute.POST(
      new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', {
        method: 'POST',
        body: JSON.stringify({
          code: 'meta_code_1234567890',
          stateToken,
          wabaId: '1123185203876500',
          phoneNumberId: '1496185106908509',
        }),
      })
    );
    assert.equal(missingCsrf.status, 403);

    const badOrigin = await embeddedRoute.POST(
      new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', {
        method: 'POST',
        headers: { cookie: csrfCookieHeader },
        body: JSON.stringify({
          code: 'meta_code_1234567890',
          stateToken,
          wabaId: '1123185203876500',
          phoneNumberId: '1496185106908509',
          eventOrigin: 'https://phishing.example.com',
        }),
      })
    );
    assert.equal(badOrigin.status, 403);

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/oauth/access_token')) {
          return new Response(
            JSON.stringify({ access_token: 'EAA_MOCK_EXCHANGED_TOKEN_123456789', expires_in: 5184000 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/1496185106908509')) {
          return new Response(
            JSON.stringify({
              id: '1496185106908509',
              display_phone_number: '+1 555-157-2697',
              verified_name: 'StarX Flow Test',
              quality_rating: 'GREEN',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/subscribed_apps')) {
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: { message: 'Unexpected URL' } }), { status: 404 });
      }) as typeof fetch;

      const okRes = await embeddedRoute.POST(
        new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', {
          method: 'POST',
          headers: { cookie: csrfCookieHeader },
          body: JSON.stringify({
            code: 'meta_code_1234567890',
            stateToken,
            wabaId: '1123185203876500',
            phoneNumberId: '1496185106908509',
            eventOrigin: 'https://www.facebook.com',
          }),
        })
      );
      assert.equal(okRes.status, 200);
      const okJson = await okRes.json();
      assert.equal(okJson.success, true);
      assert.equal(okJson.wabaSubscribed, true);
      assert.equal(okJson.autonomousAiEnabled, false);
      assert.equal(JSON.stringify(okJson).includes('EAA_MOCK_EXCHANGED_TOKEN_123456789'), false);

      // Replaying the consumed stateToken must be rejected (409 STATE_REPLAYED)
      const replayRes = await embeddedRoute.POST(
        new NextRequest('http://localhost/api/integrations/whatsapp/embedded-signup', {
          method: 'POST',
          headers: { cookie: csrfCookieHeader },
          body: JSON.stringify({
            code: 'meta_code_new_unused_999999',
            stateToken,
            wabaId: '1123185203876500',
            phoneNumberId: '1496185106908509',
          }),
        })
      );
      assert.equal(replayRes.status, 409);
    } finally {
      globalThis.fetch = originalFetch;
      setTestStaffSession(null);
      process.env.META_EMBEDDED_SIGNUP_ENABLED = 'false';
      process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED = 'false';
    }
  });

  await check('Meta Data Deletion Callback verifies signed_request HMAC & serves non-PII status', async () => {
    const secret = process.env.META_APP_SECRET!;
    const badRes = await deletionRoute.POST(
      new NextRequest('http://localhost/api/meta/data-deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'signed_request=invalid.payload',
      })
    );
    assert.equal(badRes.status, 403);

    const payloadJson = JSON.stringify({
      user_id: 'meta_asid_987654321',
      algorithm: 'HMAC-SHA256',
      issued_at: Math.floor(Date.now() / 1000),
    });
    const encodedPayload = base64UrlEncode(payloadJson);
    const sig = crypto.createHmac('sha256', secret).update(encodedPayload).digest();
    const signedRequest = `${base64UrlEncode(sig)}.${encodedPayload}`;

    const verified = parseAndVerifyMetaSignedRequest(signedRequest, secret);
    assert.equal(verified.valid, true);

    const okDel = await deletionRoute.POST(
      new NextRequest('http://localhost/api/meta/data-deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ signed_request: signedRequest }).toString(),
      })
    );
    assert.equal(okDel.status, 200);
    const delJson = await okDel.json();
    assert.ok(delJson.confirmation_code.startsWith('sf_del_'));
    assert.ok(delJson.url.includes(`/api/meta/data-deletion?code=${delJson.confirmation_code}`));

    const statusRes = await deletionRoute.GET(
      new NextRequest(`http://localhost/api/meta/data-deletion?code=${delJson.confirmation_code}`)
    );
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.status, 'completed');
    assert.equal(JSON.stringify(statusJson).includes('meta_asid_987654321'), false);
  });

  await check('Web Chat guest-to-lead lifecycle enforces consent and deduplication safely', async () => {
    const orgWeb = 'org-web-guest-test';
    await BusinessProfileService.updateProfile(orgWeb, {
      organizationId: orgWeb,
      businessName: 'Test Clinic',
      services: [],
      openingHours: {
        monday: { open: '09:00', close: '18:00', closed: false },
        tuesday: { open: '09:00', close: '18:00', closed: false },
        wednesday: { open: '09:00', close: '18:00', closed: false },
        thursday: { open: '09:00', close: '18:00', closed: false },
        friday: { open: '09:00', close: '18:00', closed: false },
        saturday: { closed: true },
        sunday: { closed: true },
      },
      timezone: 'Europe/Berlin',
      faqs: [{ question: 'Opening hours', answer: 'Open 09:00 to 18:00 Mon-Fri.' }],
      policies: { cancellation: '24h notice.' },
      isActive: true,
    });

    const adapter = new WebChatAdapter();
    // Unconsented email supplied on widget payload must NOT capture CRM lead
    const noConsentEvt = await adapter.normalize({
      organizationId: orgWeb,
      message: 'What are your hours?',
      visitorEmail: 'noconsent@example.test',
      consentToContact: false,
    });
    assert.ok(noConsentEvt);
    assert.equal(noConsentEvt.sender.email, null);
    assert.equal((noConsentEvt.metadata as any).voluntaryLeadCapture, undefined);

    const anonRes = await AIOrchestrator.handleInboundMessage({
      userId: 'owner-web',
      organizationId: orgWeb,
      channel: 'Web',
      senderName: 'Website Visitor',
      messageText: 'Hello, what are your hours?',
      metadata: noConsentEvt.metadata,
    });
    assert.ok(anonRes.conversationId);
    assert.equal(anonRes.leadId, '');

    // Consented visitor follow-up capture upgrades guest session to deduplicated CRM lead
    const withConsentEvt = await adapter.normalize({
      organizationId: orgWeb,
      message: 'Please follow up with me by email.',
      visitorName: 'Lukas Meyer',
      visitorEmail: 'lukas.meyer@example.test',
      consentToContact: true,
    });
    assert.ok(withConsentEvt);
    assert.ok((withConsentEvt.metadata as any).voluntaryLeadCapture);

    const leadRes = await AIOrchestrator.handleInboundMessage({
      userId: 'owner-web',
      organizationId: orgWeb,
      channel: 'Web',
      senderName: 'Lukas Meyer',
      messageText: 'Please follow up with me by email.',
      metadata: {
        ...withConsentEvt.metadata,
        sessionId: (noConsentEvt.metadata as any).sessionId,
      },
    });
    assert.equal(leadRes.conversationId, anonRes.conversationId);
    assert.ok(leadRes.leadId);
    const savedLead = IdentityResolver.getLead(leadRes.leadId);
    assert.equal(savedLead?.email, 'lukas.meyer@example.test');
  });

  await check('WhatsApp STOP opt-out blocks outbound text & template until START re-opt-in', async () => {
    WhatsAppCloudProvider.clearInMemoryWindows();
    const orgOpt = 'org-optout-test';
    const phone = '+918360818034';
    await WhatsAppCloudProvider.recordOptOutStatus(orgOpt, phone, true);

    await assert.rejects(
      () =>
        WhatsAppCloudProvider.sendTextMessage({
          organizationId: orgOpt,
          to: phone,
          text: 'Should be blocked',
        }),
      /opted out/i
    );
    await assert.rejects(
      () =>
        WhatsAppCloudProvider.sendTemplateMessage({
          organizationId: orgOpt,
          to: phone,
          templateName: 'hello_world',
        }),
      /opted out/i
    );

    await WhatsAppCloudProvider.recordOptOutStatus(orgOpt, phone, false);
    assert.equal(await WhatsAppCloudProvider.isRecipientOptedOut(orgOpt, phone), false);
  });

  await check('Offline booking & recovery fallbacks strictly refuse to operate in NODE_ENV=production', async () => {
    const reservationMod = await import('../src/lib/booking/appointmentReservation');
    const bookingRouteMod = await import('../src/app/api/booking/[orgId]/route');
    const prevEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    try {
      const replay = await reservationMod.readAppointmentReplay('org-prod-check', { key: 'k', digest: 'd' });
      assert.equal(replay, null);
      const reserve = await reservationMod.reserveAppointment({
        userId: 'user-prod',
        organizationId: 'org-prod',
        customerName: 'Test',
        serviceName: 'Consult',
        startTime: new Date(Date.now() + 3600000).toISOString(),
        endTime: new Date(Date.now() + 7200000).toISOString(),
        status: 'confirmed',
      });
      assert.ok('code' in reserve && reserve.code === 'BOOKING_UNAVAILABLE');

      const getRes = await bookingRouteMod.GET(
        new NextRequest('http://localhost/api/booking/org-booking-qa?date=2026-12-10'),
        { params: Promise.resolve({ orgId: 'org-booking-qa' }) }
      );
      assert.equal(getRes.status, 404);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    }
  });

  await check('subscribeMetaPageToApp & Messenger connect enforce auth, Page subscription, and webhook receipts', async () => {
    const lifecycleMod = await import('../src/lib/meta/credentialLifecycle');
    const messengerConnectMod = await import('../src/app/api/integrations/messenger/connect/route');
    const fbWebhookMod = await import('../src/app/api/integrations/facebook/webhook/route');

    const badSub = await lifecycleMod.subscribeMetaPageToApp({ pageId: 'not-numeric', pageAccessToken: 'tok' });
    assert.equal(badSub.subscribed, false);

    const skippedSub = await lifecycleMod.subscribeMetaPageToApp({
      pageId: '102938475610293',
      pageAccessToken: 'test_simulated_token_1234',
    });
    assert.equal(skippedSub.subscribed, false);

    setTestStaffSession(null);
    const unauthGet = await messengerConnectMod.GET(
      new NextRequest('http://localhost/api/integrations/messenger/connect')
    );
    assert.equal(unauthGet.status, 401);

    setTestStaffSession({ user: { id: 'staff-1', email: 's@test.io' }, organizationId: 'org-msg', role: 'staff' });
    const staffPost = await messengerConnectMod.POST(
      new NextRequest('http://localhost/api/integrations/messenger/connect', {
        method: 'POST',
        body: JSON.stringify({ pageId: '102938475610293', pageAccessToken: 'EAA_MOCK_FB_PAGE_TOKEN_123456' }),
      })
    );
    assert.equal(staffPost.status, 403);

    setTestStaffSession({ user: { id: 'admin-1', email: 'a@test.io' }, organizationId: 'org-msg', role: 'admin' });
    const badPost = await messengerConnectMod.POST(
      new NextRequest('http://localhost/api/integrations/messenger/connect', {
        method: 'POST',
        body: JSON.stringify({ pageId: '' }),
      })
    );
    assert.equal(badPost.status, 400);

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/102938475610293/subscribed_apps')) {
          return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: { message: 'Unexpected URL' } }), { status: 404 });
      }) as typeof fetch;

      const okPost = await messengerConnectMod.POST(
        new NextRequest('http://localhost/api/integrations/messenger/connect', {
          method: 'POST',
          body: JSON.stringify({
            pageId: '102938475610293',
            pageAccessToken: 'EAA_MOCK_FB_PAGE_TOKEN_123456',
            pageName: 'StarX Flow Official',
          }),
        })
      );
      assert.equal(okPost.status, 200);
      const okJson = await okPost.json();
      assert.equal(okJson.success, true);
      assert.equal(okJson.pageSubscribed, true);
    } finally {
      globalThis.fetch = originalFetch;
      setTestStaffSession(null);
    }

    const secret = process.env.META_APP_SECRET!;
    const deliveryPayload = JSON.stringify({
      object: 'page',
      entry: [
        {
          id: '102938475610293',
          time: Date.now(),
          messaging: [
            {
              sender: { id: 'psid_999' },
              recipient: { id: '102938475610293' },
              delivery: { mids: ['m_delivery_1'], watermark: Date.now() },
            },
          ],
        },
      ],
    });
    const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(deliveryPayload).digest('hex');
    const webhookRes = await fbWebhookMod.POST(
      new NextRequest('http://localhost/api/integrations/facebook/webhook', {
        method: 'POST',
        headers: { 'x-hub-signature-256': sig },
        body: deliveryPayload,
      })
    );
    assert.equal(webhookRes.status, 200);
    const webhookJson = await webhookRes.json();
    assert.equal(webhookJson.ok, true);
  });

  await check('Reconciled Meta scopes include pages_read_engagement on Messenger while isolating WhatsApp', async () => {
    const lifecycleMod = await import('../src/lib/meta/credentialLifecycle');
    assert.deepEqual(lifecycleMod.getMinimumMetaScopes('messenger'), [
      'pages_show_list',
      'pages_messaging',
      'pages_manage_metadata',
      'pages_read_engagement',
    ]);
    assert.deepEqual(lifecycleMod.getMinimumMetaScopes('whatsapp'), [
      'whatsapp_business_management',
      'whatsapp_business_messaging',
    ]);
  });

  await check('Explicit Messenger Page selection prevents auto-connect, enforces tenant isolation & loads Page engagement', async () => {
    const selectionMod = await import('../src/lib/meta/messengerPageSelection');
    const selectRoute = await import('../src/app/api/integrations/messenger/select-page/route');

    const bundleCookie = selectionMod.encryptMessengerPageSelection({
      userId: 'admin-page-1',
      organizationId: 'org-page-1',
      pages: [
        {
          pageId: '1010101010',
          pageName: 'First Page',
          category: 'Software',
          hasInstagram: false,
          tasks: ['MESSAGING'],
          pageAccessToken: 'EAA_SECRET_FIRST_PAGE_TOKEN_111111',
        },
        {
          pageId: '2020202020',
          pageName: 'Second Test Page',
          category: 'Product/Service',
          hasInstagram: true,
          tasks: ['MESSAGING', 'MANAGE'],
          pageAccessToken: 'EAA_SECRET_SECOND_PAGE_TOKEN_222222',
        },
      ],
    });

    assert.equal(
      selectionMod.decryptMessengerPageSelection(bundleCookie, {
        userId: 'admin-page-1',
        organizationId: 'org-other',
      }),
      null
    );

    setTestStaffSession({ user: { id: 'admin-page-1', email: 'p@test.io' }, organizationId: 'org-page-1', role: 'admin' });
    const getChoices = await selectRoute.GET(
      new NextRequest('http://localhost/api/integrations/messenger/select-page', {
        headers: { cookie: `${selectionMod.MESSENGER_PAGE_SELECTION_COOKIE}=${encodeURIComponent(bundleCookie)}` },
      })
    );
    assert.equal(getChoices.status, 200);
    const getChoicesJson = await getChoices.json();
    assert.equal(getChoicesJson.hasSelection, true);
    assert.equal(getChoicesJson.pages.length, 2);
    assert.equal(JSON.stringify(getChoicesJson).includes('EAA_SECRET_'), false);

    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/2020202020?fields=')) {
          return new Response(
            JSON.stringify({ id: '2020202020', name: 'Second Test Page', followers_count: 120, fan_count: 118 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/2020202020/posts')) {
          return new Response(
            JSON.stringify({ data: [{ id: 'post_1', message: 'Welcome post', created_time: '2026-12-01T10:00:00Z' }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('/2020202020/subscribed_apps')) {
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
        return new Response(JSON.stringify({ error: { message: 'Unexpected URL' } }), { status: 404 });
      }) as typeof fetch;

      const selectRes = await selectRoute.POST(
        new NextRequest('http://localhost/api/integrations/messenger/select-page', {
          method: 'POST',
          headers: { cookie: `${selectionMod.MESSENGER_PAGE_SELECTION_COOKIE}=${encodeURIComponent(bundleCookie)}` },
          body: JSON.stringify({ pageId: '2020202020' }),
        })
      );
      assert.equal(selectRes.status, 200);
      const selectJson = await selectRes.json();
      assert.equal(selectJson.pageId, '2020202020');
      assert.equal(selectJson.pageName, 'Second Test Page');
      assert.equal(selectJson.pageSubscribed, true);
      assert.equal(selectJson.pageEngagement?.followersCount, 120);
      assert.equal(selectJson.pageEngagement?.recentPosts?.length, 1);
      assert.equal(JSON.stringify(selectJson).includes('EAA_SECRET_SECOND_PAGE_TOKEN_222222'), false);
    } finally {
      globalThis.fetch = originalFetch;
      setTestStaffSession(null);
    }
  });

  await check('HUMAN_AGENT 7-day extended support strictly blocks AI/automated replies & enforces <=7d window', async () => {
    const { FacebookMessengerAdapter } = await import('../src/lib/ingestion/adapters/facebookMessengerAdapter');
    const { InstagramAdapter } = await import('../src/lib/integrations/instagram/instagramAdapter');
    const { OutboundDispatcher } = await import('../src/lib/inbox/outboundDispatcher');

    FacebookMessengerAdapter.clearSimulated();
    InstagramAdapter.clearSimulated();
    FacebookMessengerAdapter.registerConnectedPage({
      organizationId: 'org-ha-1',
      pageId: 'page_ha_1',
      pageAccessToken: 'EAA_MOCK_MESSENGER_HA_TOKEN_123456',
    });
    InstagramAdapter.registerConnectedAccount({
      organizationId: 'org-ha-1',
      accountIdentifier: 'ig_ha_1',
      pageAccessToken: 'EAA_MOCK_INSTAGRAM_HA_TOKEN_123456',
    });

    const twoDaysAgoMs = Date.now() - 48 * 60 * 60 * 1000;
    await FacebookMessengerAdapter.recordCustomerInteraction('org-ha-1', 'psid_ha_48h', twoDaysAgoMs);
    await InstagramAdapter.recordCustomerInteraction('org-ha-1', 'igsid_ha_48h', twoDaysAgoMs);

    const fbAdapter = new FacebookMessengerAdapter();
    const igAdapter = new InstagramAdapter();
    const fbStatus = await fbAdapter.getWindowStatus('org-ha-1', 'psid_ha_48h');
    const igStatus = await igAdapter.getWindowStatus('org-ha-1', 'igsid_ha_48h');
    assert.equal(fbStatus.isOpen, false);
    assert.equal(fbStatus.humanAgentEligible, true);
    assert.equal(igStatus.isOpen, false);
    assert.equal(igStatus.humanAgentEligible, true);

    // Automated AI replies MUST NEVER use HUMAN_AGENT at adapter or dispatcher layer
    await assert.rejects(
      () =>
        fbAdapter.sendMessage({
          organizationId: 'org-ha-1',
          recipientPsid: 'psid_ha_48h',
          text: 'AI automated ping',
          messageTag: 'HUMAN_AGENT',
          actorRole: 'ai',
        }),
      /SECURITY VIOLATION/i
    );
    await assert.rejects(
      () =>
        igAdapter.sendMessage({
          organizationId: 'org-ha-1',
          recipientIgsid: 'igsid_ha_48h',
          text: 'AI automated ping',
          messageTag: 'HUMAN_AGENT',
          actorRole: 'ai',
        }),
      /SECURITY VIOLATION/i
    );
    const aiDispatchRes = await OutboundDispatcher.dispatch({
      organizationId: 'org-ha-1',
      conversationId: 'conv-ha-1',
      channel: 'Messenger',
      recipient: 'psid_ha_48h',
      text: 'Blocked automated HUMAN_AGENT',
      messageTag: 'HUMAN_AGENT',
      actorRole: 'ai',
      scheduleRetry: true,
    });
    assert.equal(aiDispatchRes.success, false);
    assert.equal(aiDispatchRes.delivered, false);
    assert.equal(aiDispatchRes.queuedForRetry, undefined);
    assert.match(aiDispatchRes.error || '', /SECURITY VIOLATION/i);

    const originalFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    try {
      globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.body) capturedBodies.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ message_id: 'mid_ha_ok_1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      const fbOk = await fbAdapter.sendMessage({
        organizationId: 'org-ha-1',
        recipientPsid: 'psid_ha_48h',
        text: 'Human operator follow-up',
        messageTag: 'HUMAN_AGENT',
        actorRole: 'human',
        requireProvider: true,
      });
      assert.equal(fbOk.success, true);
      assert.equal(fbOk.messageTag, 'HUMAN_AGENT');

      const igOk = await igAdapter.sendMessage({
        organizationId: 'org-ha-1',
        recipientIgsid: 'igsid_ha_48h',
        text: 'Human operator IG follow-up',
        messageTag: 'HUMAN_AGENT',
        actorRole: 'human',
        requireProvider: true,
      });
      assert.equal(igOk.success, true);
      assert.equal(igOk.messageTag, 'HUMAN_AGENT');
      assert.equal(capturedBodies.length, 2);
      assert.equal(capturedBodies[0].messaging_type, 'MESSAGE_TAG');
      assert.equal(capturedBodies[0].tag, 'HUMAN_AGENT');
      assert.equal(capturedBodies[1].messaging_type, 'MESSAGE_TAG');
      assert.equal(capturedBodies[1].tag, 'HUMAN_AGENT');
    } finally {
      globalThis.fetch = originalFetch;
    }

    // Expired (> 7 days) must fail even for human staff
    const eightDaysAgoMs = Date.now() - 8 * 24 * 60 * 60 * 1000;
    await FacebookMessengerAdapter.recordCustomerInteraction('org-ha-1', 'psid_ha_8d', eightDaysAgoMs);
    await assert.rejects(
      () =>
        fbAdapter.sendMessage({
          organizationId: 'org-ha-1',
          recipientPsid: 'psid_ha_8d',
          text: 'Too late',
          messageTag: 'HUMAN_AGENT',
          actorRole: 'human',
        }),
      /7-day HUMAN_AGENT/i
    );

    // Inbound Messenger normalization never substitutes organizationId into userId when userId is absent
    const withoutUserPageId = 'page_no_uid_999';
    FacebookMessengerAdapter.registerConnectedPage({
      organizationId: 'org-no-uid',
      pageId: withoutUserPageId,
      pageAccessToken: 'EAA_MOCK_NO_UID_TOKEN',
    });
    const evNoUid = await fbAdapter.normalize({
      object: 'page',
      entry: [
        {
          id: withoutUserPageId,
          messaging: [
            {
              sender: { id: 'psid_sender_1' },
              recipient: { id: withoutUserPageId },
              timestamp: Date.now(),
              message: { mid: 'mid_no_uid_1', text: 'Hello without cached user' },
            },
          ],
        },
      ],
    });
    assert.equal(evNoUid?.organizationId, 'org-no-uid');
    assert.equal(evNoUid?.userId, null);

    const withUserPageId = 'page_with_uid_888';
    FacebookMessengerAdapter.registerConnectedPage({
      organizationId: 'org-with-uid',
      userId: 'user-owner-123',
      pageId: withUserPageId,
      pageAccessToken: 'EAA_MOCK_WITH_UID_TOKEN',
    });
    const evWithUid = await fbAdapter.normalize({
      object: 'page',
      entry: [
        {
          id: withUserPageId,
          messaging: [
            {
              sender: { id: 'psid_sender_2' },
              recipient: { id: withUserPageId },
              timestamp: Date.now(),
              message: { mid: 'mid_with_uid_1', text: 'Hello with cached user' },
            },
          ],
        },
      ],
    });
    assert.equal(evWithUid?.organizationId, 'org-with-uid');
    assert.equal(evWithUid?.userId, 'user-owner-123');

    const { normalizeMetaRecipientId } = await import('../src/lib/meta/windowStatus');
    assert.equal(normalizeMetaRecipientId('Messenger', '@fb_29122064524088814'), '29122064524088814');
    assert.equal(normalizeMetaRecipientId('instagram', '@ig_17841400000000001'), '17841400000000001');
    assert.equal(normalizeMetaRecipientId('Messenger', '29122064524088814'), '29122064524088814');
  });

  await check('Explicit WhatsApp WABA selection prevents auto-connect and enforces tenant & RBAC isolation', async () => {
    const wabaMod = await import('../src/lib/meta/whatsappWabaSelection');
    const selectWabaRoute = await import('../src/app/api/integrations/whatsapp/select-waba/route');

    const encrypted = wabaMod.encryptWhatsappWabaSelection({
      userId: 'wa-admin-1',
      organizationId: 'org-wa-sel-1',
      wabas: [
        {
          wabaId: '1546390190651365',
          wabaName: 'Prod WABA',
          phoneNumberId: '1447585225109702',
          displayPhoneNumber: '+91 90985 44899',
          accessToken: 'EAA_PROD_WA_SECRET',
        },
        {
          wabaId: '1123185203876500',
          wabaName: 'Test Messaging Account',
          phoneNumberId: '1496185106908509',
          displayPhoneNumber: '+1 555-157-2697',
          accessToken: 'EAA_TEST_WA_SECRET',
        },
      ],
    });

    setTestStaffSession({ user: { id: 'wa-admin-1', email: 'wa@test.io' }, organizationId: 'org-wa-sel-1', role: 'agent' });
    const deniedAgent = await selectWabaRoute.GET(
      new NextRequest('http://localhost/api/integrations/whatsapp/select-waba', {
        headers: { cookie: `${wabaMod.WHATSAPP_WABA_SELECTION_COOKIE}=${encrypted}` },
      })
    );
    assert.equal(deniedAgent.status, 403);

    setTestStaffSession({ user: { id: 'wa-other', email: 'o@test.io' }, organizationId: 'org-wa-other', role: 'owner' });
    const replayGet = await selectWabaRoute.GET(
      new NextRequest('http://localhost/api/integrations/whatsapp/select-waba', {
        headers: { cookie: `${wabaMod.WHATSAPP_WABA_SELECTION_COOKIE}=${encrypted}` },
      })
    );
    const replayJson = await replayGet.json();
    assert.equal(replayJson.hasSelection, false);

    setTestStaffSession({ user: { id: 'wa-admin-1', email: 'wa@test.io' }, organizationId: 'org-wa-sel-1', role: 'owner' });
    const okGet = await selectWabaRoute.GET(
      new NextRequest('http://localhost/api/integrations/whatsapp/select-waba', {
        headers: { cookie: `${wabaMod.WHATSAPP_WABA_SELECTION_COOKIE}=${encrypted}` },
      })
    );
    const okGetJson = await okGet.json();
    assert.equal(okGetJson.hasSelection, true);
    assert.equal(okGetJson.wabas.length, 2);
    assert.equal('accessToken' in okGetJson.wabas[1], false);

    const unauthorizedWaba = await selectWabaRoute.POST(
      new NextRequest('http://localhost/api/integrations/whatsapp/select-waba', {
        method: 'POST',
        headers: { cookie: `${wabaMod.WHATSAPP_WABA_SELECTION_COOKIE}=${encrypted}` },
        body: JSON.stringify({ wabaId: '999999999999', phoneNumberId: '888888888888' }),
      })
    );
    assert.equal(unauthorizedWaba.status, 403);

    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;
      const selectOk = await selectWabaRoute.POST(
        new NextRequest('http://localhost/api/integrations/whatsapp/select-waba', {
          method: 'POST',
          headers: { cookie: `${wabaMod.WHATSAPP_WABA_SELECTION_COOKIE}=${encrypted}` },
          body: JSON.stringify({ wabaId: '1123185203876500', phoneNumberId: '1496185106908509' }),
        })
      );
      assert.equal(selectOk.status, 200);
      const selectJson = await selectOk.json();
      assert.equal(selectJson.wabaId, '1123185203876500');
      assert.equal(selectJson.phoneNumberId, '1496185106908509');
      assert.equal(selectJson.wabaSubscribed, true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  console.log('----------------------------------------------------------------');
  console.log(`META FINALIZATION VERIFICATION: ${passed}/${passed + failed} PASSED (${failed} FAILED)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
