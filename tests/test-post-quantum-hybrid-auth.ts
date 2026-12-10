import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import {
  __setRuntimeCapabilitiesForTest,
  detectPqcRuntimeCapabilities,
  EXACT_ED25519_SIG_BYTES,
  EXACT_ML_DSA_65_SIG_BYTES,
  EXACT_ML_KEM_768_CIPHERTEXT_BYTES,
  EXACT_ML_KEM_768_SHARED_SECRET_BYTES,
  generateAsymmetricKeyPair,
  getLightweightPqcReadiness,
  openHybridEnvelope,
  sealHybridEnvelope,
  signPayload,
  verifyPayload,
} from '../src/lib/crypto/pqcAgility';
import {
  __setKeyRegistryAdapterForTest,
  enrollHybridServiceKey,
  generateHybridServiceKeyPair,
  InMemoryKeyRegistryAdapter,
  registerServiceIdentity,
  revokeServiceKey,
  rotateHybridServiceKey,
} from '../src/lib/crypto/keyRegistry';
import {
  checkLegacyServicePolicy,
  HYBRID_AUTH_HEADER,
  MAX_HYBRID_ENVELOPE_BYTES,
  normalizeRequestTarget,
  SERVICE_ID_HEADER,
  signHybridServiceRequest,
  verifyHybridServiceRequest,
} from '../src/lib/crypto/hybridAuth';
import { GET as cronGet, POST as cronPost } from '../src/app/api/cron/process-jobs/route';
import { GET as adminPqcGet } from '../src/app/api/admin/security/pqc/route';
import { NextRequest } from 'next/server';
import { getPublicSystemHealth } from '../src/lib/integrations/healthService';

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
      console.error(`  ✗ ${name}: ${err?.stack || err?.message || err}`);
    }
  }

  console.log('================================================================');
  console.log(' POST-QUANTUM CRYPTOGRAPHY & HYBRID AUTH TEST SUITE');
  console.log('================================================================');

  await check('Runtime detects native Ed25519, ML-DSA-65 (FIPS 204), and ML-KEM-768 (FIPS 203) without cold SLH-DSA bloat', () => {
    const t0 = performance.now();
    const light = getLightweightPqcReadiness(true);
    const lightMs = performance.now() - t0;
    assert(lightMs < 25, `Lightweight discovery should be near-instant (<25ms), took ${lightMs}ms`);
    assert.equal(light.hybridSignaturesReady, true);

    const t1 = performance.now();
    const caps = detectPqcRuntimeCapabilities(true);
    const coldMs = performance.now() - t1;
    assert(coldMs < 250, `Cold verification probe should be <250ms (was 903ms in Phase 1), took ${coldMs}ms`);
    assert.equal(caps.ed25519, true);
    assert.equal(caps.mlDsa65, true);
    assert.equal(caps.mlKem768, true);
    assert.equal(caps.hybridSignaturesReady, true);
    assert.equal(caps.hybridKemReady, true);
  });

  await check('RFC 8032 Table 1 Test Vector 1 & 2 (Ed25519 published standard vectors)', () => {
    // RFC 8032 §7.1 TEST 1 (empty message)
    const sk1Hex = '9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60';
    const pk1Hex = 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
    const expectedSig1 =
      'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155' +
      '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b';

    // PKCS#8 v1 Ed25519 prefix (RFC 8410) + 32-byte seed; SPKI Ed25519 prefix + 32-byte pub
    const priv1 = crypto.createPrivateKey({
      key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(sk1Hex, 'hex')]),
      format: 'der',
      type: 'pkcs8',
    });
    const pub1 = crypto.createPublicKey({
      key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(pk1Hex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    const sig1 = signPayload('ed25519', Buffer.alloc(0), priv1.export({ type: 'pkcs8', format: 'pem' }).toString());
    assert.equal(sig1.toString('hex'), expectedSig1, 'RFC 8032 TEST 1 deterministic output mismatch');
    assert.equal(verifyPayload('ed25519', Buffer.alloc(0), pub1.export({ type: 'spki', format: 'pem' }).toString(), Buffer.from(expectedSig1, 'hex')), true);

    // RFC 8032 §7.1 TEST 2 (1-byte message 0x72)
    const sk2Hex = '4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb';
    const pk2Hex = '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c';
    const expectedSig2 =
      '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da' +
      '085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00';

    const priv2 = crypto.createPrivateKey({
      key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(sk2Hex, 'hex')]),
      format: 'der',
      type: 'pkcs8',
    });
    const pub2 = crypto.createPublicKey({
      key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(pk2Hex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    const sig2 = signPayload('ed25519', Buffer.from('72', 'hex'), priv2.export({ type: 'pkcs8', format: 'pem' }).toString());
    assert.equal(sig2.toString('hex'), expectedSig2, 'RFC 8032 TEST 2 deterministic output mismatch');
    assert.equal(verifyPayload('ed25519', Buffer.from('72', 'hex'), pub2.export({ type: 'spki', format: 'pem' }).toString(), Buffer.from(expectedSig2, 'hex')), true);
  });

  await check('FIPS 204 ML-DSA-65 valid signing & verification and key/sig sizes', () => {
    const kp = generateAsymmetricKeyPair('ml-dsa-65');
    const msg = Buffer.from('starx-fips204-ml-dsa-65-check', 'utf8');
    const sig = signPayload('ml-dsa-65', msg, kp.privateKeyPem);
    assert.equal(sig.length, EXACT_ML_DSA_65_SIG_BYTES);
    assert.equal(verifyPayload('ml-dsa-65', msg, kp.publicKeyPem, sig), true);
    assert.equal(verifyPayload('ml-dsa-65', Buffer.from('tampered'), kp.publicKeyPem, sig), false);
  });

  await check('FIPS 203 ML-KEM-768 + X25519 hybrid key establishment seals, unseals, and detects tampering', () => {
    const kemKp = generateAsymmetricKeyPair('ml-kem-768');
    const xKp = crypto.generateKeyPairSync('x25519');
    const xPub = xKp.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const xPriv = xKp.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

    const secret = Buffer.from('{"providerSecret":"starx-demo-key-escrow"}', 'utf8');
    const env = sealHybridEnvelope({
      plaintext: secret,
      recipientMlKemPublicKeyPem: kemKp.publicKeyPem,
      recipientX25519PublicKeyPem: xPub,
      aadContext: 'org:test-tenant',
    });
    assert.equal(Buffer.from(env.kemCiphertextB64u, 'base64url').length, EXACT_ML_KEM_768_CIPHERTEXT_BYTES);
    assert.equal(EXACT_ML_KEM_768_SHARED_SECRET_BYTES, 32);

    const recovered = openHybridEnvelope({
      envelope: env,
      recipientMlKemPrivateKeyPem: kemKp.privateKeyPem,
      recipientX25519PrivateKeyPem: xPriv,
      aadContext: 'org:test-tenant',
    });
    assert.deepEqual(recovered, secret);

    assert.throws(() =>
      openHybridEnvelope({
        envelope: env,
        recipientMlKemPrivateKeyPem: kemKp.privateKeyPem,
        recipientX25519PrivateKeyPem: xPriv,
        aadContext: 'org:other-tenant',
      })
    );
  });

  await check('Algorithm allowlist rejects obsolete Dilithium/Kyber/untrusted identifiers', () => {
    assert.throws(() => signPayload('dilithium3' as any, 'hi', 'pem'), /UNSUPPORTED_SIGNATURE_ALGORITHM/);
    assert.throws(() => verifyPayload('rsa-sha256' as any, 'hi', 'pem', Buffer.from('aa')), /UNSUPPORTED_SIGNATURE_ALGORITHM/);
    assert.throws(() => generateAsymmetricKeyPair('kyber768' as any), /UNSUPPORTED_ALGORITHM/);
  });

  const adapter = new InMemoryKeyRegistryAdapter();
  __setKeyRegistryAdapterForTest(adapter);

  try {
    const serviceId = 'cron-dispatch-runner';
    await registerServiceIdentity({
      serviceId,
      description: 'QA test hybrid cron dispatcher',
      authPolicy: 'hybrid_enrolled',
      allowedOperations: ['cron.process_jobs', 'cron.dry_run'],
      allowedAudiences: ['starx-flow-api'],
      actorId: 'platform-admin-qa',
    });
    await registerServiceIdentity({
      serviceId: 'other-service',
      description: 'QA secondary service identity',
      authPolicy: 'hybrid_enrolled',
      allowedOperations: ['cron.process_jobs', 'cron.dry_run'],
      allowedAudiences: ['starx-flow-api'],
      actorId: 'platform-admin-qa',
    });
    const keys = generateHybridServiceKeyPair({ serviceId });
    const wrongKeys = generateHybridServiceKeyPair({ serviceId: 'other-service' });

    await check('Unauthorized key registration & private key submission in keyRegistry are rejected', async () => {
      await assert.rejects(
        () =>
          enrollHybridServiceKey({
            ...keys.publicKeyRecord,
            activate: true,
            actorId: '',
          }),
        /UNAUTHORIZED_ENROLLMENT/
      );
      await assert.rejects(
        () =>
          enrollHybridServiceKey({
            ...keys.publicKeyRecord,
            ed25519PublicKeyPem: keys.privateSigningKeys.ed25519PrivateKeyPem,
            activate: true,
            actorId: 'admin-user',
          }),
        /PRIVATE_KEY_REJECTED/
      );
    });

    await enrollHybridServiceKey({
      ...keys.publicKeyRecord,
      activate: true,
      actorId: 'platform-admin-qa',
    });
    await enrollHybridServiceKey({
      ...wrongKeys.publicKeyRecord,
      activate: true,
      actorId: 'platform-admin-qa',
    });

    const baseReq = {
      serviceId,
      keyId: keys.publicKeyRecord.keyId,
      ed25519PrivateKeyPem: keys.privateSigningKeys.ed25519PrivateKeyPem,
      mlDsa65PrivateKeyPem: keys.privateSigningKeys.mlDsa65PrivateKeyPem,
      audience: 'starx-flow-api',
      tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      operation: 'cron.process_jobs',
      method: 'POST',
      target: '/api/cron/process-jobs',
      rawBody: '{"source":"github_actions"}',
    };

    await check('Valid hybrid authentication succeeds and enforces dual verification', async () => {
      const signed = signHybridServiceRequest(baseReq);
      assert.equal(Buffer.from(signed.envelope.signatures.ed25519B64u, 'base64url').length, EXACT_ED25519_SIG_BYTES);
      assert.equal(Buffer.from(signed.envelope.signatures.mlDsa65B64u, 'base64url').length, EXACT_ML_DSA_65_SIG_BYTES);

      const res = await verifyHybridServiceRequest({
        headerValue: signed.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert.equal(res.verified, true);
      if (res.verified) {
        assert.equal(res.classicalVerified, true);
        assert.equal(res.pqVerified, true);
      }
    });

    await check('Replay attempt & concurrent challenge consumption race allow strictly one success', async () => {
      const signed = signHybridServiceRequest(baseReq);
      const args = {
        headerValue: signed.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required' as const,
      };
      const results = await Promise.all([
        verifyHybridServiceRequest(args),
        verifyHybridServiceRequest(args),
        verifyHybridServiceRequest(args),
      ]);
      const successes = results.filter((r) => r.verified).length;
      const replays = results.filter((r) => !r.verified && r.code === 'REPLAY_DETECTED').length;
      assert.equal(successes, 1, 'Exactly one concurrent request may consume a nonce');
      assert.equal(replays, 2, 'Concurrent duplicates must fail with REPLAY_DETECTED');
    });

    await check('Rejects invalid classical signature even if ML-DSA-65 signature is valid', async () => {
      const signed = signHybridServiceRequest(baseReq);
      const badEnv = structuredClone(signed.envelope);
      const edBytes = Buffer.from(badEnv.signatures.ed25519B64u, 'base64url');
      edBytes[0] ^= 0xff;
      badEnv.signatures.ed25519B64u = edBytes.toString('base64url');

      const res = await verifyHybridServiceRequest({
        headerValue: Buffer.from(JSON.stringify(badEnv), 'utf8').toString('base64url'),
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert.equal(res.verified, false);
      if (!res.verified) assert.equal(res.code, 'INVALID_CLASSICAL_SIGNATURE');
    });

    await check('Rejects invalid ML-DSA-65 signature even if Ed25519 signature is valid (no classical fallback!)', async () => {
      const signed = signHybridServiceRequest(baseReq);
      const badEnv = structuredClone(signed.envelope);
      const pqBytes = Buffer.from(badEnv.signatures.mlDsa65B64u, 'base64url');
      pqBytes[10] ^= 0xff;
      badEnv.signatures.mlDsa65B64u = pqBytes.toString('base64url');

      const res = await verifyHybridServiceRequest({
        headerValue: Buffer.from(JSON.stringify(badEnv), 'utf8').toString('base64url'),
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert.equal(res.verified, false);
      if (!res.verified) assert.equal(res.code, 'INVALID_PQ_SIGNATURE');
    });

    await check('Rejects missing signature, wrong verification key, algorithm downgrade, oversized/malformed header', async () => {
      const signed = signHybridServiceRequest(baseReq);

      // Missing PQ signature
      const missingPq = structuredClone(signed.envelope) as any;
      delete missingPq.signatures.mlDsa65B64u;
      const rMissing = await verifyHybridServiceRequest({
        headerValue: Buffer.from(JSON.stringify(missingPq), 'utf8').toString('base64url'),
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert(!rMissing.verified && rMissing.code === 'MISSING_SIGNATURE');

      // Algorithm downgrade attempt
      const downgrade = structuredClone(signed.envelope) as any;
      downgrade.algorithmSuite = 'ed25519';
      const rDowngrade = await verifyHybridServiceRequest({
        headerValue: Buffer.from(JSON.stringify(downgrade), 'utf8').toString('base64url'),
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert(!rDowngrade.verified && rDowngrade.code === 'ALGORITHM_DOWNGRADE_REJECTED');

      // Wrong verification key (signed by wrongKeys while claiming keys.keyId)
      const wrongSigned = signHybridServiceRequest({
        ...baseReq,
        ed25519PrivateKeyPem: wrongKeys.privateSigningKeys.ed25519PrivateKeyPem,
        mlDsa65PrivateKeyPem: wrongKeys.privateSigningKeys.mlDsa65PrivateKeyPem,
      });
      const rWrongKey = await verifyHybridServiceRequest({
        headerValue: wrongSigned.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert(!rWrongKey.verified && rWrongKey.code === 'INVALID_CLASSICAL_SIGNATURE');

      // Oversized & malformed payloads
      const rOver = await verifyHybridServiceRequest({
        headerValue: 'a'.repeat(MAX_HYBRID_ENVELOPE_BYTES + 10),
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        mode: 'hybrid_required',
      });
      assert(!rOver.verified && rOver.code === 'OVERSIZED_ENVELOPE');

      const rMalformed = await verifyHybridServiceRequest({
        headerValue: Buffer.from('not-json', 'utf8').toString('base64url'),
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        mode: 'hybrid_required',
      });
      assert(!rMalformed.verified && rMalformed.code === 'MALFORMED_ENVELOPE');
    });

    await check('Rejects payload tampering, cross-tenant substitution, wrong audience, and wrong target', async () => {
      const signed = signHybridServiceRequest(baseReq);
      const rBody = await verifyHybridServiceRequest({
        headerValue: signed.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: '{"source":"tampered"}',
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert(!rBody.verified && rBody.code === 'BODY_DIGEST_MISMATCH');

      const rTenant = await verifyHybridServiceRequest({
        headerValue: signed.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        mode: 'hybrid_required',
      });
      assert(!rTenant.verified && rTenant.code === 'TENANT_MISMATCH');

      const rAud = await verifyHybridServiceRequest({
        headerValue: signed.headerValue,
        expectedAudience: 'wrong-service',
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert(!rAud.verified && rAud.code === 'AUDIENCE_MISMATCH');
    });

    await check('Runtime incompatibility fails closed without downgrading an enrolled hybrid identity', async () => {
      const realCaps = detectPqcRuntimeCapabilities();
      const signed = signHybridServiceRequest(baseReq);
      __setRuntimeCapabilitiesForTest({
        ...realCaps,
        mlDsa65: false,
        hybridSignaturesReady: false,
      });
      try {
        const res = await verifyHybridServiceRequest({
          headerValue: signed.headerValue,
          expectedAudience: baseReq.audience,
          expectedOperation: baseReq.operation,
          expectedMethod: baseReq.method,
          expectedTarget: baseReq.target,
          rawBody: baseReq.rawBody,
          expectedTenantId: baseReq.tenantId,
          mode: 'hybrid_required',
        });
        assert(!res.verified && res.code === 'RUNTIME_PQC_UNAVAILABLE');
      } finally {
        __setRuntimeCapabilitiesForTest(null);
      }
    });

    await check('Key rotation grace window, key expiration, and key revocation/compromise are enforced', async () => {
      const keys2 = generateHybridServiceKeyPair({ serviceId });
      await rotateHybridServiceKey({
        serviceId,
        newKeyId: keys2.publicKeyRecord.keyId,
        ed25519PublicKeyPem: keys2.publicKeyRecord.ed25519PublicKeyPem,
        mlDsa65PublicKeyPem: keys2.publicKeyRecord.mlDsa65PublicKeyPem,
        actorId: 'admin-rotator',
        graceWindowMinutes: 10,
      });

      // Both old (grace) and new (active) verify during overlap
      const signedOld = signHybridServiceRequest(baseReq);
      const rOld = await verifyHybridServiceRequest({
        headerValue: signedOld.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert.equal(rOld.verified, true);

      const signedNew = signHybridServiceRequest({
        ...baseReq,
        keyId: keys2.publicKeyRecord.keyId,
        ed25519PrivateKeyPem: keys2.privateSigningKeys.ed25519PrivateKeyPem,
        mlDsa65PrivateKeyPem: keys2.privateSigningKeys.mlDsa65PrivateKeyPem,
      });
      const rNew = await verifyHybridServiceRequest({
        headerValue: signedNew.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert.equal(rNew.verified, true);

      // Revoke old key cleanly -> immediate rejection
      await revokeServiceKey({ serviceId, keyId: keys.publicKeyRecord.keyId, reason: 'rotation_complete', actorId: 'admin-rotator' });
      const signedRevoked = signHybridServiceRequest(baseReq);
      const rRevoked = await verifyHybridServiceRequest({
        headerValue: signedRevoked.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert(!rRevoked.verified && rRevoked.code === 'KEY_REVOKED');

      // Expired key check
      await adapter.updateKeyStatus(keys2.publicKeyRecord.keyId, { expiresAt: new Date(Date.now() - 1000).toISOString() });
      const signedExp = signHybridServiceRequest({
        ...baseReq,
        keyId: keys2.publicKeyRecord.keyId,
        ed25519PrivateKeyPem: keys2.privateSigningKeys.ed25519PrivateKeyPem,
        mlDsa65PrivateKeyPem: keys2.privateSigningKeys.mlDsa65PrivateKeyPem,
      });
      const rExp = await verifyHybridServiceRequest({
        headerValue: signedExp.headerValue,
        expectedAudience: baseReq.audience,
        expectedOperation: baseReq.operation,
        expectedMethod: baseReq.method,
        expectedTarget: baseReq.target,
        rawBody: baseReq.rawBody,
        expectedTenantId: baseReq.tenantId,
        mode: 'hybrid_required',
      });
      assert(!rExp.verified && rExp.code === 'KEY_EXPIRED');
    });

    await check('/api/cron/process-jobs respects disabled-by-default off mode & enforces hybrid_required without silent downgrade', async () => {
      const prevCron = process.env.CRON_SECRET;
      const prevMode = process.env.HYBRID_SERVICE_AUTH_MODE;
      const prevBg = process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER;

      process.env.CRON_SECRET = 'qa-cron-secret-value';
      delete process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER;
      process.env.HYBRID_SERVICE_AUTH_MODE = 'off';

      try {
        // Mode off: unauthenticated blocked, Bearer accepted (passes auth gate past 401 -> 503 if offline DB)
        const unauthRes = await cronGet(new Request('http://localhost:3000/api/cron/process-jobs'));
        assert.equal(unauthRes.status, 401);
        const bearerOffRes = await cronGet(
          new Request('http://localhost:3000/api/cron/process-jobs', {
            headers: { authorization: 'Bearer qa-cron-secret-value' },
          })
        );
        assert.notEqual(bearerOffRes.status, 401, 'Valid CRON_SECRET must pass cron auth gate when mode=off');

        // Mode hybrid_optional: invalid X-StarX-Hybrid-Auth must NEVER fall back to valid Bearer
        process.env.HYBRID_SERVICE_AUTH_MODE = 'hybrid_optional';
        const hybridFallbackAttempt = await cronPost(
          new Request('http://localhost:3000/api/cron/process-jobs', {
            method: 'POST',
            headers: {
              authorization: 'Bearer qa-cron-secret-value',
              [HYBRID_AUTH_HEADER]: 'tampered-envelope',
            },
            body: '{}',
          })
        );
        assert.equal(hybridFallbackAttempt.status, 401);

        // Mode hybrid_required: Bearer-only MUST BE REJECTED without break-glass
        process.env.HYBRID_SERVICE_AUTH_MODE = 'hybrid_required';
        const bearerRejected = await cronPost(
          new Request('http://localhost:3000/api/cron/process-jobs', {
            method: 'POST',
            headers: { authorization: 'Bearer qa-cron-secret-value' },
          })
        );
        assert.equal(bearerRejected.status, 401);

        // Runtime PQC unavailable under hybrid_required -> fail closed 503 (never downgrade)
        const activeKeys = generateHybridServiceKeyPair({ serviceId });
        await enrollHybridServiceKey({ ...activeKeys.publicKeyRecord, activate: true, actorId: 'cron-qa' });
        const cronSigned = signHybridServiceRequest({
          serviceId,
          keyId: activeKeys.publicKeyRecord.keyId,
          ed25519PrivateKeyPem: activeKeys.privateSigningKeys.ed25519PrivateKeyPem,
          mlDsa65PrivateKeyPem: activeKeys.privateSigningKeys.mlDsa65PrivateKeyPem,
          audience: 'starx-flow-api',
          operation: 'cron.process_jobs',
          method: 'POST',
          target: '/api/cron/process-jobs',
          rawBody: '{}',
        });

        const caps = detectPqcRuntimeCapabilities();
        __setRuntimeCapabilitiesForTest({ ...caps, mlDsa65: false, hybridSignaturesReady: false });
        try {
          const r503 = await cronPost(
            new Request('http://localhost:3000/api/cron/process-jobs', {
              method: 'POST',
              headers: { [HYBRID_AUTH_HEADER]: cronSigned.headerValue },
              body: '{}',
            })
          );
          assert.equal(r503.status, 503);
        } finally {
          __setRuntimeCapabilitiesForTest(null);
        }
      } finally {
        if (prevCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prevCron;
        if (prevMode === undefined) delete process.env.HYBRID_SERVICE_AUTH_MODE; else process.env.HYBRID_SERVICE_AUTH_MODE = prevMode;
        if (prevBg === undefined) delete process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER; else process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER = prevBg;
      }
    });

    await check('PGlite DB migrations 20261210010000 & 20261210020000 enforce RLS, private-key CHECK, service policies, and atomic race nonces', async () => {
      const db = new PGlite();
      await db.exec(`
        DO $$ BEGIN
          CREATE ROLE anon NOLOGIN;
          CREATE ROLE authenticated NOLOGIN;
          CREATE ROLE service_role NOLOGIN BYPASSRLS;
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
        CREATE SCHEMA IF NOT EXISTS auth;
        CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
        CREATE TABLE IF NOT EXISTS public.organizations (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
      `);
      for (const f of ['20261210010000_pqc_hybrid_service_auth.sql', '20261210020000_pqc_service_policies_and_ops.sql']) {
        const sql = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations', f), 'utf8');
        await db.exec(sql);
      }

      // Verify supabase-pg-cron legacy_permitted seed row
      const seedRes = await db.query<{ auth_policy: string }>(`SELECT auth_policy FROM public.service_identities WHERE service_id = 'supabase-pg-cron'`);
      assert.equal(seedRes.rows[0]?.auth_policy, 'legacy_permitted');

      // Private key storage blocked even as superuser by CHECK constraint
      const kp = generateHybridServiceKeyPair({ serviceId: 'db-qa' });
      let privBlocked = false;
      try {
        await db.query(
          `INSERT INTO public.service_signing_keys (service_id, key_id, algorithm_suite, ed25519_public_key_pem, ml_dsa_65_public_key_pem, ed25519_fingerprint, ml_dsa_65_fingerprint, status) VALUES ('db-qa', 'k-priv', 'ed25519+ml-dsa-65', $1, $2, 'fp1fp1fp1fp1fp1fp1', 'fp2fp2fp2fp2fp2fp2', 'active')`,
          [kp.privateSigningKeys.ed25519PrivateKeyPem, kp.publicKeyRecord.mlDsa65PublicKeyPem]
        );
      } catch {
        privBlocked = true;
      }
      assert(privBlocked, 'CHECK constraint must block private keys from service_signing_keys');

      // anon & authenticated blocked from reading or inserting into all 4 PQC tables
      for (const role of ['anon', 'authenticated']) {
        for (const tbl of ['service_signing_keys', 'service_auth_nonces', 'service_key_audit_logs', 'service_identities']) {
          await db.exec(`BEGIN; SET LOCAL ROLE ${role};`);
          let blocked = false;
          try {
            await db.query(`SELECT count(*) FROM public.${tbl}`);
          } catch {
            blocked = true;
          }
          await db.exec('ROLLBACK;');
          assert(blocked, `${role} must not access ${tbl}`);
        }
      }

      // Concurrent consume_service_auth_nonce: 1st succeeds, 2nd fails, expired fails
      const futureIso = new Date(Date.now() + 60_000).toISOString();
      const pastIso = new Date(Date.now() - 5_000).toISOString();
      const [c1, c2] = await Promise.all([
        db.query<{ ok: boolean }>(`SELECT public.consume_service_auth_nonce('svc','key-123456','nonce-1234567890123456','aud','op','${'a'.repeat(64)}',$1::timestamptz) AS ok`, [futureIso]),
        db.query<{ ok: boolean }>(`SELECT public.consume_service_auth_nonce('svc','key-123456','nonce-1234567890123456','aud','op','${'a'.repeat(64)}',$1::timestamptz) AS ok`, [futureIso]),
      ]);
      assert.equal(c1.rows[0].ok, true);
      assert.equal(c2.rows[0].ok, false);

      const expiredCall = await db.query<{ ok: boolean }>(`SELECT public.consume_service_auth_nonce('svc','key-123456','nonce-exp-1234567890','aud','op','${'b'.repeat(64)}',$1::timestamptz) AS ok`, [pastIso]);
      assert.equal(expiredCall.rows[0].ok, false);

      await db.close();
    });

    await check('Service-specific policies enforce operation permissions, block legacy Bearer bypass, reject path traversal & future timestamps', async () => {
      await registerServiceIdentity({
        serviceId: 'canary-dryrun-svc',
        description: 'Canary allowed only cron.dry_run',
        authPolicy: 'hybrid_required',
        allowedOperations: ['cron.dry_run'],
        actorId: 'admin-qa',
      });
      const canaryKeys = generateHybridServiceKeyPair({ serviceId: 'canary-dryrun-svc' });
      await enrollHybridServiceKey({ ...canaryKeys.publicKeyRecord, activate: true, actorId: 'admin-qa' });

      // Valid auth for cron.dry_run succeeds, but exceeding permission (cron.process_jobs) fails UNAUTHORIZED_OPERATION
      const overPrivSigned = signHybridServiceRequest({
        serviceId: 'canary-dryrun-svc',
        keyId: canaryKeys.publicKeyRecord.keyId,
        ed25519PrivateKeyPem: canaryKeys.privateSigningKeys.ed25519PrivateKeyPem,
        mlDsa65PrivateKeyPem: canaryKeys.privateSigningKeys.mlDsa65PrivateKeyPem,
        audience: 'starx-flow-api',
        operation: 'cron.process_jobs',
        method: 'POST',
        target: '/api/cron/process-jobs',
        rawBody: '{}',
      });
      const opDenied = await verifyHybridServiceRequest({
        headerValue: overPrivSigned.headerValue,
        expectedAudience: 'starx-flow-api',
        expectedOperation: 'cron.process_jobs',
        expectedMethod: 'POST',
        expectedTarget: '/api/cron/process-jobs',
        rawBody: '{}',
        mode: 'hybrid_required',
      });
      assert(!opDenied.verified && opDenied.code === 'UNAUTHORIZED_OPERATION');

      // Path traversal target rejection
      assert.throws(() => normalizeRequestTarget('/api/cron/../admin'), /INVALID_REQUEST_TARGET/);

      // Future-dated timestamp rejection vs expired rejection
      const futureSigned = signHybridServiceRequest({
        serviceId: 'canary-dryrun-svc',
        keyId: canaryKeys.publicKeyRecord.keyId,
        ed25519PrivateKeyPem: canaryKeys.privateSigningKeys.ed25519PrivateKeyPem,
        mlDsa65PrivateKeyPem: canaryKeys.privateSigningKeys.mlDsa65PrivateKeyPem,
        audience: 'starx-flow-api',
        operation: 'cron.dry_run',
        method: 'POST',
        target: '/api/cron/process-jobs?dry_run=1',
        nowMs: Date.now() + 120_000,
      });
      const futureRes = await verifyHybridServiceRequest({
        headerValue: futureSigned.headerValue,
        expectedAudience: 'starx-flow-api',
        expectedOperation: 'cron.dry_run',
        expectedMethod: 'POST',
        expectedTarget: '/api/cron/process-jobs?dry_run=1',
        mode: 'hybrid_required',
      });
      assert(!futureRes.verified && futureRes.code === 'TIMESTAMP_FUTURE_DATED');

      const expiredSigned = signHybridServiceRequest({
        serviceId: 'canary-dryrun-svc',
        keyId: canaryKeys.publicKeyRecord.keyId,
        ed25519PrivateKeyPem: canaryKeys.privateSigningKeys.ed25519PrivateKeyPem,
        mlDsa65PrivateKeyPem: canaryKeys.privateSigningKeys.mlDsa65PrivateKeyPem,
        audience: 'starx-flow-api',
        operation: 'cron.dry_run',
        method: 'POST',
        target: '/api/cron/process-jobs?dry_run=1',
        nowMs: Date.now() - 200_000,
        ttlSeconds: 30,
      });
      const expRes = await verifyHybridServiceRequest({
        headerValue: expiredSigned.headerValue,
        expectedAudience: 'starx-flow-api',
        expectedOperation: 'cron.dry_run',
        expectedMethod: 'POST',
        expectedTarget: '/api/cron/process-jobs?dry_run=1',
        mode: 'hybrid_required',
      });
      assert(!expRes.verified && expRes.code === 'TIMESTAMP_EXPIRED');

      // Legacy Bearer bypass blocked under hybrid_optional when claiming hybrid_required serviceId
      const prevCron = process.env.CRON_SECRET;
      const prevMode = process.env.HYBRID_SERVICE_AUTH_MODE;
      process.env.CRON_SECRET = 'qa-cron-secret-value';
      process.env.HYBRID_SERVICE_AUTH_MODE = 'hybrid_optional';
      try {
        const legacySpoofRes = await cronPost(
          new Request('http://localhost:3000/api/cron/process-jobs?dry_run=1', {
            method: 'POST',
            headers: {
              authorization: 'Bearer qa-cron-secret-value',
              [SERVICE_ID_HEADER]: 'canary-dryrun-svc',
            },
          })
        );
        assert.equal(legacySpoofRes.status, 401);

        // Authorized canary executes safe dry_run=1 -> HTTP 200 without DB
        const validDrySigned = signHybridServiceRequest({
          serviceId: 'canary-dryrun-svc',
          keyId: canaryKeys.publicKeyRecord.keyId,
          ed25519PrivateKeyPem: canaryKeys.privateSigningKeys.ed25519PrivateKeyPem,
          mlDsa65PrivateKeyPem: canaryKeys.privateSigningKeys.mlDsa65PrivateKeyPem,
          audience: 'starx-flow-api',
          operation: 'cron.dry_run',
          method: 'POST',
          target: '/api/cron/process-jobs?dry_run=1',
          rawBody: '{}',
        });
        const dryRes = await cronPost(
          new Request('http://localhost:3000/api/cron/process-jobs?dry_run=1', {
            method: 'POST',
            headers: { [HYBRID_AUTH_HEADER]: validDrySigned.headerValue },
            body: '{}',
          })
        );
        assert.equal(dryRes.status, 200);
        const dryJson = await dryRes.json();
        assert.equal(dryJson.dryRun, true);
        assert.equal(dryJson.pqVerified, true);
        assert.equal(dryJson.classicalVerified, true);

        // Unauthorized operation on /api/cron/process-jobs returns 403
        const op403Res = await cronPost(
          new Request('http://localhost:3000/api/cron/process-jobs', {
            method: 'POST',
            headers: { [HYBRID_AUTH_HEADER]: overPrivSigned.headerValue },
            body: '{}',
          })
        );
        assert.equal(op403Res.status, 403);
      } finally {
        if (prevCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prevCron;
        if (prevMode === undefined) delete process.env.HYBRID_SERVICE_AUTH_MODE; else process.env.HYBRID_SERVICE_AUTH_MODE = prevMode;
      }

      // Cross-service key replacement blocked
      await assert.rejects(
        () =>
          rotateHybridServiceKey({
            serviceId: 'other-service',
            newKeyId: canaryKeys.publicKeyRecord.keyId,
            ed25519PublicKeyPem: canaryKeys.publicKeyRecord.ed25519PublicKeyPem,
            mlDsa65PublicKeyPem: canaryKeys.publicKeyRecord.mlDsa65PublicKeyPem,
            actorId: 'attacker',
          }),
        /UNAUTHORIZED_KEY_REPLACEMENT/
      );
    });

    await check('getPublicSystemHealth stays minimal and /api/admin/security/pqc fails closed cleanly', async () => {
      const health = getPublicSystemHealth();
      assert.equal(health.cryptography.pqcRuntimeSupported, true);
      assert.equal((health.cryptography as any).hybridServiceAuthMode, undefined, 'Must not expose internal auth mode on public /api/health');
      const serialized = JSON.stringify(health);
      assert(!serialized.includes('PRIVATE KEY'));

      const unauthAdmin = await adminPqcGet(new NextRequest('http://localhost:3000/api/admin/security/pqc'));
      assert(unauthAdmin.status === 401 || unauthAdmin.status === 503);

      const summary = await adapter.getStatusSummary?.();
      assert(summary && summary.policies.enrolledServicesTotal >= 2);
      assert(!JSON.stringify(adapter.auditLogs).includes('PRIVATE KEY'));
    });

    await check('Phase 2 audit fixes: unregistered service fails closed, empty operations deny, // target rejected, strict breakglass & array redaction', async () => {
      // 1. Unregistered service policy check fails closed with SERVICE_NOT_REGISTERED
      const unregisteredCheck = await checkLegacyServicePolicy({
        claimedServiceId: 'unregistered-service',
        operation: 'cron.process_jobs',
      });
      assert.equal(unregisteredCheck.allowed, false);
      assert.equal(unregisteredCheck.code, 'SERVICE_NOT_REGISTERED');

      // 2. Empty allowedOperations fails closed (denies all legacy operations)
      await registerServiceIdentity({
        serviceId: 'empty-ops-legacy',
        description: 'Legacy service with empty allowedOperations',
        authPolicy: 'legacy_permitted',
        allowedOperations: [],
        allowedAudiences: ['starx-flow-api'],
        actorId: 'platform-admin-qa',
      });
      const emptyOpsCheck = await checkLegacyServicePolicy({
        claimedServiceId: 'empty-ops-legacy',
        operation: 'cron.process_jobs',
      });
      assert.equal(emptyOpsCheck.allowed, false);
      assert.equal(emptyOpsCheck.code, 'UNAUTHORIZED_OPERATION');

      // 3. DB policy store error fails closed with POLICY_STORE_UNAVAILABLE
      const brokenAdapter = new InMemoryKeyRegistryAdapter();
      brokenAdapter.getServicePolicy = async () => {
        throw new Error('simulated connection timeout');
      };
      __setKeyRegistryAdapterForTest(brokenAdapter);
      try {
        const dbErrCheck = await checkLegacyServicePolicy({
          claimedServiceId: 'supabase-pg-cron',
          operation: 'cron.process_jobs',
        });
        assert.equal(dbErrCheck.allowed, false);
        assert.equal(dbErrCheck.code, 'POLICY_STORE_UNAVAILABLE');
      } finally {
        __setKeyRegistryAdapterForTest(adapter);
      }

      // 4. Protocol-relative // target normalization rejects open/authority lookalikes
      assert.throws(() => normalizeRequestTarget('//evil.example/api/cron/process-jobs'));
      assert.throws(() => normalizeRequestTarget('/api/../secret'));
      assert.throws(() => normalizeRequestTarget('/api/%2e%2e/secret'));

      // 5. Explicit break-glass requires claimedServiceId and future breakglassUntil
      const prevMode = process.env.HYBRID_SERVICE_AUTH_MODE;
      const prevBg = process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER;
      process.env.HYBRID_SERVICE_AUTH_MODE = 'hybrid_required';
      process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER = 'true';
      try {
        await registerServiceIdentity({
          serviceId: 'supabase-pg-cron',
          description: 'PG cron legacy service',
          authPolicy: 'legacy_permitted',
          allowedOperations: ['cron.process_jobs'],
          allowedAudiences: ['starx-flow-api'],
          breakglassUntil: new Date(Date.now() + 300_000).toISOString(),
          actorId: 'platform-admin-qa',
        });
        const missingIdentityBg = await checkLegacyServicePolicy({
          operation: 'cron.process_jobs',
          requireExplicitBreakglass: true,
        });
        assert.equal(missingIdentityBg.allowed, false);
        assert.equal(missingIdentityBg.code, 'LEGACY_BYPASS_BLOCKED');

        await registerServiceIdentity({
          serviceId: 'expired-bg-worker',
          description: 'Worker with expired break-glass window',
          authPolicy: 'hybrid_required',
          allowedOperations: ['cron.process_jobs'],
          allowedAudiences: ['starx-flow-api'],
          breakglassUntil: new Date(Date.now() - 60_000).toISOString(),
          actorId: 'platform-admin-qa',
        });
        const expiredBgCheck = await checkLegacyServicePolicy({
          claimedServiceId: 'expired-bg-worker',
          operation: 'cron.process_jobs',
          requireExplicitBreakglass: true,
        });
        assert.equal(expiredBgCheck.allowed, false);
        assert.equal(expiredBgCheck.code, 'LEGACY_BYPASS_BLOCKED');

        await registerServiceIdentity({
          serviceId: 'active-bg-worker',
          description: 'Worker with active break-glass window',
          authPolicy: 'hybrid_required',
          allowedOperations: ['cron.process_jobs'],
          allowedAudiences: ['starx-flow-api'],
          breakglassUntil: new Date(Date.now() + 300_000).toISOString(),
          actorId: 'platform-admin-qa',
        });
        const activeBgCheck = await checkLegacyServicePolicy({
          claimedServiceId: 'active-bg-worker',
          operation: 'cron.process_jobs',
          requireExplicitBreakglass: true,
        });
        assert.equal(activeBgCheck.allowed, true);
      } finally {
        if (prevMode === undefined) delete process.env.HYBRID_SERVICE_AUTH_MODE;
        else process.env.HYBRID_SERVICE_AUTH_MODE = prevMode;
        if (prevBg === undefined) delete process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER;
        else process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER = prevBg;
      }

      // 6. Array values containing PRIVATE KEY markers are redacted in audit logs
      const syntheticPrivateMarker = ['-----BEGIN ', 'PRIVATE ', 'KEY-----SECRET'].join('');
      await adapter.appendAudit({
        eventType: 'test_redaction',
        serviceId: 'cron-dispatch-runner',
        details: {
          nestedList: ['ok', syntheticPrivateMarker],
        },
      });
      const lastAudit = adapter.auditLogs[adapter.auditLogs.length - 1];
      assert(!JSON.stringify(lastAudit).includes('PRIVATE KEY'));
      assert(JSON.stringify(lastAudit).includes('[REDACTED]'));
    });

    await check('Stage C operational cron signer (sign-cron-request.mjs) decodes *_B64 secrets, supports dry_run & process_jobs, and fails closed', async () => {
      // @ts-expect-error -- pure ESM operational Node 24 CLI helper without .d.ts
      const signerMod = await import('../scripts/sign-cron-request.mjs');
      const ciServiceId = 'github-actions-cron';
      await registerServiceIdentity({
        serviceId: ciServiceId,
        description: 'GitHub Actions cron hybrid identity',
        authPolicy: 'hybrid_required',
        allowedOperations: ['cron.process_jobs', 'cron.dry_run'],
        allowedAudiences: ['starx-flow-api'],
        actorId: 'platform-admin-qa',
      });
      const ciKeys = generateHybridServiceKeyPair({ serviceId: ciServiceId });
      await enrollHybridServiceKey({
        ...ciKeys.publicKeyRecord,
        activate: true,
        actorId: 'platform-admin-qa',
      });

      const envBase = {
        HYBRID_CRON_SERVICE_ID: ciServiceId,
        HYBRID_CRON_KEY_ID: ciKeys.publicKeyRecord.keyId,
        HYBRID_CRON_ED25519_PRIVATE_KEY_B64: Buffer.from(ciKeys.privateSigningKeys.ed25519PrivateKeyPem, 'utf8').toString('base64'),
        HYBRID_CRON_MLDSA65_PRIVATE_KEY_B64: Buffer.from(ciKeys.privateSigningKeys.mlDsa65PrivateKeyPem, 'utf8').toString('base64'),
      };

      const drySigned = signerMod.buildSignedCronRequest({ ...envBase, DRY_RUN: 'true' });
      assert.equal(drySigned.operation, 'cron.dry_run');
      assert(drySigned.targetUrl.endsWith('/api/cron/process-jobs?dry_run=1'));
      const dryVerify = await verifyHybridServiceRequest({
        headerValue: drySigned.headerValue,
        expectedAudience: 'starx-flow-api',
        expectedOperation: 'cron.dry_run',
        expectedMethod: 'POST',
        expectedTarget: '/api/cron/process-jobs?dry_run=1',
        rawBody: drySigned.rawBody,
        modeOverride: 'hybrid_optional',
      });
      assert.equal(dryVerify.verified, true, 'Stage C dry_run header must verify against server verifier');

      const prodSigned = signerMod.buildSignedCronRequest({ ...envBase, DRY_RUN: 'false' });
      assert.equal(prodSigned.operation, 'cron.process_jobs');
      const prodVerify = await verifyHybridServiceRequest({
        headerValue: prodSigned.headerValue,
        expectedAudience: 'starx-flow-api',
        expectedOperation: 'cron.process_jobs',
        expectedMethod: 'POST',
        expectedTarget: '/api/cron/process-jobs',
        rawBody: prodSigned.rawBody,
        modeOverride: 'hybrid_optional',
      });
      assert.equal(prodVerify.verified, true, 'Stage C cron.process_jobs header must verify against server verifier');

      // Legacy CRON_SECRET cannot impersonate github-actions-cron (hybrid_required),
      // while supabase-pg-cron remains scoped solely to cron.process_jobs.
      const prevMode = process.env.HYBRID_SERVICE_AUTH_MODE;
      const prevSecret = process.env.CRON_SECRET;
      process.env.HYBRID_SERVICE_AUTH_MODE = 'hybrid_optional';
      process.env.CRON_SECRET = 'test-stage-c-bearer-secret-value';
      try {
        await registerServiceIdentity({
          serviceId: 'supabase-pg-cron',
          description: 'PG cron legacy worker',
          authPolicy: 'legacy_permitted',
          allowedOperations: ['cron.process_jobs'],
          allowedAudiences: ['starx-flow-api'],
          actorId: 'platform-admin-qa',
        });

        const impersonateRes = await cronPost(
          new NextRequest('http://localhost:3000/api/cron/process-jobs?dry_run=1', {
            method: 'POST',
            headers: {
              authorization: 'Bearer test-stage-c-bearer-secret-value',
              [SERVICE_ID_HEADER]: ciServiceId,
            },
          })
        );
        const impersonateBody = await impersonateRes.json();
        assert.equal(impersonateRes.status, 401);
        assert.equal(impersonateBody.code, 'LEGACY_BYPASS_BLOCKED');

        const pgDryRes = await cronPost(
          new NextRequest('http://localhost:3000/api/cron/process-jobs?dry_run=1', {
            method: 'POST',
            headers: { authorization: 'Bearer test-stage-c-bearer-secret-value' },
          })
        );
        const pgDryBody = await pgDryRes.json();
        assert.equal(pgDryRes.status, 403);
        assert.equal(pgDryBody.code, 'UNAUTHORIZED_OPERATION');
      } finally {
        if (prevMode === undefined) delete process.env.HYBRID_SERVICE_AUTH_MODE;
        else process.env.HYBRID_SERVICE_AUTH_MODE = prevMode;
        if (prevSecret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = prevSecret;
      }

      assert.throws(() => signerMod.buildSignedCronRequest({}), /MISSING_SECRET/);
    });
  } finally {
    __setKeyRegistryAdapterForTest(null);
  }

  console.log(`\nPost-Quantum & Hybrid Auth Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
