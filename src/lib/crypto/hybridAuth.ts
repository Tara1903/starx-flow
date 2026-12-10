/**
 * StarX Flow — Hybrid Service-to-Service Authentication Protocol (`starx-hybrid-sig-v1`)
 *
 * Dual-signature internal service authentication combining:
 *   - Classical: Ed25519 (RFC 8032)
 *   - Post-Quantum: ML-DSA-65 (NIST FIPS 204)
 *
 * Security invariants:
 *   - Disabled by default (`HYBRID_SERVICE_AUTH_MODE='off'`).
 *   - Enforces service-specific authentication policy (`legacy_permitted | hybrid_enrolled | hybrid_required | suspended | revoked`),
 *     permitted operations, permitted audiences, and tenant scope.
 *   - Enrolled `hybrid_required` identities MUST pass BOTH Ed25519 and ML-DSA-65 verification.
 *   - Legacy bearer credentials cannot impersonate a `hybrid_required` identity (unless an explicit
 *     time-bounded breakglass override is active and audited).
 *   - Normalizes request targets deterministically & prevents path-traversal spoofing.
 *   - Executes structural/bounds/timestamp/target checks BEFORE DB key lookup or PQ crypto (DoS defense).
 *   - Consumes replay nonces atomically AFTER valid dual-signature verification.
 */

import crypto from 'node:crypto';
import {
  detectPqcRuntimeCapabilities,
  EXACT_ED25519_SIG_BYTES,
  EXACT_ML_DSA_65_SIG_BYTES,
  HYBRID_SIGNATURE_SUITE_V1,
  signPayload,
  verifyPayload,
} from './pqcAgility';
import {
  getKeyRegistryAdapter,
  resolveTrustedVerificationKey,
} from './keyRegistry';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY_BOUNDARY_VIOLATION: hybridAuth must never execute in browser bundles.');
}

export const HYBRID_AUTH_HEADER = 'x-starx-hybrid-auth';
export const SERVICE_ID_HEADER = 'x-starx-service-id';
export const HYBRID_AUTH_PROTOCOL_VERSION = 'v1' as const;
export const DOMAIN_SEPARATOR_V1 = 'STARX-HYBRID-AUTH-V1';
export const MAX_HYBRID_ENVELOPE_BYTES = 16 * 1024;
export const MAX_ENVELOPE_TTL_SECONDS = 300;
export const MAX_CLOCK_SKEW_SECONDS = 30;

export type HybridServiceAuthMode = 'off' | 'monitor' | 'hybrid_optional' | 'hybrid_required';

export interface HybridSignedRequestClaims {
  version: typeof HYBRID_AUTH_PROTOCOL_VERSION;
  algorithmSuite: typeof HYBRID_SIGNATURE_SUITE_V1;
  keyId: string;
  serviceId: string;
  audience: string;
  tenantId: string | null;
  operation: string;
  method: string;
  target: string;
  bodySha256: string;
  issuedAt: string;
  expiresAt: string;
  nonce: string;
}

export interface HybridAuthEnvelope extends HybridSignedRequestClaims {
  signatures: {
    ed25519B64u: string;
    mlDsa65B64u: string;
  };
}

export type HybridAuthErrorCode =
  | 'MISSING_HEADER'
  | 'OVERSIZED_ENVELOPE'
  | 'MALFORMED_ENVELOPE'
  | 'UNSUPPORTED_VERSION'
  | 'ALGORITHM_DOWNGRADE_REJECTED'
  | 'MISSING_SIGNATURE'
  | 'INVALID_SIGNATURE_LENGTH'
  | 'TIMESTAMP_INVALID'
  | 'TIMESTAMP_EXPIRED'
  | 'TIMESTAMP_FUTURE_DATED'
  | 'AUDIENCE_MISMATCH'
  | 'TENANT_MISMATCH'
  | 'OPERATION_MISMATCH'
  | 'UNAUTHORIZED_OPERATION'
  | 'METHOD_MISMATCH'
  | 'TARGET_MISMATCH'
  | 'BODY_DIGEST_MISMATCH'
  | 'KEY_NOT_FOUND'
  | 'SERVICE_IDENTITY_MISMATCH'
  | 'KEY_PENDING'
  | 'KEY_REVOKED'
  | 'KEY_COMPROMISED'
  | 'KEY_EXPIRED'
  | 'SERVICE_SUSPENDED'
  | 'SERVICE_REVOKED'
  | 'SERVICE_NOT_REGISTERED'
  | 'POLICY_STORE_UNAVAILABLE'
  | 'LEGACY_BYPASS_BLOCKED'
  | 'RUNTIME_PQC_UNAVAILABLE'
  | 'INVALID_CLASSICAL_SIGNATURE'
  | 'INVALID_PQ_SIGNATURE'
  | 'REPLAY_DETECTED'
  | 'REPLAY_STORE_UNAVAILABLE';

export type HybridAuthVerificationResult =
  | {
      verified: true;
      mode: HybridServiceAuthMode;
      serviceId: string;
      keyId: string;
      tenantId: string | null;
      operation: string;
      classicalVerified: true;
      pqVerified: true;
      latencyMs: number;
    }
  | {
      verified: false;
      mode: HybridServiceAuthMode;
      code: HybridAuthErrorCode;
      reason: string;
    };

export function getHybridServiceAuthMode(): HybridServiceAuthMode {
  const raw = (process.env.HYBRID_SERVICE_AUTH_MODE || 'off').trim().toLowerCase();
  if (raw === 'monitor' || raw === 'hybrid_optional' || raw === 'hybrid_required') {
    return raw;
  }
  return 'off';
}

export function isBreakGlassBearerAllowed(): boolean {
  return process.env.HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER === 'true';
}

export function sha256Hex(rawBody: Buffer | string): string {
  const buf = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Canonical request target normalization rejecting encoded path traversal or backslash tricks.
 */
export function normalizeRequestTarget(rawTarget: string): string {
  const trimmed = rawTarget.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    throw new Error('INVALID_REQUEST_TARGET');
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes('%2e') || trimmed.includes('..')) {
    throw new Error('INVALID_REQUEST_TARGET');
  }
  const parsed = new URL(trimmed, 'https://starx.internal');
  const collapsedPath = parsed.pathname.replace(/\/{2,}/g, '/');
  return `${collapsedPath}${parsed.search}`;
}

function lp(value: string): string {
  const bytes = Buffer.byteLength(value, 'utf8');
  return `${bytes}:${value}`;
}

export function buildHybridCanonicalTranscript(claims: HybridSignedRequestClaims): Buffer {
  const ordered = [
    DOMAIN_SEPARATOR_V1,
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
  ].join('\n');

  return Buffer.from(ordered, 'utf8');
}

export function signHybridServiceRequest(params: {
  serviceId: string;
  keyId: string;
  ed25519PrivateKeyPem: string;
  mlDsa65PrivateKeyPem: string;
  audience: string;
  tenantId?: string | null;
  operation: string;
  method: string;
  target: string;
  rawBody?: Buffer | string;
  ttlSeconds?: number;
  nonce?: string;
  nowMs?: number;
  bypassClampForTest?: boolean;
}): {
  headerValue: string;
  envelope: HybridAuthEnvelope;
  transcriptBytes: number;
} {
  const now = params.nowMs ?? Date.now();
  const requestedTtl = params.ttlSeconds ?? 120;
  const ttl =
    params.bypassClampForTest && process.env.NODE_ENV !== 'production'
      ? requestedTtl
      : Math.min(Math.max(requestedTtl, 5), MAX_ENVELOPE_TTL_SECONDS);

  const normalizedTarget = normalizeRequestTarget(params.target);

  const claims: HybridSignedRequestClaims = {
    version: HYBRID_AUTH_PROTOCOL_VERSION,
    algorithmSuite: HYBRID_SIGNATURE_SUITE_V1,
    keyId: params.keyId,
    serviceId: params.serviceId,
    audience: params.audience,
    tenantId: params.tenantId ?? null,
    operation: params.operation,
    method: params.method.toUpperCase(),
    target: normalizedTarget,
    bodySha256: sha256Hex(params.rawBody ?? ''),
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttl * 1000).toISOString(),
    nonce: params.nonce || crypto.randomBytes(24).toString('base64url'),
  };

  const transcript = buildHybridCanonicalTranscript(claims);
  const edSig = signPayload('ed25519', transcript, params.ed25519PrivateKeyPem);
  const pqSig = signPayload('ml-dsa-65', transcript, params.mlDsa65PrivateKeyPem);

  const envelope: HybridAuthEnvelope = {
    ...claims,
    signatures: {
      ed25519B64u: edSig.toString('base64url'),
      mlDsa65B64u: pqSig.toString('base64url'),
    },
  };

  const headerValue = Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
  return {
    headerValue,
    envelope,
    transcriptBytes: transcript.length,
  };
}

function isPlainString(v: unknown, min: number, max: number): v is string {
  return typeof v === 'string' && v.length >= min && v.length <= max;
}

/**
 * Fast, zero-DB / zero-PQ structural & context pre-validation before buffering HTTP request body.
 */
export function preValidateHybridAuthHeader(params: {
  headerValue: string | null | undefined;
  expectedAudience: string;
  expectedOperation: string;
  expectedMethod: string;
  expectedTarget: string;
  expectedTenantId?: string | null;
  mode?: HybridServiceAuthMode;
  nowMs?: number;
}):
  | {
      ok: true;
      parsed: any;
      edSig: Buffer;
      pqSig: Buffer;
      normalizedTarget: string;
    }
  | { ok: false; code: HybridAuthErrorCode; reason: string; parsedForAudit?: { serviceId?: string; keyId?: string; suppliedSuite?: string } } {
  if (!params.headerValue || !params.headerValue.trim()) {
    return { ok: false, code: 'MISSING_HEADER', reason: `Missing ${HYBRID_AUTH_HEADER} header` };
  }

  const rawHeader = params.headerValue.trim();
  if (Buffer.byteLength(rawHeader, 'utf8') > MAX_HYBRID_ENVELOPE_BYTES) {
    return { ok: false, code: 'OVERSIZED_ENVELOPE', reason: 'Hybrid auth envelope exceeds 16 KiB ceiling' };
  }

  let parsed: any;
  try {
    const decodedJson = Buffer.from(rawHeader, 'base64url').toString('utf8');
    parsed = JSON.parse(decodedJson);
  } catch {
    return { ok: false, code: 'MALFORMED_ENVELOPE', reason: 'Unable to decode base64url JSON hybrid auth envelope' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, code: 'MALFORMED_ENVELOPE', reason: 'Invalid envelope payload structure' };
  }

  if (parsed.version !== HYBRID_AUTH_PROTOCOL_VERSION) {
    return { ok: false, code: 'UNSUPPORTED_VERSION', reason: 'Unsupported hybrid auth version' };
  }

  if (parsed.algorithmSuite !== HYBRID_SIGNATURE_SUITE_V1) {
    return {
      ok: false,
      code: 'ALGORITHM_DOWNGRADE_REJECTED',
      reason: `Algorithm suite must strictly match "${HYBRID_SIGNATURE_SUITE_V1}"`,
      parsedForAudit: {
        serviceId: typeof parsed.serviceId === 'string' ? parsed.serviceId : 'unknown',
        keyId: typeof parsed.keyId === 'string' ? parsed.keyId : undefined,
        suppliedSuite: String(parsed.algorithmSuite ?? 'missing'),
      },
    };
  }

  if (
    !isPlainString(parsed.serviceId, 3, 120) ||
    !isPlainString(parsed.keyId, 6, 120) ||
    !isPlainString(parsed.audience, 3, 120) ||
    !isPlainString(parsed.operation, 2, 120) ||
    !isPlainString(parsed.method, 3, 16) ||
    !isPlainString(parsed.target, 1, 512) ||
    !isPlainString(parsed.bodySha256, 64, 64) ||
    !isPlainString(parsed.issuedAt, 10, 64) ||
    !isPlainString(parsed.expiresAt, 10, 64) ||
    !isPlainString(parsed.nonce, 16, 128) ||
    (parsed.tenantId !== null && parsed.tenantId !== undefined && !isPlainString(parsed.tenantId, 3, 120))
  ) {
    return { ok: false, code: 'MALFORMED_ENVELOPE', reason: 'Envelope claims failed strict schema validation' };
  }

  const sigObj = parsed.signatures;
  if (
    !sigObj ||
    typeof sigObj !== 'object' ||
    !isPlainString(sigObj.ed25519B64u, 80, 120) ||
    !isPlainString(sigObj.mlDsa65B64u, 4000, 5000)
  ) {
    return {
      ok: false,
      code: 'MISSING_SIGNATURE',
      reason: 'Both ed25519 and ml-dsa-65 signatures are mandatory for hybrid identities',
    };
  }

  const edSig = Buffer.from(sigObj.ed25519B64u, 'base64url');
  const pqSig = Buffer.from(sigObj.mlDsa65B64u, 'base64url');
  if (edSig.length !== EXACT_ED25519_SIG_BYTES || pqSig.length !== EXACT_ML_DSA_65_SIG_BYTES) {
    return {
      ok: false,
      code: 'INVALID_SIGNATURE_LENGTH',
      reason: 'Signature decoded length violates strict Ed25519 / ML-DSA-65 byte bounds',
    };
  }

  const now = params.nowMs ?? Date.now();
  const iatMs = Date.parse(parsed.issuedAt);
  const expMs = Date.parse(parsed.expiresAt);
  if (!Number.isFinite(iatMs) || !Number.isFinite(expMs) || expMs <= iatMs) {
    return { ok: false, code: 'TIMESTAMP_INVALID', reason: 'Malformed or inverted issuedAt/expiresAt window' };
  }
  if (expMs <= now) {
    return {
      ok: false,
      code: 'TIMESTAMP_EXPIRED',
      reason: 'Signed envelope has expired',
      parsedForAudit: { serviceId: parsed.serviceId, keyId: parsed.keyId },
    };
  }
  if (iatMs > now + MAX_CLOCK_SKEW_SECONDS * 1000) {
    return { ok: false, code: 'TIMESTAMP_FUTURE_DATED', reason: 'Signed envelope issuedAt is too far in the future' };
  }
  if (expMs - iatMs > MAX_ENVELOPE_TTL_SECONDS * 1000 + 1000) {
    return { ok: false, code: 'TIMESTAMP_INVALID', reason: 'Signed envelope TTL exceeds maximum allowed 300s' };
  }

  let normalizedClaimTarget: string;
  let normalizedExpectedTarget: string;
  try {
    normalizedClaimTarget = normalizeRequestTarget(parsed.target);
    normalizedExpectedTarget = normalizeRequestTarget(params.expectedTarget);
  } catch {
    return { ok: false, code: 'TARGET_MISMATCH', reason: 'Invalid or unnormalized request target' };
  }

  if (parsed.audience !== params.expectedAudience) {
    return { ok: false, code: 'AUDIENCE_MISMATCH', reason: 'Audience binding mismatch' };
  }
  if ((parsed.tenantId ?? null) !== (params.expectedTenantId ?? null)) {
    return { ok: false, code: 'TENANT_MISMATCH', reason: 'Tenant binding mismatch' };
  }
  if (parsed.operation !== params.expectedOperation) {
    return { ok: false, code: 'OPERATION_MISMATCH', reason: 'Operation binding mismatch' };
  }
  if (parsed.method.toUpperCase() !== params.expectedMethod.toUpperCase()) {
    return { ok: false, code: 'METHOD_MISMATCH', reason: 'HTTP method binding mismatch' };
  }
  if (parsed.target !== normalizedClaimTarget || normalizedClaimTarget !== normalizedExpectedTarget) {
    return { ok: false, code: 'TARGET_MISMATCH', reason: 'Request target binding mismatch' };
  }

  return { ok: true, parsed, edSig, pqSig, normalizedTarget: normalizedClaimTarget };
}

export async function verifyHybridServiceRequest(params: {
  headerValue: string | null | undefined;
  expectedAudience: string;
  expectedOperation: string;
  expectedMethod: string;
  expectedTarget: string;
  rawBody?: Buffer | string;
  expectedTenantId?: string | null;
  mode?: HybridServiceAuthMode;
  nowMs?: number;
}): Promise<HybridAuthVerificationResult> {
  const startedAt = performance.now();
  const mode = params.mode ?? getHybridServiceAuthMode();
  const adapter = getKeyRegistryAdapter();

  const pre = preValidateHybridAuthHeader(params);
  if (!pre.ok) {
    if (pre.code === 'ALGORITHM_DOWNGRADE_REJECTED' || pre.code === 'TIMESTAMP_EXPIRED') {
      await adapter.appendAudit({
        serviceId: pre.parsedForAudit?.serviceId || 'unknown',
        keyId: pre.parsedForAudit?.keyId ?? null,
        eventType: pre.code === 'ALGORITHM_DOWNGRADE_REJECTED' ? 'rejected_downgrade' : 'rejected_expired',
        details: pre.parsedForAudit?.suppliedSuite ? { suppliedSuite: pre.parsedForAudit.suppliedSuite } : undefined,
      });
    }
    return { verified: false, mode, code: pre.code, reason: pre.reason };
  }

  const { parsed, edSig, pqSig, normalizedTarget } = pre;

  const expectedDigest = sha256Hex(params.rawBody ?? '');
  if (parsed.bodySha256.toLowerCase() !== expectedDigest.toLowerCase()) {
    return { verified: false, mode, code: 'BODY_DIGEST_MISMATCH', reason: 'Request body SHA-256 digest mismatch' };
  }

  // Trusted key & policy resolution (fail closed on DB errors OR missing policy!)
  let keyCheck: Awaited<ReturnType<typeof resolveTrustedVerificationKey>>;
  let servicePolicy: Awaited<ReturnType<typeof adapter.getServicePolicy>>;
  try {
    keyCheck = await resolveTrustedVerificationKey(parsed.serviceId, parsed.keyId);
  } catch {
    return { verified: false, mode, code: 'POLICY_STORE_UNAVAILABLE', reason: 'Key verification store unavailable' };
  }

  if (!keyCheck.ok) {
    await adapter.appendAudit({
      serviceId: parsed.serviceId,
      keyId: parsed.keyId,
      eventType: `rejected_${keyCheck.code.toLowerCase()}`,
    });
    return { verified: false, mode, code: keyCheck.code, reason: `Trusted key lookup failed: ${keyCheck.code}` };
  }

  const authoritativeServiceId = keyCheck.key.serviceId;
  try {
    servicePolicy = await adapter.getServicePolicy(authoritativeServiceId);
  } catch {
    return { verified: false, mode, code: 'POLICY_STORE_UNAVAILABLE', reason: 'Service policy store unavailable' };
  }

  if (!servicePolicy) {
    await adapter.appendAudit({ serviceId: authoritativeServiceId, keyId: parsed.keyId, eventType: 'rejected_unregistered_service' });
    return {
      verified: false,
      mode,
      code: 'SERVICE_NOT_REGISTERED',
      reason: 'Service identity policy is not registered',
    };
  }

  if (servicePolicy.authPolicy === 'revoked') {
    await adapter.appendAudit({ serviceId: authoritativeServiceId, keyId: parsed.keyId, eventType: 'rejected_service_revoked' });
    return { verified: false, mode, code: 'SERVICE_REVOKED', reason: 'Service identity has been revoked' };
  }
  if (servicePolicy.authPolicy === 'suspended') {
    await adapter.appendAudit({ serviceId: authoritativeServiceId, keyId: parsed.keyId, eventType: 'rejected_service_suspended' });
    return { verified: false, mode, code: 'SERVICE_SUSPENDED', reason: 'Service identity is suspended' };
  }
  if (!servicePolicy.allowedAudiences.includes(parsed.audience)) {
    return { verified: false, mode, code: 'AUDIENCE_MISMATCH', reason: 'Audience not permitted by service policy' };
  }
  if (servicePolicy.allowedOrganizationId && servicePolicy.allowedOrganizationId !== (parsed.tenantId ?? null)) {
    return { verified: false, mode, code: 'TENANT_MISMATCH', reason: 'Tenant outside service policy scope' };
  }

  const caps = detectPqcRuntimeCapabilities();
  if (!caps.hybridSignaturesReady) {
    await adapter.appendAudit({
      serviceId: authoritativeServiceId,
      keyId: parsed.keyId,
      eventType: 'downgrade_blocked_runtime_pqc_unavailable',
      details: { nodeVersion: caps.nodeVersion, opensslVersion: caps.opensslVersion },
    });
    return {
      verified: false,
      mode,
      code: 'RUNTIME_PQC_UNAVAILABLE',
      reason: 'Runtime lacks native ML-DSA-65/Ed25519 support; refusing to downgrade enrolled hybrid identity',
    };
  }

  const claims: HybridSignedRequestClaims = {
    version: parsed.version,
    algorithmSuite: parsed.algorithmSuite,
    keyId: parsed.keyId,
    serviceId: authoritativeServiceId,
    audience: parsed.audience,
    tenantId: parsed.tenantId ?? null,
    operation: parsed.operation,
    method: parsed.method.toUpperCase(),
    target: normalizedTarget,
    bodySha256: parsed.bodySha256.toLowerCase(),
    issuedAt: parsed.issuedAt,
    expiresAt: parsed.expiresAt,
    nonce: parsed.nonce,
  };
  const transcript = buildHybridCanonicalTranscript(claims);

  const classicalOk = verifyPayload('ed25519', transcript, keyCheck.key.ed25519PublicKeyPem, edSig);
  if (!classicalOk) {
    await adapter.appendAudit({ serviceId: authoritativeServiceId, keyId: parsed.keyId, eventType: 'rejected_classical_sig' });
    return { verified: false, mode, code: 'INVALID_CLASSICAL_SIGNATURE', reason: 'Ed25519 signature verification failed' };
  }

  const pqOk = verifyPayload('ml-dsa-65', transcript, keyCheck.key.mlDsa65PublicKeyPem, pqSig);
  if (!pqOk) {
    await adapter.appendAudit({ serviceId: authoritativeServiceId, keyId: parsed.keyId, eventType: 'rejected_pq_sig' });
    return { verified: false, mode, code: 'INVALID_PQ_SIGNATURE', reason: 'ML-DSA-65 signature verification failed' };
  }

  if (!servicePolicy.allowedOperations.includes(claims.operation)) {
    await adapter.appendAudit({
      serviceId: authoritativeServiceId,
      keyId: parsed.keyId,
      eventType: 'rejected_unauthorized_operation',
      details: { operation: claims.operation },
    });
    return {
      verified: false,
      mode,
      code: 'UNAUTHORIZED_OPERATION',
      reason: `Authenticated service "${authoritativeServiceId}" is not permitted for operation "${claims.operation}"`,
    };
  }

  // Atomic nonce consumption strictly AFTER valid dual-signature & authorization proof
  let nonceFresh = false;
  try {
    nonceFresh = await adapter.consumeNonceAtomic({
      serviceId: claims.serviceId,
      keyId: claims.keyId,
      nonce: claims.nonce,
      audience: claims.audience,
      operation: claims.operation,
      requestDigest: claims.bodySha256,
      expiresAt: claims.expiresAt,
    });
  } catch {
    return {
      verified: false,
      mode,
      code: 'REPLAY_STORE_UNAVAILABLE',
      reason: 'Replay protection store unavailable',
    };
  }

  if (!nonceFresh) {
    await adapter.appendAudit({ serviceId: claims.serviceId, keyId: claims.keyId, eventType: 'rejected_replay' });
    return { verified: false, mode, code: 'REPLAY_DETECTED', reason: 'Replay attempt detected: nonce already consumed' };
  }

  await adapter.appendAudit({
    serviceId: claims.serviceId,
    keyId: claims.keyId,
    eventType: 'verified',
    details: { operation: claims.operation, audience: claims.audience },
  });

  return {
    verified: true,
    mode,
    serviceId: claims.serviceId,
    keyId: claims.keyId,
    tenantId: claims.tenantId,
    operation: claims.operation,
    classicalVerified: true,
    pqVerified: true,
    latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
  };
}

/**
 * Fail-closed legacy bearer policy evaluation.
 * Never permits legacy Bearer when policy lookup fails or identity is unregistered/hybrid_required.
 */
export async function checkLegacyServicePolicy(params: {
  claimedServiceId?: string | null;
  operation: string;
  requireExplicitBreakglass?: boolean;
}): Promise<{ allowed: boolean; status: number; code?: HybridAuthErrorCode; reason?: string; serviceId: string }> {
  const serviceId = (params.claimedServiceId || 'supabase-pg-cron').trim();
  const adapter = getKeyRegistryAdapter();

  let policy: Awaited<ReturnType<typeof adapter.getServicePolicy>>;
  try {
    policy = await adapter.getServicePolicy(serviceId);
  } catch {
    return {
      allowed: false,
      status: 503,
      code: 'POLICY_STORE_UNAVAILABLE',
      reason: 'Service policy store unavailable',
      serviceId,
    };
  }

  if (!policy) {
    return {
      allowed: false,
      status: 401,
      code: 'SERVICE_NOT_REGISTERED',
      reason: 'Service identity is not registered',
      serviceId,
    };
  }

  if (policy.authPolicy === 'revoked') {
    return { allowed: false, status: 401, code: 'SERVICE_REVOKED', reason: 'Service identity revoked', serviceId };
  }
  if (policy.authPolicy === 'suspended') {
    return { allowed: false, status: 401, code: 'SERVICE_SUSPENDED', reason: 'Service identity suspended', serviceId };
  }

  if (params.requireExplicitBreakglass || policy.authPolicy === 'hybrid_required') {
    const breakglassActive =
      isBreakGlassBearerAllowed() &&
      Boolean(params.claimedServiceId) &&
      Boolean(policy.breakglassUntil && Date.parse(policy.breakglassUntil) > Date.now());
    if (!breakglassActive) {
      await adapter.appendAudit({
        serviceId,
        eventType: 'downgrade_blocked_legacy_bearer',
        details: { operation: params.operation },
      });
      return {
        allowed: false,
        status: 401,
        code: 'LEGACY_BYPASS_BLOCKED',
        reason: `Legacy bearer authentication cannot be used for "${serviceId}"`,
        serviceId,
      };
    }
    await adapter.appendAudit({
      serviceId,
      eventType: 'breakglass_bearer_used',
      details: { operation: params.operation, breakglassUntil: policy.breakglassUntil },
    });
  }

  if (!policy.allowedOperations.includes(params.operation)) {
    return {
      allowed: false,
      status: 403,
      code: 'UNAUTHORIZED_OPERATION',
      reason: `Service "${serviceId}" is not permitted for operation "${params.operation}"`,
      serviceId,
    };
  }

  return { allowed: true, status: 200, serviceId };
}
