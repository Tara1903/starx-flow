#!/usr/bin/env node
/**
 * StarX Flow — Operational Hybrid Post-Quantum Cron Signer (`starx-hybrid-sig-v1`)
 *
 * Pure Node 24+ ES module (no TypeScript build required) used by GitHub Actions
 * or internal Node service workers to authenticate against POST /api/cron/process-jobs
 * using independent Ed25519 + NIST FIPS 204 ML-DSA-65 dual signatures.
 *
 * Security invariants:
 *   - Never prints private keys, headers, or bearer credentials.
 *   - Deterministic length-prefixed transcript matching src/lib/crypto/hybridAuth.ts.
 *   - Falls back to CRON_SECRET Bearer ONLY when hybrid signing credentials are not yet configured.
 */

import crypto from 'node:crypto';

const TARGET_URL = process.env.STARX_CRON_TARGET_URL || 'https://starx-flow.runs-on.dev/api/cron/process-jobs';
const AUDIENCE = process.env.STARX_HYBRID_AUDIENCE || 'starx-flow-api';
const OPERATION = process.env.STARX_HYBRID_OPERATION || 'cron.process_jobs';

const serviceId = (process.env.HYBRID_CRON_SERVICE_ID || '').trim();
const keyId = (process.env.HYBRID_CRON_KEY_ID || '').trim();
const edPrivPem = (process.env.HYBRID_CRON_ED25519_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
const mlDsaPrivPem = (process.env.HYBRID_CRON_ML_DSA_65_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
const cronSecret = (process.env.CRON_SECRET || '').trim();

function lp(value) {
  return `${Buffer.byteLength(value, 'utf8')}:${value}`;
}

function buildCanonicalTranscript(claims) {
  return Buffer.from(
    [
      'STARX-HYBRID-AUTH-V1',
      lp(claims.version),
      lp(claims.algorithmSuite),
      lp(claims.serviceId),
      lp(claims.keyId),
      lp(claims.audience),
      lp(claims.tenantId ?? '-'),
      lp(claims.operation),
      lp(claims.method.toUpperCase()),
      lp(claims.target),
      lp(claims.bodySha256.toLowerCase()),
      lp(claims.issuedAt),
      lp(claims.expiresAt),
      lp(claims.nonce),
    ].join('\n'),
    'utf8'
  );
}

async function main() {
  const url = new URL(TARGET_URL);
  const targetPath = `${url.pathname}${url.search}`;
  const rawBody = JSON.stringify({
    source: serviceId || 'github_actions_cron',
    triggeredAt: new Date().toISOString(),
  });

  const headers = {
    'Content-Type': 'application/json',
  };

  const hasHybridKeys = Boolean(serviceId && keyId && edPrivPem && mlDsaPrivPem);

  if (hasHybridKeys) {
    const now = Date.now();
    const claims = {
      version: 'v1',
      algorithmSuite: 'ed25519+ml-dsa-65',
      keyId,
      serviceId,
      audience: AUDIENCE,
      tenantId: null,
      operation: OPERATION,
      method: 'POST',
      target: targetPath,
      bodySha256: crypto.createHash('sha256').update(rawBody, 'utf8').digest('hex'),
      issuedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 120 * 1000).toISOString(),
      nonce: crypto.randomBytes(24).toString('base64url'),
    };

    const transcript = buildCanonicalTranscript(claims);
    const edSig = crypto.sign(null, transcript, crypto.createPrivateKey(edPrivPem));
    const pqSig = crypto.sign(null, transcript, crypto.createPrivateKey(mlDsaPrivPem));

    const envelope = {
      ...claims,
      signatures: {
        ed25519B64u: edSig.toString('base64url'),
        mlDsa65B64u: pqSig.toString('base64url'),
      },
    };
    headers['x-starx-hybrid-auth'] = Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
    console.log(`[CronSigner] Dispatching hybrid-signed request (serviceId=${serviceId}, keyId=${keyId}, op=${OPERATION})`);
  } else if (cronSecret) {
    headers['Authorization'] = `Bearer ${cronSecret}`;
    console.log('[CronSigner] Hybrid runner secrets not configured; dispatching with CRON_SECRET Bearer.');
  } else {
    console.log('::notice::Neither hybrid cron secrets nor CRON_SECRET are set; skipping external cron trigger.');
    process.exit(0);
  }

  const res = await fetch(TARGET_URL, {
    method: 'POST',
    headers,
    body: rawBody,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  console.log(`[CronSigner] HTTP ${res.status}: ${text.slice(0, 500)}`);
  if (!res.ok) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[CronSigner] Fatal error:', err?.message || 'request_failed');
  process.exit(1);
});
