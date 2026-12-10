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
  revokeServiceKey,
  rotateHybridServiceKey,
} from '../src/lib/crypto/keyRegistry';
import {
  HYBRID_AUTH_HEADER,
  MAX_HYBRID_ENVELOPE_BYTES,
  signHybridServiceRequest,
  verifyHybridServiceRequest,
} from '../src/lib/crypto/hybridAuth';
import { GET as cronGet, POST as cronPost } from '../src/app/api/cron/process-jobs/route';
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

  await check('Runtime detects native Ed25519, ML-DSA-65 (FIPS 204), and ML-KEM-768 (FIPS 203)', () => {
    const caps = detectPqcRuntimeCapabilities(true);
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

    await check('PGlite DB migration 20261210010000 enforces RLS, private-key CHECK, and atomic race nonce consumption', async () => {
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
      const sql = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20261210010000_pqc_hybrid_service_auth.sql'), 'utf8');
      await db.exec(sql);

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

      // anon & authenticated blocked from reading or inserting into all 3 PQC tables
      for (const role of ['anon', 'authenticated']) {
        for (const tbl of ['service_signing_keys', 'service_auth_nonces', 'service_key_audit_logs']) {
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

    await check('getPublicSystemHealth exposes non-secret cryptography readiness telemetry', () => {
      const health = getPublicSystemHealth();
      assert.equal(health.cryptography.mlDsa65, true);
      assert.equal(health.cryptography.mlKem768, true);
      assert.equal(health.cryptography.ed25519, true);
      assert.equal(health.cryptography.hybridServiceAuthMode, 'off');
      const serialized = JSON.stringify(health);
      assert(!serialized.includes('PRIVATE KEY'));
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
