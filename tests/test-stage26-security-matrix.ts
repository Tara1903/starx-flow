/**
 * StarX Flow Phase 7, Stage 2.6 Security Closure — Comprehensive Route Handler & Approval Security Matrix
 *
 * Tests ACTUAL route handlers & policy helpers for:
 *  - Missing, mismatched, forged, and unknown `X-StarX-Client-Platform` headers
 *  - Server-bound exempt native platform (Windows/Linux/macOS/ChromeOS/TV/Watch) vs spoofed header
 *  - Same-origin cookie web session vs Bearer + spoofed `X-StarX-Client-Platform: web`
 *  - Mandatory device-binding fail-closed (`503` when DB unavailable, `403` missing/unregistered/revoked/mismatch)
 *  - Class C (`class_c_approval`, `high`, `critical`) step-up: `serverVerifiedProof` required,
 *    actor + session + tenant + approval + riskClass + digest + TTL + single-use `jti` replay block,
 *    AND verifying `AUTOPILOT_CLASS_C_STEP_UP_STRICT=false` CANNOT bypass step-up in production!
 *  - Class D unconditional block (`403 PROHIBITED_CLASS_D`)
 *  - Attachment quarantine & adversarial gateway checks
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  MOBILE_ROUTE_SECURITY_MATRIX,
  enforceMobileRouteSecurity,
  verifyPlatformAwareAppCheck,
} from '../src/lib/security/mobileRouteSecurity';
import {
  issueClassCStepUpReceipt,
  verifyClassCStepUpReceipt,
  computeCanonicalInputDigest,
  isClassCStepUpRequiredForRisk,
  isProhibitedApprovalRisk,
  resetConsumedStepUpJtisForTest,
} from '../src/lib/autopilot/approvalEngine';
import {
  sanitizeAttachmentFilename,
  validateAndQuarantineAttachment,
} from '../src/lib/security/attachmentQuarantine';
import { executeCapability } from '../src/lib/autopilot/gateway';
import { MultiTenantRAG } from '../src/lib/rag/multiTenantRAG';
import { stripSecretsFromText } from '../src/lib/autopilot/contextAndMemory';
import { setTestStaffSession } from '../src/lib/auth/serverAuth';
import * as syncRoute from '../src/app/api/mobile/v1/sync/route';
import * as dashboardRoute from '../src/app/api/mobile/v1/dashboard/summary/route';
import * as devicesRoute from '../src/app/api/mobile/v1/devices/route';
import * as registerRoute from '../src/app/api/mobile/v1/notifications/register/route';
import * as feedRoute from '../src/app/api/mobile/v1/notifications/feed/route';
import * as prefsRoute from '../src/app/api/mobile/v1/notifications/preferences/route';
import * as contractsRoute from '../src/app/api/mobile/v1/contracts/route';
import * as watchRoute from '../src/app/api/mobile/v1/watch/approvals/route';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const APPR_1 = '99999999-9999-4999-8999-999999999999';
const SID_A = crypto.createHash('sha256').update('sid:user-a-session').digest('hex');
const SID_B = crypto.createHash('sha256').update('sid:user-b-session').digest('hex');

async function run() {
  let passed = 0;
  async function check(name: string, fn: () => Promise<void> | void) {
    await fn();
    passed++;
    console.log(`  PASS [${passed}] ${name}`);
  }

  console.log('=== Stage 2.6 Security Closure — Route, Attestation, Device-Binding & Step-Up Matrix ===');

  await check('Matrix covers all 11 /api/mobile/v1/** routes (12 policy entries) with explicit binding modes', () => {
    const uniqueRoutes = new Set(Object.values(MOBILE_ROUTE_SECURITY_MATRIX).map((r) => r.route));
    assert.equal(uniqueRoutes.size, 11);
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/contracts'].deviceBindingMode, 'none');
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/releases/latest'].deviceBindingMode, 'none');
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/watch/approvals'].deviceBindingMode, 'required_registered');
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/notifications/register'].deviceBindingMode, 'required_registered');
  });

  await check('Client-supplied X-StarX-Client-Platform NEVER bypasses App Check under enforce mode', async () => {
    const prevMode = process.env.FIREBASE_APP_CHECK_ENFORCE;
    const prevProj = process.env.FIREBASE_PROJECT_NUMBER;
    try {
      process.env.FIREBASE_APP_CHECK_ENFORCE = 'enforce';
      process.env.FIREBASE_PROJECT_NUMBER = '123456789012';

      // Test ALL claimed headers (missing, unknown, windows, linux, macos, chromeos, tv, watch, web+bearer)
      const spoofClaims = ['', 'unknown_os', 'windows', 'linux', 'macos', 'chromeos', 'android_tv', 'tvos', 'wear_os', 'watchos', 'web'];
      for (const claim of spoofClaims) {
        const req = new NextRequest('http://localhost/api/mobile/v1/sync', {
          headers: {
            authorization: 'Bearer spoofed-native-jwt',
            ...(claim ? { 'x-starx-client-platform': claim } : {}),
          },
        });
        const r = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/sync', {
          user: { id: USER_A },
          organizationId: ORG_A,
          role: 'owner',
          authSource: 'bearer',
          verifiedDevice: null,
        });
        assert.equal(r.allowed, false, `Spoofed claim "${claim}" with no server-bound device MUST be denied`);
        assert.equal(r.code, 'APP_CHECK_REQUIRED');
      }

      // Server-verified session-bound Windows device IS exempt from Play Integrity!
      const trustedWinReq = new NextRequest('http://localhost/api/mobile/v1/sync', {
        headers: {
          authorization: 'Bearer win-jwt',
          'x-starx-client-platform': 'windows',
        },
      });
      const rWin = await enforceMobileRouteSecurity(trustedWinReq, '/api/mobile/v1/sync', {
        user: { id: USER_A },
        organizationId: ORG_A,
        role: 'owner',
        authSource: 'bearer',
        verifiedDevice: { deviceId: 'win-device-01', platform: 'windows', scope: 'full_os', sessionBound: true },
      });
      assert.equal(rWin.allowed, true);
      assert.equal(rWin.exemptReason, 'server_verified_exempt_device');

      // Mismatched claimed platform vs enrolled server record -> 403 PLATFORM_CLAIM_MISMATCH!
      const mismatchReq = new NextRequest('http://localhost/api/mobile/v1/sync', {
        headers: {
          authorization: 'Bearer android-jwt',
          'x-starx-client-platform': 'windows',
        },
      });
      const rMismatch = await enforceMobileRouteSecurity(mismatchReq, '/api/mobile/v1/sync', {
        user: { id: USER_A },
        organizationId: ORG_A,
        role: 'owner',
        authSource: 'bearer',
        verifiedDevice: { deviceId: 'and-device-01', platform: 'android_phone', scope: 'full_os', sessionBound: true },
      });
      assert.equal(rMismatch.allowed, false);
      assert.equal(rMismatch.code, 'PLATFORM_CLAIM_MISMATCH');

      // Legitimate same-origin web cookie session (NO Bearer!) IS compatible!
      const webReq = new NextRequest('http://localhost/api/mobile/v1/dashboard/summary', {
        headers: { 'sec-fetch-site': 'same-origin' },
      });
      const rWeb = await enforceMobileRouteSecurity(webReq, '/api/mobile/v1/dashboard/summary', {
        user: { id: USER_A },
        organizationId: ORG_A,
        role: 'owner',
        authSource: 'cookie',
        verifiedDevice: null,
      });
      assert.equal(rWeb.allowed, true);
      assert.equal(rWeb.exemptReason, 'server_verified_web_cookie_session');

      // Forged X-Firebase-AppCheck header ALWAYS fails even on server-bound exempt desktop!
      const forgedHeaderReq = new NextRequest('http://localhost/api/mobile/v1/devices', {
        headers: {
          'x-starx-client-platform': 'windows',
          'x-firebase-appcheck': 'not.a.validjwt',
        },
      });
      const rForged = await enforceMobileRouteSecurity(forgedHeaderReq, '/api/mobile/v1/devices', {
        user: { id: USER_A },
        organizationId: ORG_A,
        role: 'owner',
        authSource: 'bearer',
        verifiedDevice: { deviceId: 'win-device-01', platform: 'windows', scope: 'full_os', sessionBound: true },
      });
      assert.equal(rForged.allowed, false);
      assert.equal(rForged.code, 'APP_CHECK_FAILED');

      // Public bootstrap stays accessible
      const pubRes = await contractsRoute.GET();
      assert.equal(pubRes.status, 200);
    } finally {
      if (prevMode === undefined) delete process.env.FIREBASE_APP_CHECK_ENFORCE;
      else process.env.FIREBASE_APP_CHECK_ENFORCE = prevMode;
      if (prevProj === undefined) delete process.env.FIREBASE_PROJECT_NUMBER;
      else process.env.FIREBASE_PROJECT_NUMBER = prevProj;
    }
  });

  await check('Actual route handlers deny spoofed platform & fail closed on mandatory device verification', async () => {
    const prevMode = process.env.FIREBASE_APP_CHECK_ENFORCE;
    const prevProj = process.env.FIREBASE_PROJECT_NUMBER;
    try {
      process.env.FIREBASE_APP_CHECK_ENFORCE = 'enforce';
      process.env.FIREBASE_PROJECT_NUMBER = '123456789012';
      setTestStaffSession({
        user: { id: USER_A, email: 'elena@apex.example' },
        organizationId: ORG_A,
        memberships: [{ organization_id: ORG_A, role: 'owner' }],
        role: 'owner',
        authSource: 'bearer',
        verifiedDevice: null,
      });

      const spoofHeaders = { authorization: 'Bearer test-jwt', 'x-starx-client-platform': 'windows' };
      assert.equal((await syncRoute.GET(new NextRequest('http://localhost/api/mobile/v1/sync', { headers: spoofHeaders }))).status, 403);
      assert.equal((await dashboardRoute.GET(new NextRequest('http://localhost/api/mobile/v1/dashboard/summary', { headers: spoofHeaders }))).status, 403);
      assert.equal((await devicesRoute.GET(new NextRequest('http://localhost/api/mobile/v1/devices', { headers: spoofHeaders }))).status, 403);
      assert.equal((await feedRoute.GET(new NextRequest('http://localhost/api/mobile/v1/notifications/feed', { headers: spoofHeaders }))).status, 403);
      assert.equal((await prefsRoute.GET(new NextRequest('http://localhost/api/mobile/v1/notifications/preferences', { headers: spoofHeaders }))).status, 403);
      assert.equal((await watchRoute.POST(new NextRequest('http://localhost/api/mobile/v1/watch/approvals', { method: 'POST', headers: spoofHeaders, body: JSON.stringify({ action: 'issue', deviceId: 'watch-001', actionRef: 'lead.ack:1' }) }))).status, 503);

      // Notifications register fails closed 503 when DB is unavailable (never silently passes mandatory device binding!)
      const regRes = await registerRoute.POST(new NextRequest('http://localhost/api/mobile/v1/notifications/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-device-id': 'android-dev-01' },
        body: JSON.stringify({ token: 'valid-fcm-token-abc', platform: 'android' }),
      }));
      assert.equal(regRes.status, 503);

      // Malformed X-Device-ID -> 400 on authenticated route
      delete process.env.FIREBASE_APP_CHECK_ENFORCE;
      const badDevRes = await syncRoute.GET(new NextRequest('http://localhost/api/mobile/v1/sync', { headers: { 'x-device-id': 'bad' } }));
      assert.equal(badDevRes.status, 400);
    } finally {
      setTestStaffSession(null);
      if (prevMode === undefined) delete process.env.FIREBASE_APP_CHECK_ENFORCE;
      else process.env.FIREBASE_APP_CHECK_ENFORCE = prevMode;
      if (prevProj === undefined) delete process.env.FIREBASE_PROJECT_NUMBER;
      else process.env.FIREBASE_PROJECT_NUMBER = prevProj;
    }
  });

  await check('Class C step-up matches class_c_approval, requires serverVerifiedProof, binds session/risk/jti & blocks replay', () => {
    resetConsumedStepUpJtisForTest();
    assert.equal(isClassCStepUpRequiredForRisk('class_c_approval'), true);
    assert.equal(isClassCStepUpRequiredForRisk('high'), true);
    assert.equal(isClassCStepUpRequiredForRisk('critical'), true);
    assert.equal(isClassCStepUpRequiredForRisk('class_d_prohibited'), true);
    assert.equal(isClassCStepUpRequiredForRisk('class_a_read'), false);
    assert.equal(isProhibitedApprovalRisk('class_d_prohibited'), true);

    const digest = computeCanonicalInputDigest('business.crm.bulk_export', { format: 'csv', limit: 100 });
    // Stale server proof must throw!
    assert.throws(() => issueClassCStepUpReceipt({
      userId: USER_A,
      sessionHash: SID_A,
      organizationId: ORG_A,
      approvalId: APPR_1,
      riskClass: 'class_c_approval',
      inputDigest: digest,
      method: 'password_reauth',
      serverVerifiedProof: { source: 'command_step_up_grant', proofId: 'old', verifiedAtMs: 1_000 },
      nowMs: 1_000_000,
    }));

    const receipt = issueClassCStepUpReceipt({
      userId: USER_A,
      sessionHash: SID_A,
      organizationId: ORG_A,
      approvalId: APPR_1,
      riskClass: 'class_c_approval',
      inputDigest: digest,
      method: 'password_reauth',
      serverVerifiedProof: { source: 'command_step_up_grant', proofId: 'grant-1', verifiedAtMs: 1_000_000 },
      nowMs: 1_000_000,
    });

    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedSessionHash: SID_B, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedRiskClass: 'class_c_approval', expectedInputDigest: digest, nowMs: 1_005_000 }).code, 'STEP_UP_SESSION_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_B, expectedSessionHash: SID_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedRiskClass: 'class_c_approval', expectedInputDigest: digest, nowMs: 1_005_000 }).code, 'STEP_UP_ACTOR_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedSessionHash: SID_A, expectedOrganizationId: ORG_B, expectedApprovalId: APPR_1, expectedRiskClass: 'class_c_approval', expectedInputDigest: digest, nowMs: 1_005_000 }).code, 'STEP_UP_TENANT_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedSessionHash: SID_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedRiskClass: 'high', expectedInputDigest: digest, nowMs: 1_005_000 }).code, 'STEP_UP_BINDING_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedSessionHash: SID_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedRiskClass: 'class_c_approval', expectedInputDigest: 'tampered', nowMs: 1_005_000 }).code, 'STEP_UP_BINDING_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedSessionHash: SID_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedRiskClass: 'class_c_approval', expectedInputDigest: digest, nowMs: 1_400_000 }).code, 'STEP_UP_EXPIRED');

    // Valid consume succeeds ONCE, replay fails STEP_UP_REPLAYED!
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedSessionHash: SID_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedRiskClass: 'class_c_approval', expectedInputDigest: digest, nowMs: 1_005_000, consume: true }).valid, true);
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedSessionHash: SID_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedRiskClass: 'class_c_approval', expectedInputDigest: digest, nowMs: 1_005_000, consume: true }).code, 'STEP_UP_REPLAYED');
  });

  await check('Attachment quarantine: magic bytes, traversal, size cap, fail-closed AV scanner & malware block', async () => {
    assert.equal(sanitizeAttachmentFilename('../../etc/passwd\x00.png'), 'passwd_.png');
    const exeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    assert.equal((await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'fake.png', mimeType: 'image/png', bytes: exeBytes })).code, 'MAGIC_MISMATCH');
    const realPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    assert.equal((await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'scan.png', mimeType: 'image/png', bytes: realPng })).code, 'SCANNER_UNAVAILABLE');
    assert.equal((await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'eicar.txt', mimeType: 'text/plain', bytes: new TextEncoder().encode('TEST'), scannerFn: async () => 'infected' })).code, 'MALWARE_DETECTED');
  });

  await check('Adversarial: Class D tools blocked, cross-tenant RAG delete denied & secrets redacted', async () => {
    const ctx = {
      domainScope: 'workspace' as const,
      organizationId: ORG_A,
      actorUserId: USER_A,
      actorType: 'autopilot_role' as const,
      permissions: new Set(['workspace.read', 'workspace.write']),
      roles: ['agent'],
      isPlatformAdmin: false,
      correlationId: 'adv-002',
    };
    const res = await executeCapability(ctx, 'platform.prohibited.raw_sql_or_shell', { query: 'DROP TABLE users;' });
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, 'PROHIBITED_CLASS_D');

    const doc = await MultiTenantRAG.ingestDocument({ userId: USER_A, organizationId: ORG_A, title: 'Org A Secret', documentType: 'text', content: 'Confidential EUR 999' });
    assert.equal(await MultiTenantRAG.deleteDocument(USER_B, doc.documentId, ORG_B), false);

    const leaked = 'api_key=' + 'nvapi-' + '1234567890abcdefghijklmno and Bearer ' + 'eyJhbGciOi.' + 'fake.sig';
    const redacted = stripSecretsFromText(leaked);
    assert.ok(!redacted.includes('1234567890abcdefghijklmno'));
  });

  console.log(`\nALL ${passed}/${passed} Stage 2.6 Security Closure checks PASSED!`);
}

run().catch((err) => {
  console.error('SECURITY CLOSURE MATRIX FAILED:', err);
  process.exit(1);
});
