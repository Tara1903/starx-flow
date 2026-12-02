/**
 * StarX-Flow Firebase App Check Server Verification Helper
 * Supports monitored rollout (default) and optional enforcement once
 * production Play Integrity / release fingerprints are finalized.
 * Supabase Auth + workspace membership always remain mandatory.
 */

import { createVerify, type JsonWebKey as CryptoJsonWebKey } from 'node:crypto';
import type { NextRequest } from 'next/server';

export type AppCheckMode = 'off' | 'monitor' | 'enforce';

export interface AppCheckVerificationResult {
  mode: AppCheckMode;
  status: 'verified' | 'missing' | 'invalid' | 'unconfigured' | 'skipped';
  appId?: string;
  reason?: string;
}

interface GoogleJwk {
  kid: string;
  kty: string;
  alg?: string;
  n?: string;
  e?: string;
  x5c?: string[];
}

const JWKS_URL = 'https://firebaseappcheck.googleapis.com/v1/jwks';
let cachedJwks: { keys: GoogleJwk[]; expiresAt: number } | null = null;

export function getAppCheckMode(): AppCheckMode {
  const configured = (process.env.FIREBASE_APP_CHECK_ENFORCE || '').trim().toLowerCase();
  if (configured === 'enforce') return 'enforce';
  if (configured === 'off' || configured === 'false') return 'off';
  return process.env.FIREBASE_PROJECT_NUMBER?.trim() ? 'monitor' : 'off';
}

function decodeJwtPart<T = Record<string, unknown>>(segment: string): T {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json) as T;
}

async function getAppCheckJwks(): Promise<GoogleJwk[]> {
  if (cachedJwks && cachedJwks.expiresAt > Date.now()) {
    return cachedJwks.keys;
  }
  const response = await fetch(JWKS_URL, {
    signal: AbortSignal.timeout(3500),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase App Check JWKS (${response.status})`);
  }
  const body = (await response.json()) as { keys?: GoogleJwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  cachedJwks = { keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  return keys;
}

function jwkToPublicKeyObject(jwk: GoogleJwk) {
  return {
    key: jwk as unknown as CryptoJsonWebKey,
    format: 'jwk' as const,
  };
}

export async function verifyAppCheckTokenString(
  token: string | null | undefined,
  options?: { projectNumber?: string; mode?: AppCheckMode }
): Promise<AppCheckVerificationResult> {
  const mode = options?.mode ?? getAppCheckMode();
  if (mode === 'off') {
    return { mode, status: 'skipped' };
  }

  const projectNumber = (options?.projectNumber ?? process.env.FIREBASE_PROJECT_NUMBER ?? '').trim();
  if (!projectNumber) {
    return { mode, status: 'unconfigured', reason: 'FIREBASE_PROJECT_NUMBER not configured' };
  }

  const trimmed = token?.trim();
  if (!trimmed) {
    return { mode, status: 'missing', reason: 'Missing X-Firebase-AppCheck header' };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    return { mode, status: 'invalid', reason: 'Malformed App Check JWT' };
  }

  try {
    const [headerSeg, payloadSeg, sigSeg] = parts;
    const header = decodeJwtPart<{ alg?: string; kid?: string; typ?: string }>(headerSeg);
    const payload = decodeJwtPart<{
      iss?: string;
      aud?: string | string[];
      exp?: number;
      iat?: number;
      sub?: string;
    }>(payloadSeg);

    if (header.alg !== 'RS256' || !header.kid) {
      return { mode, status: 'invalid', reason: 'Unsupported App Check token algorithm' };
    }

    const expectedIssuer = `https://firebaseappcheck.googleapis.com/${projectNumber}`;
    if (payload.iss !== expectedIssuer) {
      return { mode, status: 'invalid', reason: 'App Check issuer mismatch' };
    }

    const expectedAud = `projects/${projectNumber}`;
    const audList = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    if (!audList.includes(expectedAud)) {
      return { mode, status: 'invalid', reason: 'App Check audience mismatch' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      return { mode, status: 'invalid', reason: 'App Check token expired' };
    }

    const keys = await getAppCheckJwks();
    const key = keys.find((k) => k.kid === header.kid);
    if (!key) {
      cachedJwks = null;
      return { mode, status: 'invalid', reason: 'Matching App Check JWK not found' };
    }

    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${headerSeg}.${payloadSeg}`);
    verifier.end();
    const valid = verifier.verify(jwkToPublicKeyObject(key), Buffer.from(sigSeg, 'base64url'));
    if (!valid) {
      return { mode, status: 'invalid', reason: 'Invalid App Check token signature' };
    }

    return {
      mode,
      status: 'verified',
      appId: typeof payload.sub === 'string' ? payload.sub : undefined,
    };
  } catch (err: any) {
    return {
      mode,
      status: 'invalid',
      reason: err?.message || 'App Check verification error',
    };
  }
}

export async function verifyAppCheckRequest(req: NextRequest): Promise<{
  allowed: boolean;
  result: AppCheckVerificationResult;
}> {
  const token = req.headers.get('x-firebase-appcheck') || req.headers.get('X-Firebase-AppCheck');
  const result = await verifyAppCheckTokenString(token);

  if (result.mode === 'monitor' && (result.status === 'missing' || result.status === 'invalid')) {
    console.warn(`[FirebaseAppCheck][Monitor] ${result.status}: ${result.reason ?? 'unknown'}`);
  }

  if (result.mode === 'enforce' && result.status !== 'verified') {
    return { allowed: false, result };
  }

  return { allowed: true, result };
}
