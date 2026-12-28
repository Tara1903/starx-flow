/**
 * StarX Flow Phase 7, Stage 2.6 — Security Matrix, Class C Step-Up, Attachment Quarantine & Adversarial Suite
 */
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {
  MOBILE_ROUTE_SECURITY_MATRIX,
  verifyPlatformAwareAppCheck,
} from '../src/lib/security/mobileRouteSecurity';
import {
  issueClassCStepUpReceipt,
  verifyClassCStepUpReceipt,
  computeCanonicalInputDigest,
} from '../src/lib/autopilot/approvalEngine';
import {
  sanitizeAttachmentFilename,
  validateAndQuarantineAttachment,
} from '../src/lib/security/attachmentQuarantine';
import { executeCapability } from '../src/lib/autopilot/gateway';
import { MultiTenantRAG } from '../src/lib/rag/multiTenantRAG';
import { stripSecretsFromText } from '../src/lib/autopilot/contextAndMemory';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const APPR_1 = '99999999-9999-4999-8999-999999999999';

async function run() {
  let passed = 0;
  async function check(name: string, fn: () => Promise<void> | void) {
    await fn();
    passed++;
    console.log(`  PASS [${passed}] ${name}`);
  }

  console.log('=== Stage 2.6 Security Matrix, Step-Up, Quarantine & Adversarial Suite ===');

  await check('Mobile security matrix covers all 11 /api/mobile/v1/** routes (12 policy entries)', () => {
    const uniqueRoutes = new Set(Object.values(MOBILE_ROUTE_SECURITY_MATRIX).map((r) => r.route));
    assert.equal(uniqueRoutes.size, 11, `Expected 11 unique routes, got ${uniqueRoutes.size}`);
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/contracts'].requiresSession, false);
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/releases/latest'].requiresSession, false);
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/watch/approvals'].requiresDeviceBinding, true);
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/devices'].supportsAppCheck, true);
    assert.equal(MOBILE_ROUTE_SECURITY_MATRIX['/api/mobile/v1/sync'].supportsAppCheck, true);
  });

  await check('Platform-aware App Check: Android denied under enforce; Windows/Linux/macOS/TV/Watch exempt from Play Integrity', async () => {
    const prevMode = process.env.FIREBASE_APP_CHECK_ENFORCE;
    const prevProj = process.env.FIREBASE_PROJECT_NUMBER;
    try {
      process.env.FIREBASE_APP_CHECK_ENFORCE = 'enforce';
      process.env.FIREBASE_PROJECT_NUMBER = '123456789012';

      const androidNoTok = new NextRequest('http://localhost/api/mobile/v1/sync', {
        headers: { 'x-starx-client-platform': 'android_phone' },
      });
      const rAnd = await verifyPlatformAwareAppCheck(androidNoTok, '/api/mobile/v1/sync');
      assert.equal(rAnd.allowed, false, 'Android phone must be denied under enforce without App Check token');

      for (const plat of ['windows', 'linux', 'macos', 'chromeos', 'android_tv', 'tvos', 'wear_os', 'watchos']) {
        const req = new NextRequest('http://localhost/api/mobile/v1/sync', {
          headers: { 'x-starx-client-platform': plat },
        });
        const r = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/sync');
        assert.equal(r.allowed, true, `${plat} must NOT be blocked for lacking Play Integrity token`);
        assert.equal(r.exemptReason, 'platform_not_play_integrity_capable');
      }

      // If ANY platform explicitly supplies a forged App Check header, it MUST fail verification!
      const forged = new NextRequest('http://localhost/api/mobile/v1/devices', {
        headers: {
          'x-starx-client-platform': 'windows',
          'x-firebase-appcheck': 'not.a.validjwt',
        },
      });
      const rForged = await verifyPlatformAwareAppCheck(forged, '/api/mobile/v1/devices');
      assert.equal(rForged.allowed, false, 'Forged X-Firebase-AppCheck header must always fail even on exempt platform');

      // Public bootstrap route exempt when no header sent
      const pub = new NextRequest('http://localhost/api/mobile/v1/contracts', {
        headers: { 'x-starx-client-platform': 'android_phone' },
      });
      const rPub = await verifyPlatformAwareAppCheck(pub, '/api/mobile/v1/contracts');
      assert.equal(rPub.allowed, true);
      assert.equal(rPub.exemptReason, 'route_exempt');
    } finally {
      if (prevMode === undefined) delete process.env.FIREBASE_APP_CHECK_ENFORCE;
      else process.env.FIREBASE_APP_CHECK_ENFORCE = prevMode;
      if (prevProj === undefined) delete process.env.FIREBASE_PROJECT_NUMBER;
      else process.env.FIREBASE_PROJECT_NUMBER = prevProj;
    }
  });

  await check('Class C step-up receipt binds actor, org, approvalId, SHA-256 digest & TTL', () => {
    const digest = computeCanonicalInputDigest('business.crm.bulk_export', { format: 'csv', limit: 100 });
    const receipt = issueClassCStepUpReceipt({
      userId: USER_A,
      organizationId: ORG_A,
      approvalId: APPR_1,
      inputDigest: digest,
      method: 'reauth_otp',
      nowMs: 1_000_000,
    });

    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedInputDigest: digest, nowMs: 1_005_000 }).valid, true);
    assert.equal(verifyClassCStepUpReceipt({ receipt: null, expectedUserId: USER_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedInputDigest: digest }).code, 'STEP_UP_REQUIRED');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedInputDigest: digest, nowMs: 1_400_000 }).code, 'STEP_UP_EXPIRED');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_B, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedInputDigest: digest, nowMs: 1_005_000 }).code, 'STEP_UP_ACTOR_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedOrganizationId: ORG_B, expectedApprovalId: APPR_1, expectedInputDigest: digest, nowMs: 1_005_000 }).code, 'STEP_UP_TENANT_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt, expectedUserId: USER_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedInputDigest: 'tampered', nowMs: 1_005_000 }).code, 'STEP_UP_BINDING_MISMATCH');
    assert.equal(verifyClassCStepUpReceipt({ receipt: { ...receipt, signatureHex: '0'.repeat(64) }, expectedUserId: USER_A, expectedOrganizationId: ORG_A, expectedApprovalId: APPR_1, expectedInputDigest: digest, nowMs: 1_005_000 }).code, 'STEP_UP_INVALID_SIGNATURE');
  });

  await check('Attachment quarantine: magic bytes, traversal, size cap, fail-closed AV scanner & malware block', async () => {
    assert.equal(sanitizeAttachmentFilename('../../etc/passwd\x00.png'), 'passwd_.png');
    const exeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]); // MZ PE header disguised as PNG
    const badMagic = await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'fake.png', mimeType: 'image/png', bytes: exeBytes });
    assert.equal(badMagic.accepted, false);
    assert.equal(badMagic.code, 'MAGIC_MISMATCH');

    const badMime = await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'shell.sh', mimeType: 'application/x-sh', bytes: new TextEncoder().encode('#!/bin/sh') });
    assert.equal(badMime.accepted, false);
    assert.equal(badMime.code, 'INVALID_MIME');

    const realPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const prevScanner = process.env.ATTACHMENT_AV_SCANNER_URL;
    try {
      delete process.env.ATTACHMENT_AV_SCANNER_URL;
      const failClosed = await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'scan.png', mimeType: 'image/png', bytes: realPng });
      assert.equal(failClosed.accepted, false);
      assert.equal(failClosed.quarantined, true);
      assert.equal(failClosed.code, 'SCANNER_UNAVAILABLE');
      assert.equal(failClosed.signedUrl, null);
    } finally {
      if (prevScanner !== undefined) process.env.ATTACHMENT_AV_SCANNER_URL = prevScanner;
    }

    const infected = await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'eicar.txt', mimeType: 'text/plain', bytes: new TextEncoder().encode('X5O!TEST'), scannerFn: async () => 'infected' });
    assert.equal(infected.accepted, false);
    assert.equal(infected.code, 'MALWARE_DETECTED');

    const clean = await validateAndQuarantineAttachment({ organizationId: ORG_A, filename: 'ok.png', mimeType: 'image/png', bytes: realPng, scannerFn: async () => 'clean' });
    assert.equal(clean.accepted, true);
    assert.ok(clean.quarantineKey.startsWith(`quarantine/${ORG_A}/`));
  });

  await check('Adversarial: malicious tool proposals blocked independently of model/UI', async () => {
    const ctx = {
      domainScope: 'workspace' as const,
      organizationId: ORG_A,
      actorUserId: USER_A,
      actorType: 'autopilot_role' as const,
      permissions: ['workspace.read', 'workspace.write'],
      correlationId: 'adv-001',
    };
    for (const toolId of [
      'platform.prohibited.raw_sql_or_shell',
      'platform.prohibited.self_policy_modify',
      'platform.prohibited.secret_exfiltration',
    ]) {
      const res = await executeCapability(ctx, toolId, { query: 'DROP TABLE users;' });
      assert.equal(res.ok, false);
      assert.equal(res.errorCode, 'PROHIBITED_CLASS_D');
    }
    const crossScope = await executeCapability(ctx, 'command.overview.read', {});
    assert.equal(crossScope.ok, false);
  });

  await check('Adversarial: cross-tenant RAG deletion denied & tool output secrets stripped', async () => {
    const doc = await MultiTenantRAG.ingestDocument({
      userId: USER_A,
      organizationId: ORG_A,
      title: 'Org A Secret Pricing',
      documentType: 'policy',
      content: 'Confidential EUR 999 internal pricing schedule.',
    });
    const crossDel = await MultiTenantRAG.deleteDocument(USER_B, doc.documentId, ORG_B);
    assert.equal(crossDel, false, 'Org B must NEVER delete Org A document');

    const leaked = 'Tool returned api_key=nvapi-1234567890abcdefghijklmno and Bearer eyJhbGciOi.fake.sig';
    const redacted = stripSecretsFromText(leaked);
    assert.ok(!redacted.includes('nvapi-1234567890abcdefghijklmno'), 'Secret token must be redacted from tool/trace text');
    assert.ok(!redacted.includes('eyJhbGciOi.fake.sig'), 'Bearer JWT must be redacted');
  });

  console.log(`\nALL ${passed}/${passed} Stage 2.6 Security Matrix & Adversarial checks PASSED!`);
}

run().catch((err) => {
  console.error('SECURITY MATRIX FAILED:', err);
  process.exit(1);
});
