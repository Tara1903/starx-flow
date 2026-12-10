/**
 * StarX Flow — Hybrid Service Key Lifecycle & Replay Nonce Registry (Server-Only)
 *
 * Manages authorization, enrollment, activation, rotation, revocation, expiration,
 * compromise handling, audit logging, and atomic replay-nonce consumption.
 *
 * Security invariants:
 *   - Server-only: throws immediately in browser runtimes.
 *   - Public keys ONLY are stored in `public.service_signing_keys`.
 *   - Private signing keys never enter DB rows, browser bundles, logs, or API responses.
 */

import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  computePublicKeyFingerprint,
  generateAsymmetricKeyPair,
  HYBRID_SIGNATURE_SUITE_V1,
} from './pqcAgility';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY_BOUNDARY_VIOLATION: keyRegistry must never execute in browser bundles.');
}

export type ServiceKeyStatus = 'pending' | 'active' | 'rotated' | 'revoked' | 'compromised' | 'expired';

export interface TrustedServiceSigningKey {
  serviceId: string;
  keyId: string;
  organizationId: string | null;
  algorithmSuite: typeof HYBRID_SIGNATURE_SUITE_V1;
  ed25519PublicKeyPem: string;
  mlDsa65PublicKeyPem: string;
  ed25519Fingerprint: string;
  mlDsa65Fingerprint: string;
  status: ServiceKeyStatus;
  activatedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  revocationReason: string | null;
  createdAt: string;
}

export interface GeneratedHybridServiceKeys {
  publicKeyRecord: Omit<TrustedServiceSigningKey, 'status' | 'activatedAt' | 'revokedAt' | 'revocationReason' | 'createdAt'>;
  privateSigningKeys: {
    serviceId: string;
    keyId: string;
    algorithmSuite: typeof HYBRID_SIGNATURE_SUITE_V1;
    ed25519PrivateKeyPem: string;
    mlDsa65PrivateKeyPem: string;
  };
}

export interface KeyRegistryAdapter {
  getKey(serviceId: string, keyId: string): Promise<TrustedServiceSigningKey | null>;
  upsertKey(record: TrustedServiceSigningKey): Promise<void>;
  updateKeyStatus(
    keyId: string,
    patch: Partial<Pick<TrustedServiceSigningKey, 'status' | 'activatedAt' | 'expiresAt' | 'revokedAt' | 'revocationReason'>>
  ): Promise<void>;
  listServiceKeys(serviceId: string): Promise<TrustedServiceSigningKey[]>;
  consumeNonceAtomic(params: {
    serviceId: string;
    keyId: string;
    nonce: string;
    audience: string;
    operation: string;
    requestDigest: string;
    expiresAt: string;
  }): Promise<boolean>;
  appendAudit(entry: {
    serviceId: string;
    keyId?: string | null;
    eventType: string;
    actorId?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void>;
}

// Hermetic in-memory store (used only when explicit test adapter is activated)
export class InMemoryKeyRegistryAdapter implements KeyRegistryAdapter {
  private keys = new Map<string, TrustedServiceSigningKey>();
  private consumedNonces = new Set<string>();
  public auditLogs: Array<{
    serviceId: string;
    keyId?: string | null;
    eventType: string;
    actorId?: string | null;
    details?: Record<string, unknown>;
    createdAt: string;
  }> = [];

  async getKey(serviceId: string, keyId: string): Promise<TrustedServiceSigningKey | null> {
    const rec = this.keys.get(keyId);
    if (!rec || rec.serviceId !== serviceId) return null;
    return { ...rec };
  }

  async upsertKey(record: TrustedServiceSigningKey): Promise<void> {
    this.keys.set(record.keyId, { ...record });
  }

  async updateKeyStatus(
    keyId: string,
    patch: Partial<Pick<TrustedServiceSigningKey, 'status' | 'activatedAt' | 'expiresAt' | 'revokedAt' | 'revocationReason'>>
  ): Promise<void> {
    const existing = this.keys.get(keyId);
    if (!existing) throw new Error(`KEY_NOT_FOUND: ${keyId}`);
    this.keys.set(keyId, { ...existing, ...patch });
  }

  async listServiceKeys(serviceId: string): Promise<TrustedServiceSigningKey[]> {
    return Array.from(this.keys.values())
      .filter((k) => k.serviceId === serviceId)
      .map((k) => ({ ...k }));
  }

  async consumeNonceAtomic(params: {
    serviceId: string;
    keyId: string;
    nonce: string;
    expiresAt: string;
  }): Promise<boolean> {
    if (Date.parse(params.expiresAt) <= Date.now()) {
      return false;
    }
    const composite = `${params.serviceId}:${params.keyId}:${params.nonce}`;
    if (this.consumedNonces.has(composite)) {
      return false;
    }
    this.consumedNonces.add(composite);
    return true;
  }

  async appendAudit(entry: {
    serviceId: string;
    keyId?: string | null;
    eventType: string;
    actorId?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void> {
    this.auditLogs.push({ ...entry, createdAt: new Date().toISOString() });
  }
}

class SupabaseKeyRegistryAdapter implements KeyRegistryAdapter {
  private mapRow(row: any): TrustedServiceSigningKey {
    return {
      serviceId: row.service_id,
      keyId: row.key_id,
      organizationId: row.organization_id ?? null,
      algorithmSuite: row.algorithm_suite,
      ed25519PublicKeyPem: row.ed25519_public_key_pem,
      mlDsa65PublicKeyPem: row.ml_dsa_65_public_key_pem,
      ed25519Fingerprint: row.ed25519_fingerprint,
      mlDsa65Fingerprint: row.ml_dsa_65_fingerprint,
      status: row.status,
      activatedAt: row.activated_at ?? null,
      expiresAt: row.expires_at ?? null,
      revokedAt: row.revoked_at ?? null,
      revocationReason: row.revocation_reason ?? null,
      createdAt: row.created_at,
    };
  }

  async getKey(serviceId: string, keyId: string): Promise<TrustedServiceSigningKey | null> {
    // Also support read-only env trust anchors if DB is unconfigured in offline environments
    const envAnchors = readEnvTrustAnchors();
    const envMatch = envAnchors.find((k) => k.serviceId === serviceId && k.keyId === keyId);
    if (envMatch) return envMatch;

    if (!isSupabaseAdminConfigured) return null;
    const { data, error } = await supabaseAdmin
      .from('service_signing_keys')
      .select('*')
      .eq('service_id', serviceId)
      .eq('key_id', keyId)
      .maybeSingle();
    if (error || !data) return null;
    return this.mapRow(data);
  }

  async upsertKey(record: TrustedServiceSigningKey): Promise<void> {
    if (!isSupabaseAdminConfigured) {
      throw new Error('SUPABASE_ADMIN_UNCONFIGURED: Cannot persist service signing keys.');
    }
    const { error } = await supabaseAdmin.from('service_signing_keys').upsert(
      {
        service_id: record.serviceId,
        key_id: record.keyId,
        organization_id: record.organizationId,
        algorithm_suite: record.algorithmSuite,
        ed25519_public_key_pem: record.ed25519PublicKeyPem,
        ml_dsa_65_public_key_pem: record.mlDsa65PublicKeyPem,
        ed25519_fingerprint: record.ed25519Fingerprint,
        ml_dsa_65_fingerprint: record.mlDsa65Fingerprint,
        status: record.status,
        activated_at: record.activatedAt,
        expires_at: record.expiresAt,
        revoked_at: record.revokedAt,
        revocation_reason: record.revocationReason,
      },
      { onConflict: 'key_id' }
    );
    if (error) throw new Error(`KEY_ENROLLMENT_FAILED: ${error.message}`);
  }

  async updateKeyStatus(
    keyId: string,
    patch: Partial<Pick<TrustedServiceSigningKey, 'status' | 'activatedAt' | 'expiresAt' | 'revokedAt' | 'revocationReason'>>
  ): Promise<void> {
    if (!isSupabaseAdminConfigured) {
      throw new Error('SUPABASE_ADMIN_UNCONFIGURED');
    }
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.activatedAt !== undefined) dbPatch.activated_at = patch.activatedAt;
    if (patch.expiresAt !== undefined) dbPatch.expires_at = patch.expiresAt;
    if (patch.revokedAt !== undefined) dbPatch.revoked_at = patch.revokedAt;
    if (patch.revocationReason !== undefined) dbPatch.revocation_reason = patch.revocationReason;

    const { error } = await supabaseAdmin.from('service_signing_keys').update(dbPatch).eq('key_id', keyId);
    if (error) throw new Error(`KEY_STATUS_UPDATE_FAILED: ${error.message}`);
  }

  async listServiceKeys(serviceId: string): Promise<TrustedServiceSigningKey[]> {
    if (!isSupabaseAdminConfigured) return readEnvTrustAnchors().filter((k) => k.serviceId === serviceId);
    const { data, error } = await supabaseAdmin
      .from('service_signing_keys')
      .select('*')
      .eq('service_id', serviceId)
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map((r) => this.mapRow(r));
  }

  async consumeNonceAtomic(params: {
    serviceId: string;
    keyId: string;
    nonce: string;
    audience: string;
    operation: string;
    requestDigest: string;
    expiresAt: string;
  }): Promise<boolean> {
    if (!isSupabaseAdminConfigured) {
      throw new Error('REPLAY_PROTECTION_UNAVAILABLE: Database required for atomic nonce consumption.');
    }
    const { data, error } = await supabaseAdmin.rpc('consume_service_auth_nonce', {
      p_service_id: params.serviceId,
      p_key_id: params.keyId,
      p_nonce: params.nonce,
      p_audience: params.audience,
      p_operation: params.operation,
      p_request_digest: params.requestDigest,
      p_expires_at: params.expiresAt,
    });
    if (error) {
      throw new Error(`NONCE_CONSUME_ERROR: ${error.message}`);
    }
    return data === true;
  }

  async appendAudit(entry: {
    serviceId: string;
    keyId?: string | null;
    eventType: string;
    actorId?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void> {
    if (!isSupabaseAdminConfigured) return;
    await supabaseAdmin
      .from('service_key_audit_logs')
      .insert({
        service_id: entry.serviceId,
        key_id: entry.keyId ?? null,
        event_type: entry.eventType,
        actor_id: entry.actorId ?? null,
        details: entry.details ?? {},
      })
      .then(() => undefined, () => undefined);
  }
}

function readEnvTrustAnchors(): TrustedServiceSigningKey[] {
  const raw = process.env.HYBRID_SERVICE_TRUST_ANCHORS_JSON?.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const defaultAdapter = new SupabaseKeyRegistryAdapter();
let overrideAdapterForTest: KeyRegistryAdapter | null = null;

export function __setKeyRegistryAdapterForTest(adapter: KeyRegistryAdapter | null): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Cannot override key registry adapter in production.');
  }
  overrideAdapterForTest = adapter;
}

export function getKeyRegistryAdapter(): KeyRegistryAdapter {
  return overrideAdapterForTest || defaultAdapter;
}

function assertPublicKeyOnly(pem: string, expectedType: 'ed25519' | 'ml-dsa-65'): string {
  if (!pem || pem.includes('PRIVATE KEY')) {
    throw new Error('PRIVATE_KEY_REJECTED: Private key material must never be stored in public key registry.');
  }
  const keyObj = crypto.createPublicKey(pem);
  if (keyObj.asymmetricKeyType !== expectedType) {
    throw new Error(`KEY_TYPE_MISMATCH: expected ${expectedType}, got ${keyObj.asymmetricKeyType}`);
  }
  return computePublicKeyFingerprint(pem);
}

/**
 * Generates an independent hybrid signing keypair set (Ed25519 + NIST FIPS 204 ML-DSA-65).
 * Caller must store `privateSigningKeys` in secure server secrets (never DB, browser, or git).
 */
export function generateHybridServiceKeyPair(params: {
  serviceId: string;
  keyId?: string;
  organizationId?: string | null;
  expiresInDays?: number;
}): GeneratedHybridServiceKeys {
  const ed = generateAsymmetricKeyPair('ed25519');
  const mldsa = generateAsymmetricKeyPair('ml-dsa-65');
  const suffix = crypto.randomBytes(6).toString('hex');
  const keyId = params.keyId || `hk_${params.serviceId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${suffix}`;
  const expiresAt = params.expiresInDays
    ? new Date(Date.now() + params.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  return {
    publicKeyRecord: {
      serviceId: params.serviceId,
      keyId,
      organizationId: params.organizationId ?? null,
      algorithmSuite: HYBRID_SIGNATURE_SUITE_V1,
      ed25519PublicKeyPem: ed.publicKeyPem,
      mlDsa65PublicKeyPem: mldsa.publicKeyPem,
      ed25519Fingerprint: ed.fingerprintSha256,
      mlDsa65Fingerprint: mldsa.fingerprintSha256,
      expiresAt,
    },
    privateSigningKeys: {
      serviceId: params.serviceId,
      keyId,
      algorithmSuite: HYBRID_SIGNATURE_SUITE_V1,
      ed25519PrivateKeyPem: ed.privateKeyPem,
      mlDsa65PrivateKeyPem: mldsa.privateKeyPem,
    },
  };
}

export async function enrollHybridServiceKey(params: {
  serviceId: string;
  keyId: string;
  organizationId?: string | null;
  ed25519PublicKeyPem: string;
  mlDsa65PublicKeyPem: string;
  activate?: boolean;
  expiresAt?: string | null;
  actorId: string;
}): Promise<TrustedServiceSigningKey> {
  if (!params.actorId || params.actorId.trim().length < 2) {
    throw new Error('UNAUTHORIZED_ENROLLMENT: Explicit authorized actorId required to enroll trusted keys.');
  }

  const edFp = assertPublicKeyOnly(params.ed25519PublicKeyPem, 'ed25519');
  const pqFp = assertPublicKeyOnly(params.mlDsa65PublicKeyPem, 'ml-dsa-65');
  const now = new Date().toISOString();
  const status: ServiceKeyStatus = params.activate ? 'active' : 'pending';

  const record: TrustedServiceSigningKey = {
    serviceId: params.serviceId,
    keyId: params.keyId,
    organizationId: params.organizationId ?? null,
    algorithmSuite: HYBRID_SIGNATURE_SUITE_V1,
    ed25519PublicKeyPem: params.ed25519PublicKeyPem,
    mlDsa65PublicKeyPem: params.mlDsa65PublicKeyPem,
    ed25519Fingerprint: edFp,
    mlDsa65Fingerprint: pqFp,
    status,
    activatedAt: params.activate ? now : null,
    expiresAt: params.expiresAt ?? null,
    revokedAt: null,
    revocationReason: null,
    createdAt: now,
  };

  const adapter = getKeyRegistryAdapter();
  await adapter.upsertKey(record);
  await adapter.appendAudit({
    serviceId: params.serviceId,
    keyId: params.keyId,
    eventType: params.activate ? 'enrolled_active' : 'enrolled_pending',
    actorId: params.actorId,
    details: { ed25519Fingerprint: edFp, mlDsa65Fingerprint: pqFp },
  });
  return record;
}

export async function activateServiceKey(serviceId: string, keyId: string, actorId: string): Promise<void> {
  const adapter = getKeyRegistryAdapter();
  const existing = await adapter.getKey(serviceId, keyId);
  if (!existing) throw new Error('KEY_NOT_FOUND');
  if (existing.status === 'revoked' || existing.status === 'compromised') {
    throw new Error('KEY_CANNOT_BE_ACTIVATED_AFTER_REVOCATION');
  }
  await adapter.updateKeyStatus(keyId, { status: 'active', activatedAt: new Date().toISOString() });
  await adapter.appendAudit({ serviceId, keyId, eventType: 'activated', actorId });
}

export async function rotateHybridServiceKey(params: {
  serviceId: string;
  newKeyId: string;
  ed25519PublicKeyPem: string;
  mlDsa65PublicKeyPem: string;
  actorId: string;
  graceWindowMinutes?: number;
  expiresAt?: string | null;
}): Promise<TrustedServiceSigningKey> {
  const adapter = getKeyRegistryAdapter();
  const existingKeys = await adapter.listServiceKeys(params.serviceId);

  const created = await enrollHybridServiceKey({
    serviceId: params.serviceId,
    keyId: params.newKeyId,
    ed25519PublicKeyPem: params.ed25519PublicKeyPem,
    mlDsa65PublicKeyPem: params.mlDsa65PublicKeyPem,
    activate: true,
    expiresAt: params.expiresAt ?? null,
    actorId: params.actorId,
  });

  const graceMs = Math.max(0, params.graceWindowMinutes ?? 60) * 60 * 1000;
  const rotatedExpiry = graceMs > 0 ? new Date(Date.now() + graceMs).toISOString() : new Date().toISOString();

  for (const old of existingKeys) {
    if (old.keyId !== params.newKeyId && old.status === 'active') {
      await adapter.updateKeyStatus(old.keyId, {
        status: graceMs > 0 ? 'rotated' : 'expired',
        expiresAt: old.expiresAt && Date.parse(old.expiresAt) < Date.parse(rotatedExpiry) ? old.expiresAt : rotatedExpiry,
      });
      await adapter.appendAudit({
        serviceId: params.serviceId,
        keyId: old.keyId,
        eventType: 'rotated_superseded',
        actorId: params.actorId,
        details: { supersededBy: params.newKeyId, expiresAt: rotatedExpiry },
      });
    }
  }

  return created;
}

export async function revokeServiceKey(params: {
  serviceId: string;
  keyId: string;
  reason: string;
  actorId: string;
  compromised?: boolean;
}): Promise<void> {
  const adapter = getKeyRegistryAdapter();
  const status: ServiceKeyStatus = params.compromised ? 'compromised' : 'revoked';
  const now = new Date().toISOString();
  await adapter.updateKeyStatus(params.keyId, {
    status,
    revokedAt: now,
    revocationReason: params.reason,
  });
  await adapter.appendAudit({
    serviceId: params.serviceId,
    keyId: params.keyId,
    eventType: status,
    actorId: params.actorId,
    details: { reason: params.reason },
  });
}

export async function resolveTrustedVerificationKey(
  serviceId: string,
  keyId: string
): Promise<
  | { ok: true; key: TrustedServiceSigningKey }
  | { ok: false; code: 'KEY_NOT_FOUND' | 'KEY_PENDING' | 'KEY_REVOKED' | 'KEY_COMPROMISED' | 'KEY_EXPIRED' }
> {
  const adapter = getKeyRegistryAdapter();
  const key = await adapter.getKey(serviceId, keyId);
  if (!key) return { ok: false, code: 'KEY_NOT_FOUND' };
  if (key.status === 'pending') return { ok: false, code: 'KEY_PENDING' };
  if (key.status === 'compromised') return { ok: false, code: 'KEY_COMPROMISED' };
  if (key.status === 'revoked' || key.revokedAt) return { ok: false, code: 'KEY_REVOKED' };
  if (key.status === 'expired') return { ok: false, code: 'KEY_EXPIRED' };
  if (key.expiresAt && Date.parse(key.expiresAt) <= Date.now()) {
    return { ok: false, code: 'KEY_EXPIRED' };
  }
  return { ok: true, key };
}
