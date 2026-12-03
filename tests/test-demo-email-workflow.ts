import assert from 'node:assert/strict';

// Disposable local fixtures; never load production credentials or .env files.
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-disposable-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
process.env.RESEND_API_KEY = 'local-disposable-resend-key';
delete process.env.RESEND_VERIFIED_DOMAIN;
delete process.env.DEMO_NOTIFICATION_EMAIL;
delete process.env.RESEND_INBOUND_EMAIL;

const originalFetch = globalThis.fetch;
const originalNodeEnv = process.env.NODE_ENV;

interface CapturedResendCall {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  html: string;
  text: string;
  purpose: string | null;
  idempotencyKey: string | null;
}

const persistedDemoRows: Array<Record<string, unknown>> = [];
const capturedEmails: CapturedResendCall[] = [];
let resendStatus = 200;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init?.method || (input instanceof Request ? input.method : 'GET');

  if (url.hostname === 'api.resend.com') {
    const body = JSON.parse(String(init?.body || '{}'));
    const headers = new Headers(init?.headers);
    if (resendStatus >= 400) {
      return Response.json({ message: 'Simulated provider outage' }, { status: resendStatus });
    }
    capturedEmails.push({
      from: body.from,
      to: body.to,
      reply_to: body.reply_to,
      subject: body.subject,
      html: body.html,
      text: body.text,
      purpose: body.headers?.['X-StarX-System-Purpose'] ?? null,
      idempotencyKey: headers.get('Idempotency-Key'),
    });
    return Response.json({ id: `re_demo_${capturedEmails.length}` }, { status: 200 });
  }

  assert.equal(url.origin, 'http://127.0.0.1:9');
  const table = url.pathname.split('/').at(-1);

  if (table === 'demo_requests') {
    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers: { 'Content-Range': '*/0' } });
    }
    if (method === 'POST') {
      persistedDemoRows.push(JSON.parse(String(init?.body || '{}')));
      return Response.json([], { status: 201 });
    }
    return Response.json([], { status: 200 });
  }

  if (table === 'organization_members' && method === 'GET') {
    return Response.json(null, { status: 200 });
  }

  throw new Error(`Unexpected fixture request: ${method} ${url.toString()}`);
};

async function runTests() {
  (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
  const { POST } = await import('../src/app/api/demo/route');
  const { ResendEmailAdapter } = await import('../src/lib/integrations/email/resendEmailAdapter');

  try {
    // 1. Valid submission sends confirmation + internal alert and ignores forged sender/recipient overrides
    const req1 = new Request('http://localhost:3000/api/demo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.10',
      },
      body: JSON.stringify({
        fullName: 'Alice <script>alert(1)</script>',
        workEmail: 'alice@clinic.example',
        phone: '+1 555 010 9988',
        businessName: 'Emerald Care Clinic',
        businessType: 'Medical & Dental',
        businessSize: '10-25 staff',
        primaryNeed: 'WhatsApp AI Receptionist',
        preferredContact: 'whatsapp',
        website: 'https://clinic.example',
        notes: 'Need evening booking handoff.',
        consent: true,
        // Attacker override attempts (must be ignored completely)
        from: 'ceo@evil.example',
        replyTo: 'phish@evil.example',
        internalRecipient: 'attacker@evil.example',
        organizationId: 'system',
      }),
    });

    const res1 = await POST(req1);
    const body1 = await res1.json();
    assert.equal(res1.status, 200);
    assert.equal(body1.success, true);
    assert.equal(body1.notifications.confirmationSent, true);
    assert.equal(body1.notifications.internalSent, true);
    assert.equal(body1.notifications.deduplicated, false);
    assert.equal(persistedDemoRows.length, 1);
    assert.equal(capturedEmails.length, 2);

    const confirmMail = capturedEmails.find((m) => m.purpose === 'demo_confirmation');
    const internalMail = capturedEmails.find((m) => m.purpose === 'demo_internal_notification');
    assert.ok(confirmMail, 'Confirmation email sent');
    assert.ok(internalMail, 'Internal notification email sent');

    assert.deepEqual(confirmMail.to, ['alice@clinic.example']);
    assert.equal(confirmMail.from, 'StarX Flow <notifications@starx-flow.runs-on.dev>');
    assert.equal(confirmMail.reply_to, 'starx-flow@aisilalune.resend.app');
    assert.ok(confirmMail.html.includes(body1.referenceId));
    assert.ok(!confirmMail.html.includes('<script>alert(1)</script>'), 'Escapes XSS in confirmation HTML');

    assert.deepEqual(internalMail.to, ['starx-flow@aisilalune.resend.app']);
    assert.equal(internalMail.from, 'StarX Flow <notifications@starx-flow.runs-on.dev>');
    assert.equal(internalMail.reply_to, 'starx-flow@aisilalune.resend.app');
    assert.ok(internalMail.html.includes(body1.referenceId));
    assert.ok(internalMail.html.includes('Emerald Care Clinic'));

    // 2. Duplicate retry within window must prevent duplicate emails
    const reqDup = new Request('http://localhost:3000/api/demo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.11',
      },
      body: JSON.stringify({
        fullName: 'Alice',
        workEmail: 'ALICE@CLINIC.EXAMPLE',
        businessName: 'emerald care clinic',
        businessType: 'Medical & Dental',
        businessSize: '10-25 staff',
        primaryNeed: 'WhatsApp AI Receptionist',
        preferredContact: 'email',
        consent: true,
      }),
    });

    const resDup = await POST(reqDup);
    const bodyDup = await resDup.json();
    assert.equal(resDup.status, 200);
    assert.equal(bodyDup.notifications.deduplicated, true);
    assert.equal(capturedEmails.length, 2, 'Duplicate submission must not send duplicate notifications');

    // 3. Delivery outage preserves persisted demo request without failing HTTP 500
    resendStatus = 503;
    const reqOutage = new Request('http://localhost:3000/api/demo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.12',
      },
      body: JSON.stringify({
        fullName: 'Bob Patel',
        workEmail: 'bob@dental.example',
        businessName: 'Dental Studio',
        businessType: 'Dental Clinics',
        businessSize: '2-10 staff',
        primaryNeed: 'Calendar Automation',
        preferredContact: 'email',
        consent: true,
      }),
    });

    const resOutage = await POST(reqOutage);
    const bodyOutage = await resOutage.json();
    assert.equal(resOutage.status, 200, 'Persisted demo request succeeds even when Resend is degraded');
    assert.equal(bodyOutage.success, true);
    assert.equal(bodyOutage.notifications.confirmationSent, false);
    assert.equal(bodyOutage.notifications.internalSent, false);
    assert.equal(persistedDemoRows.length, 3, 'Demo request stays persisted in Supabase');

    // 4. Tenant sendEmail rejects invalid 'system' org
    await assert.rejects(
      new ResendEmailAdapter().sendEmail({
        organizationId: 'system',
        to: 'victim@example.test',
        subject: 'Bypass',
        text: 'Nope',
        isInternal: false,
      }),
      /Workspace organizationId is required/
    );

    console.log('✓ All demo email workflow, XSS escaping, dedup, failure resilience, and security tests passed.');
  } finally {
    if (originalNodeEnv === undefined) {
      delete (process.env as Record<string, string | undefined>).NODE_ENV;
    } else {
      (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
    }
    globalThis.fetch = originalFetch;
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
