/**
 * Real performance & resource benchmarks for StarX Flow PQC Agility & Hybrid Auth.
 * Run: npx tsx scripts/benchmark-pqc.ts
 */

import crypto from 'node:crypto';
import {
  detectPqcRuntimeCapabilities,
  generateAsymmetricKeyPair,
  openHybridEnvelope,
  sealHybridEnvelope,
  signPayload,
  verifyPayload,
} from '../src/lib/crypto/pqcAgility';
import {
  signHybridServiceRequest,
  verifyHybridServiceRequest,
} from '../src/lib/crypto/hybridAuth';
import {
  __setKeyRegistryAdapterForTest,
  enrollHybridServiceKey,
  generateHybridServiceKeyPair,
  InMemoryKeyRegistryAdapter,
} from '../src/lib/crypto/keyRegistry';

function medianAndP95(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return {
    avgMs: Number(avg.toFixed(3)),
    p50Ms: Number(p50.toFixed(3)),
    p95Ms: Number(p95.toFixed(3)),
  };
}

async function main() {
  const startCold = performance.now();
  const caps = detectPqcRuntimeCapabilities(true);
  const coldProbeMs = Number((performance.now() - startCold).toFixed(3));
  const memBefore = process.memoryUsage();

  const payload = Buffer.from(JSON.stringify({ source: 'benchmark', batchSize: 25 }), 'utf8');

  // Keygen benchmarks (25 iterations)
  const edKg: number[] = [];
  const dsaKg: number[] = [];
  const kemKg: number[] = [];
  for (let i = 0; i < 25; i++) {
    let t = performance.now();
    generateAsymmetricKeyPair('ed25519');
    edKg.push(performance.now() - t);

    t = performance.now();
    generateAsymmetricKeyPair('ml-dsa-65');
    dsaKg.push(performance.now() - t);

    t = performance.now();
    generateAsymmetricKeyPair('ml-kem-768');
    kemKg.push(performance.now() - t);
  }

  const edPair = generateAsymmetricKeyPair('ed25519');
  const dsaPair = generateAsymmetricKeyPair('ml-dsa-65');
  const kemPair = generateAsymmetricKeyPair('ml-kem-768');
  const xPair = crypto.generateKeyPairSync('x25519');
  const xPubPem = xPair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const xPrivPem = xPair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  // Sign & Verify benchmarks (100 iterations)
  const edSign: number[] = [];
  const edVerify: number[] = [];
  const dsaSign: number[] = [];
  const dsaVerify: number[] = [];
  let edSigBytes = 0;
  let dsaSigBytes = 0;

  for (let i = 0; i < 100; i++) {
    let t = performance.now();
    const sEd = signPayload('ed25519', payload, edPair.privateKeyPem);
    edSign.push(performance.now() - t);
    edSigBytes = sEd.length;

    t = performance.now();
    verifyPayload('ed25519', payload, edPair.publicKeyPem, sEd);
    edVerify.push(performance.now() - t);

    t = performance.now();
    const sDsa = signPayload('ml-dsa-65', payload, dsaPair.privateKeyPem);
    dsaSign.push(performance.now() - t);
    dsaSigBytes = sDsa.length;

    t = performance.now();
    verifyPayload('ml-dsa-65', payload, dsaPair.publicKeyPem, sDsa);
    dsaVerify.push(performance.now() - t);
  }

  // Hybrid Auth end-to-end (50 iterations)
  const adapter = new InMemoryKeyRegistryAdapter();
  __setKeyRegistryAdapterForTest(adapter);
  const hybridKeys = generateHybridServiceKeyPair({ serviceId: 'bench-worker' });
  await enrollHybridServiceKey({
    ...hybridKeys.publicKeyRecord,
    activate: true,
    actorId: 'benchmark',
  });

  const hybridSignMs: number[] = [];
  const hybridVerifyMs: number[] = [];
  let headerBytes = 0;

  for (let i = 0; i < 50; i++) {
    const tSign = performance.now();
    const signed = signHybridServiceRequest({
      serviceId: 'bench-worker',
      keyId: hybridKeys.publicKeyRecord.keyId,
      ed25519PrivateKeyPem: hybridKeys.privateSigningKeys.ed25519PrivateKeyPem,
      mlDsa65PrivateKeyPem: hybridKeys.privateSigningKeys.mlDsa65PrivateKeyPem,
      audience: 'starx-flow-api',
      operation: 'cron.process_jobs',
      method: 'POST',
      target: '/api/cron/process-jobs',
      rawBody: payload,
    });
    hybridSignMs.push(performance.now() - tSign);
    headerBytes = Buffer.byteLength(signed.headerValue, 'utf8');

    const tVer = performance.now();
    const res = await verifyHybridServiceRequest({
      headerValue: signed.headerValue,
      expectedAudience: 'starx-flow-api',
      expectedOperation: 'cron.process_jobs',
      expectedMethod: 'POST',
      expectedTarget: '/api/cron/process-jobs',
      rawBody: payload,
      mode: 'hybrid_required',
    });
    hybridVerifyMs.push(performance.now() - tVer);
    if (!res.verified) throw new Error(`Benchmark verify failed: ${res.reason}`);
  }

  // Hybrid KEM (50 iterations)
  const kemSealMs: number[] = [];
  const kemOpenMs: number[] = [];
  for (let i = 0; i < 50; i++) {
    const tS = performance.now();
    const env = sealHybridEnvelope({
      plaintext: payload,
      recipientMlKemPublicKeyPem: kemPair.publicKeyPem,
      recipientX25519PublicKeyPem: xPubPem,
      aadContext: 'bench',
    });
    kemSealMs.push(performance.now() - tS);

    const tO = performance.now();
    openHybridEnvelope({
      envelope: env,
      recipientMlKemPrivateKeyPem: kemPair.privateKeyPem,
      recipientX25519PrivateKeyPem: xPrivPem,
      aadContext: 'bench',
    });
    kemOpenMs.push(performance.now() - tO);
  }

  __setKeyRegistryAdapterForTest(null);
  const memAfter = process.memoryUsage();

  console.log(
    JSON.stringify(
      {
        runtime: { nodeVersion: caps.nodeVersion, opensslVersion: caps.opensslVersion },
        coldProbeMs,
        sizesBytes: {
          ed25519Signature: edSigBytes,
          mlDsa65Signature: dsaSigBytes,
          ed25519PublicPem: Buffer.byteLength(edPair.publicKeyPem),
          mlDsa65PublicPem: Buffer.byteLength(dsaPair.publicKeyPem),
          mlKem768PublicPem: Buffer.byteLength(kemPair.publicKeyPem),
          hybridHeaderWireBytes: headerBytes,
        },
        latency: {
          ed25519Keygen: medianAndP95(edKg),
          mlDsa65Keygen: medianAndP95(dsaKg),
          mlKem768Keygen: medianAndP95(kemKg),
          ed25519Sign: medianAndP95(edSign),
          ed25519Verify: medianAndP95(edVerify),
          mlDsa65Sign: medianAndP95(dsaSign),
          mlDsa65Verify: medianAndP95(dsaVerify),
          hybridAuthSign: medianAndP95(hybridSignMs),
          hybridAuthVerify: medianAndP95(hybridVerifyMs),
          hybridKemSeal: medianAndP95(kemSealMs),
          hybridKemOpen: medianAndP95(kemOpenMs),
        },
        memoryDeltaMb: {
          rssDeltaMb: Number(((memAfter.rss - memBefore.rss) / (1024 * 1024)).toFixed(2)),
          heapUsedDeltaMb: Number(((memAfter.heapUsed - memBefore.heapUsed) / (1024 * 1024)).toFixed(2)),
        },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
