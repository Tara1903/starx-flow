import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Disposable local test configuration; never load .env files here.
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-disposable-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';
process.env.RESEND_API_KEY = 'local-disposable-resend-key';
process.env.ENCRYPTION_KEY = 'local-disposable-otp-secret';
delete process.env.RESEND_VERIFIED_DOMAIN;

const tenantOrgId = randomUUID();
const tenantOwnerId = randomUUID();

let resendCalls: Array<{ from: string; to: string[]; subject: string; purposeHeader: string | null }> = [];
let orgMembersQueries = 0;
let quotaAdmissionCalls = 0;
let tenantQuotaResult: 'admitted' | 'limit_reached' = 'admitted';
let simulateProductionNodeEnv = false;

const originalFetch = globalThis.fetch;
const originalNodeEnv = process.env.NODE_ENV;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init?.method || 'GET';

  if (url.hostname === 'api.resend.com') {
    const body = JSON.parse(String(init?.body || '{}'));
    resendCalls.push({
      from: body.from,
      to: body.to,
      subject: body.subject,
      purposeHeader: body.headers?.['X-StarX-System-Purpose'] ?? null,
    });
    return Response.json({ id: `re_msg_${resendCalls.length}` }, { status: 200 });
  }

  assert.equal(url.origin, 'http://127.0.0.1:9');
  const table = url.pathname.split('/').at(-1);

  if (table === 'auth_otps' && method === 'POST') {
    return Response.json(null, { status: 201 });
  }
  if (table === 'organization_members' && method === 'GET') {
    orgMembersQueries++;
    const eqOrg = url.searchParams.get('organization_id');
    if (eqOrg === `eq.${tenantOrgId}`) {
      return Response.json({ user_id: tenantOwnerId });
    }
    return Response.json(null, { status: 200 });
  }
  if (table === 'organizations' && method === 'GET') {
    return Response.json({ plan: 'starter' });
  }
  if (table === 'admit_workspace_outbound_message' && method === 'POST') {
    quotaAdmissionCalls++;
    return Response.json(tenantQuotaResult);
  }
  if (table === 'record_usage_event' && method === 'POST') {
    return Response.json(true);
  }

  throw new Error(`Unexpected fixture HTTP call: ${method} ${url.toString()}`);
};

async function runTests() {
  const { sendEightCharOtp } = await import('../src/lib/auth/otpService');
  const { ResendEmailAdapter } = await import('../src/lib/integrations/email/resendEmailAdapter');

  try {
    // 1. Simulate production mode where Supabase Admin + Resend are live, and OTP user has no workspace.
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    simulateProductionNodeEnv = true;

    const otpEmail = `auth.verify.${Date.now()}@example.test`;
    const otpResult = await sendEightCharOtp({
      email: otpEmail,
      purpose: 'login',
      ipAddress: '198.51.100.24',
    });

    assert.equal(otpResult.success, true, 'OTP delivery succeeds without workspace billing owner');
    assert.equal(orgMembersQueries, 0, 'System auth OTP must not look up organization_members');
    assert.equal(quotaAdmissionCalls, 0, 'System auth OTP must not consume workspace quota');
    assert.equal(resendCalls.length, 1, 'Resend API called once for system OTP');
    assert.equal(resendCalls[0].from, 'StarX Flow Security <auth@starx-flow.runs-on.dev>');
    assert.deepEqual(resendCalls[0].to, [otpEmail]);
    assert.equal(resendCalls[0].purposeHeader, 'otp_login');

    // 2. Preserve OTP rate limiting (max 3 per 5 minutes per email).
    const r2 = await sendEightCharOtp({ email: otpEmail, purpose: 'login', ipAddress: '198.51.100.24' });
    const r3 = await sendEightCharOtp({ email: otpEmail, purpose: 'login', ipAddress: '198.51.100.24' });
    const r4 = await sendEightCharOtp({ email: otpEmail, purpose: 'login', ipAddress: '198.51.100.24' });
    assert.equal(r2.success, true);
    assert.equal(r3.success, true);
    assert.equal(r4.success, false, '4th OTP attempt within 5 minutes is rate-limited');
    assert.match(r4.error || '', /Too many verification requests/);
    assert.equal(resendCalls.length, 3, 'Rate-limited OTP must not call Resend API');

    // 3. Tenant sendEmail cannot bypass billing verification via organizationId='system'.
    const adapter = new ResendEmailAdapter();
    await assert.rejects(
      adapter.sendEmail({
        organizationId: 'system',
        to: 'victim@example.test',
        subject: 'Spoof attempt',
        text: 'Hello',
        isInternal: false,
      }),
      /Workspace organizationId is required/
    );
    assert.equal(resendCalls.length, 3, 'Rejected system spoofing attempt must not call Resend');

    // 4. Tenant sendEmail preserves billing-owner verification & quota enforcement.
    tenantQuotaResult = 'admitted';
    const tenantOk = await adapter.sendEmail({
      organizationId: tenantOrgId,
      to: 'customer@example.test',
      subject: 'Workspace Message',
      text: 'Confirmed',
      isInternal: false,
    });
    assert.equal(tenantOk.success, true);
    assert.equal(orgMembersQueries, 1, 'Tenant sendEmail must verify workspace billing owner');
    assert.equal(quotaAdmissionCalls, 1, 'Tenant sendEmail must call admit_workspace_outbound_message');
    assert.equal(resendCalls.length, 4);

    tenantQuotaResult = 'limit_reached';
    await assert.rejects(
      adapter.sendEmail({
        organizationId: tenantOrgId,
        to: 'customer@example.test',
        subject: 'Over quota',
        text: 'Blocked',
        isInternal: false,
      }),
      /monthly email allowance reached/
    );
    assert.equal(resendCalls.length, 4, 'Exhausted tenant quota must block before Resend');

    // 5. System auth path rejects header injection / multi-recipient abuse.
    await assert.rejects(
      adapter.sendSystemAuthEmail({
        to: 'a@example.test, b@example.test',
        subject: 'OTP',
        html: '<p>OTP</p>',
        text: 'OTP',
        purpose: 'otp_login',
      }),
      /Invalid recipient email address/
    );

    console.log('✓ All trusted system auth email security & quota isolation tests passed.');
  } finally {
    if (simulateProductionNodeEnv) {
      if (originalNodeEnv === undefined) {
        delete (process.env as Record<string, string | undefined>).NODE_ENV;
      } else {
        (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
      }
    }
    globalThis.fetch = originalFetch;
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
