#!/usr/bin/env node
/**
 * StarX Flow — Operational Hybrid Post-Quantum Cron Signer (`starx-hybrid-sig-v1`)
 *
 * Pure Node 24+ ES module used by GitHub Actions (`cron-process-jobs.yml`)
 * to authenticate against POST /api/cron/process-jobs using independent
 * Ed25519 (RFC 8032) + ML-DSA-65 (NIST FIPS 204) dual signatures.
 *
 * Security invariants:
 *   - Never prints private keys, signed headers, signatures, or bearer secrets.
 *   - Fails closed if any HYBRID_CRON_* secret is absent or malformed (no bearer fallback).
 *   - Deterministic length-prefixed transcript matching src/lib/crypto/hybridAuth.ts.
 */

import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const BASE_URL = process.env.STARX_CRON_TARGET_URL || 'https://starx-flow.runs-on.dev/api/cron/process-jobs';
const AUDIENCE = process.env.STARX_HYBRID_AUDIENCE || 'starx-flow-api';

function lp(value) {
  return `${Buffer.byteLength(value, 'utf8')}:${value}`;
}

export function buildCanonicalTranscript(claims) {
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

export function decodePrivateKeyB64(b64Value, label) {
  const cleaned = (b64Value || '').trim();
  if (!cleaned) {
    throw new Error(`MISSING_SECRET:${label}`);
  }
  const pem = Buffer.from(cleaned, 'base64').toString('utf8').trim();
  if (!pem.includes('BEGIN PRIVATE KEY')) {
    throw new Error(`INVALID_PRIVATE_KEY_FORMAT:${label}`);
  }
  return pem;
}

export function buildSignedCronRequest(env = process.env) {
  const isDryRun = String(env.DRY_RUN || '').toLowerCase() === 'true' || env.DRY_RUN === '1';
  const isFallbackOnly = String(env.FALLBACK_ONLY || '').toLowerCase() === 'true' || env.FALLBACK_ONLY === '1';
  const baseUrl = new URL(env.STARX_CRON_TARGET_URL || BASE_URL);
  if (isDryRun && !baseUrl.searchParams.has('dry_run')) {
    baseUrl.searchParams.set('dry_run', '1');
  }

  const operation = env.STARX_HYBRID_OPERATION || (isDryRun ? 'cron.dry_run' : 'cron.process_jobs');
  const serviceId = (env.HYBRID_CRON_SERVICE_ID || '').trim();
  const keyId = (env.HYBRID_CRON_KEY_ID || '').trim();

  if (!serviceId) throw new Error('MISSING_SECRET:HYBRID_CRON_SERVICE_ID');
  if (!keyId) throw new Error('MISSING_SECRET:HYBRID_CRON_KEY_ID');

  const edPrivPem = decodePrivateKeyB64(
    env.HYBRID_CRON_ED25519_PRIVATE_KEY_B64,
    'HYBRID_CRON_ED25519_PRIVATE_KEY_B64'
  );
  const mlDsaPrivPem = decodePrivateKeyB64(
    env.HYBRID_CRON_MLDSA65_PRIVATE_KEY_B64,
    'HYBRID_CRON_MLDSA65_PRIVATE_KEY_B64'
  );

  const rawBody = JSON.stringify({
    source: serviceId,
    dispatchId: crypto.randomUUID(),
    dryRun: isDryRun,
    ...(isFallbackOnly && !isDryRun ? { fallbackOnly: true } : {}),
    triggeredAt: new Date().toISOString(),
  });

  const now = Date.now();
  const claims = {
    version: 'v1',
    algorithmSuite: 'ed25519+ml-dsa-65',
    keyId,
    serviceId,
    audience: env.STARX_HYBRID_AUDIENCE || AUDIENCE,
    tenantId: null,
    operation,
    method: 'POST',
    target: `${baseUrl.pathname}${baseUrl.search}`,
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

  return {
    targetUrl: baseUrl.toString(),
    operation,
    serviceId,
    keyId,
    isDryRun,
    rawBody,
    headerValue: Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url'),
  };
}

async function main() {
  const signed = buildSignedCronRequest(process.env);
  console.log(
    `[CronSigner] Dispatching hybrid-signed request (dispatchId=${JSON.parse(signed.rawBody).dispatchId}, serviceId=${signed.serviceId}, op=${signed.operation}, dryRun=${signed.isDryRun})`
  );

  const res = await fetch(signed.targetUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-starx-hybrid-auth': signed.headerValue,
    },
    body: signed.rawBody,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  console.log(`[CronSigner] HTTP ${res.status}: ${text.slice(0, 500)}`);
  if (!res.ok) {
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('[CronSigner] Fatal error:', err?.message || 'request_failed');
    process.exit(1);
  });
}
