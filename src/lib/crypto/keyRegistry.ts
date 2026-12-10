/**
 * StarX Flow — Hybrid Service Key Lifecycle, Service Policy & Observability Registry (Server-Only)
 *
 * Manages:
 *   - Service identities & per-service authentication policies (`service_identities`)
 *   - Authorization, enrollment, activation, scheduled rotation, overlap windows,
 *     revocation, emergency revocation, compromise recovery, expiration, and purge
 *   - Atomic replay-nonce consumption & sanitized security audit logging
 *
 * Security invariants:
 *   - Server-only: throws immediately in browser runtimes.
 *   - Public keys ONLY are stored in `public.service_signing_keys`.
 *   - Private keys, raw auth headers, bearer secrets, and sensitive payloads
 *     never enter DB rows, audit logs, browser bundles, or API responses.
 */

import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  computePublicKeyFingerprint,
  generateAsymmetricKeyPair,
  getLightweightPqcReadiness,
  HYBRID_SIGNATURE_SUITE_V1,
} from './pqcAgility';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY_BOUNDARY_VIOLATION: keyRegistry must never execute in browser bundles.');
}

export type ServiceKeyStatus = 'pending' | 'active' | 'rotated' | 'revoked' | 'compromised' | 'expired';

export type ServiceAuthPolicyMode =
  | 'legacy_permitted'
  | 'hybrid_enrolled'
  | 'hybrid_required'
  | 'suspended'
  | 'revoked';

export interface ServiceIdentityPolicy {
  serviceId: string;
  description: string;
  authPolicy: ServiceAuthPolicyMode;
  allowedOperations: string[];
  allowedAudiences: string[];
  allowedOrganizationId: string | null;
  breakglassUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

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

export interface PqcSecurityStatusSummary {
  runtime: {
    nodeVersion: string;
    opensslVersion: string;
    ed25519: boolean;
    mlDsa65: boolean;
    mlKem768: boolean;
    hybridSignaturesReady: boolean;
    hybridKemReady: boolean;
  };
  policies: {
    enrolledServicesTotal: number;
    hybridRequiredCount: number;
    hybridEnrolledCount: number;
    legacyPermittedCount: number;
    suspendedOrRevokedCount: number;
  };
  keys: {
    activeCount: number;
    rotatedGraceCount: number;
    expiringWithin14DaysCount: number;
    lastRotationAt: string | null;
  };
  telemetry24h: {
    verifiedCount: number;
    rejectedSigCount: number;
    replayBlockedCount: number;
    downgradeBlockedCount: number;
    unauthorizedOpCount: number;
    activeNoncesCount: number;
  };
}

export interface KeyRegistryAdapter {
  getKey(serviceId: string, keyId: string): Promise<TrustedServiceSigningKey | null>;
  getKeyById(keyId: string): Promise<TrustedServiceSigningKey | null>;
  upsertKey(record: TrustedServiceSigningKey): Promise<void>;
  updateKeyStatus(
    keyId: string,
    patch: Partial<Pick<TrustedServiceSigningKey, 'status' | 'activatedAt' | 'expiresAt' | 'revokedAt' | 'revocationReason'>>
  ): Promise<void>;
  listServiceKeys(serviceId: string): Promise<TrustedServiceSigningKey[]>;
  getServicePolicy(serviceId: string): Promise<ServiceIdentityPolicy | null>;
  upsertServicePolicy(policy: Omit<ServiceIdentityPolicy, 'createdAt' | 'updatedAt'> & { actorId: string }): Promise<ServiceIdentityPolicy>;
  listServicePolicies(): Promise<ServiceIdentityPolicy[]>;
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
  getStatusSummary?(): Promise<PqcSecurityStatusSummary>;
}

const REDACTED_DETAIL_KEYS = /private|secret|token|authorization|header|password|bearer|rawbody|payload/i;

function sanitizeAuditDetails(details?: Record<string, unknown>): Record<string, unknown> {
  if (!details) return {};
  const sanitizeStr = (s: string) => (s.includes('PRIVATE KEY') || s.length > 256 ? '[REDACTED]' : s);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(details)) {
    if (REDACTED_DETAIL_KEYS.test(k)) continue;
    if (typeof v === 'string') {
      out[k] = sanitizeStr(v);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[k] = v;
    } else if (Array.isArray(v)) {
      out[k] = v.slice(0, 10).map((item) =>
        typeof item === 'string' ? sanitizeStr(item.slice(0, 128)) : String(item).slice(0, 64)
      );
    }
  }
  return out;
}

// Hermetic in-memory store (used only when explicit test adapter is activated)
export class InMemoryKeyRegistryAdapter implements KeyRegistryAdapter {
  private keys = new Map<string, TrustedServiceSigningKey>();
  private policies = new Map<string, ServiceIdentityPolicy>();
  private consumedNonces = new Set<string>();
  public auditLogs: Array<{
    serviceId: string;
    keyId?: string | null;
    eventType: string;
    actorId?: string | null;
    details?: Record<string, unknown>;
    createdAt: string;
  }> = [];

  constructor() {
    const now = new Date().toISOString();
    this.policies.set('supabase-pg-cron', {
      serviceId: 'supabase-pg-cron',
      description: 'Default legacy PostgreSQL pg_cron caller',
      authPolicy: 'legacy_permitted',
      allowedOperations: ['cron.process_jobs'],
      allowedAudiences: ['starx-flow-api'],
      allowedOrganizationId: null,
      breakglassUntil: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  async getKey(serviceId: string, keyId: string): Promise<TrustedServiceSigningKey | null> {
    const rec = this.keys.get(keyId);
    if (!rec || rec.serviceId !== serviceId) return null;
    return { ...rec };
  }

  async getKeyById(keyId: string): Promise<TrustedServiceSigningKey | null> {
    const rec = this.keys.get(keyId);
    return rec ? { ...rec } : null;
  }

  async upsertKey(record: TrustedServiceSigningKey): Promise<void> {
    const existing = this.keys.get(record.keyId);
    if (existing && existing.serviceId !== record.serviceId) {
      throw new Error('UNAUTHORIZED_KEY_REPLACEMENT: keyId already belongs to another service');
    }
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

  async getServicePolicy(serviceId: string): Promise<ServiceIdentityPolicy | null> {
    const p = this.policies.get(serviceId);
    return p ? { ...p } : null;
  }

  async upsertServicePolicy(
    policy: Omit<ServiceIdentityPolicy, 'createdAt' | 'updatedAt'> & { actorId: string }
  ): Promise<ServiceIdentityPolicy> {
    const now = new Date().toISOString();
    const existing = this.policies.get(policy.serviceId);
    const saved: ServiceIdentityPolicy = {
      serviceId: policy.serviceId,
      description: policy.description,
      authPolicy: policy.authPolicy,
      allowedOperations: [...policy.allowedOperations],
      allowedAudiences: [...policy.allowedAudiences],
      allowedOrganizationId: policy.allowedOrganizationId,
      breakglassUntil: policy.breakglassUntil,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    this.policies.set(policy.serviceId, saved);
    return { ...saved };
  }

  async listServicePolicies(): Promise<ServiceIdentityPolicy[]> {
    return Array.from(this.policies.values()).map((p) => ({ ...p }));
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
    this.auditLogs.push({
      serviceId: entry.serviceId,
      keyId: entry.keyId ?? null,
      eventType: entry.eventType,
      actorId: entry.actorId ?? null,
      details: sanitizeAuditDetails(entry.details),
      createdAt: new Date().toISOString(),
    });
  }

  async getStatusSummary(): Promise<PqcSecurityStatusSummary> {
    const policies = await this.listServicePolicies();
    const allKeys = Array.from(this.keys.values());
    const cutoff14d = Date.now() + 14 * 24 * 60 * 60 * 1000;
    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const recent = this.auditLogs.filter((l) => Date.parse(l.createdAt) >= cutoff24h);
    const caps = getLightweightPqcReadiness();

    return {
      runtime: {
        nodeVersion: caps.nodeVersion,
        opensslVersion: caps.opensslVersion,
        ed25519: caps.ed25519,
        mlDsa65: caps.mlDsa65,
        mlKem768: caps.mlKem768,
        hybridSignaturesReady: caps.hybridSignaturesReady,
        hybridKemReady: caps.hybridKemReady,
      },
      policies: {
        enrolledServicesTotal: policies.length,
        hybridRequiredCount: policies.filter((p) => p.authPolicy === 'hybrid_required').length,
        hybridEnrolledCount: policies.filter((p) => p.authPolicy === 'hybrid_enrolled').length,
        legacyPermittedCount: policies.filter((p) => p.authPolicy === 'legacy_permitted').length,
        suspendedOrRevokedCount: policies.filter((p) => p.authPolicy === 'suspended' || p.authPolicy === 'revoked').length,
      },
      keys: {
        activeCount: allKeys.filter((k) => k.status === 'active').length,
        rotatedGraceCount: allKeys.filter((k) => k.status === 'rotated').length,
        expiringWithin14DaysCount: allKeys.filter((k) => k.status === 'active' && k.expiresAt && Date.parse(k.expiresAt) <= cutoff14d).length,
        lastRotationAt: this.auditLogs.filter((l) => l.eventType === 'rotated_superseded').at(-1)?.createdAt || null,
      },
      telemetry24h: {
        verifiedCount: recent.filter((l) => l.eventType === 'verified').length,
        rejectedSigCount: recent.filter((l) => l.eventType === 'rejected_classical_sig' || l.eventType === 'rejected_pq_sig').length,
        replayBlockedCount: recent.filter((l) => l.eventType === 'rejected_replay').length,
        downgradeBlockedCount: recent.filter((l) => l.eventType.includes('downgrade')).length,
        unauthorizedOpCount: recent.filter((l) => l.eventType === 'rejected_unauthorized_operation').length,
        activeNoncesCount: this.consumedNonces.size,
      },
    };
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

  private mapPolicyRow(row: any): ServiceIdentityPolicy {
    return {
      serviceId: row.service_id,
      description: row.description ?? '',
      authPolicy: row.auth_policy,
      allowedOperations: Array.isArray(row.allowed_operations) ? row.allowed_operations : [],
      allowedAudiences: Array.isArray(row.allowed_audiences) ? row.allowed_audiences : [],
      allowedOrganizationId: row.allowed_organization_id ?? null,
      breakglassUntil: row.breakglass_until ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async getKey(serviceId: string, keyId: string): Promise<TrustedServiceSigningKey | null> {
    const key = await this.getKeyById(keyId);
    if (!key || key.serviceId !== serviceId) return null;
    return key;
  }

  async getKeyById(keyId: string): Promise<TrustedServiceSigningKey | null> {
    let dbRow: TrustedServiceSigningKey | null = null;
    if (isSupabaseAdminConfigured) {
      const { data, error } = await supabaseAdmin
        .from('service_signing_keys')
        .select('*')
        .eq('key_id', keyId)
        .maybeSingle();
      if (error) {
        throw new Error('KEY_STORE_UNAVAILABLE');
      }
      if (data) dbRow = this.mapRow(data);
    }
    // Check DB row first so DB revocation/compromise ALWAYS overrides env trust anchors
    if (dbRow) return dbRow;

    const envAnchors = readEnvTrustAnchors();
    return envAnchors.find((k) => k.keyId === keyId) || null;
  }

  async upsertKey(record: TrustedServiceSigningKey): Promise<void> {
    if (!isSupabaseAdminConfigured) {
      throw new Error('SUPABASE_ADMIN_UNCONFIGURED: Cannot persist service signing keys.');
    }
    const existing = await this.getKeyById(record.keyId);
    if (existing && existing.serviceId !== record.serviceId) {
      throw new Error('UNAUTHORIZED_KEY_REPLACEMENT: keyId already belongs to another service');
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

  async getServicePolicy(serviceId: string): Promise<ServiceIdentityPolicy | null> {
    if (!isSupabaseAdminConfigured) {
      throw new Error('POLICY_STORE_UNAVAILABLE');
    }
    const { data, error } = await supabaseAdmin
      .from('service_identities')
      .select('*')
      .eq('service_id', serviceId)
      .maybeSingle();
    if (error) {
      throw new Error('POLICY_STORE_UNAVAILABLE');
    }
    if (!data) return null;
    return this.mapPolicyRow(data);
  }

  async upsertServicePolicy(
    policy: Omit<ServiceIdentityPolicy, 'createdAt' | 'updatedAt'> & { actorId: string }
  ): Promise<ServiceIdentityPolicy> {
    if (!isSupabaseAdminConfigured) throw new Error('SUPABASE_ADMIN_UNCONFIGURED');
    const { data, error } = await supabaseAdmin
      .from('service_identities')
      .upsert(
        {
          service_id: policy.serviceId,
          description: policy.description,
          auth_policy: policy.authPolicy,
          allowed_operations: policy.allowedOperations,
          allowed_audiences: policy.allowedAudiences,
          allowed_organization_id: policy.allowedOrganizationId,
          breakglass_until: policy.breakglassUntil,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'service_id' }
      )
      .select('*')
      .single();
    if (error || !data) throw new Error(`SERVICE_POLICY_UPSERT_FAILED: ${error?.message}`);
    return this.mapPolicyRow(data);
  }

  async listServicePolicies(): Promise<ServiceIdentityPolicy[]> {
    if (!isSupabaseAdminConfigured) return [];
    const { data, error } = await supabaseAdmin.from('service_identities').select('*').order('service_id');
    if (error || !data) return [];
    return data.map((r) => this.mapPolicyRow(r));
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
        details: sanitizeAuditDetails(entry.details),
      })
      .then(() => undefined, () => undefined);
  }

  async getStatusSummary(): Promise<PqcSecurityStatusSummary> {
    const caps = getLightweightPqcReadiness();
    if (!isSupabaseAdminConfigured) {
      return {
        runtime: {
          nodeVersion: caps.nodeVersion,
          opensslVersion: caps.opensslVersion,
          ed25519: caps.ed25519,
          mlDsa65: caps.mlDsa65,
          mlKem768: caps.mlKem768,
          hybridSignaturesReady: caps.hybridSignaturesReady,
          hybridKemReady: caps.hybridKemReady,
        },
        policies: {
          enrolledServicesTotal: 0,
          hybridRequiredCount: 0,
          hybridEnrolledCount: 0,
          legacyPermittedCount: 0,
          suspendedOrRevokedCount: 0,
        },
        keys: { activeCount: 0, rotatedGraceCount: 0, expiringWithin14DaysCount: 0, lastRotationAt: null },
        telemetry24h: {
          verifiedCount: 0,
          rejectedSigCount: 0,
          replayBlockedCount: 0,
          downgradeBlockedCount: 0,
          unauthorizedOpCount: 0,
          activeNoncesCount: 0,
        },
      };
    }

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const cutoff14d = Date.now() + 14 * 24 * 60 * 60 * 1000;

    const countEvent = async (types: string[]) => {
      const { count } = await supabaseAdmin
        .from('service_key_audit_logs')
        .select('id', { count: 'exact', head: true })
        .in('event_type', types)
        .gte('created_at', since24h);
      return Number(count || 0);
    };

    const [
      polRes,
      keyRes,
      nonceRes,
      verifiedCount,
      rejectedSigCount,
      replayBlockedCount,
      downgradeBlockedCount,
      unauthorizedOpCount,
    ] = await Promise.all([
      supabaseAdmin.from('service_identities').select('auth_policy'),
      supabaseAdmin.from('service_signing_keys').select('status, expires_at, updated_at'),
      supabaseAdmin
        .from('service_auth_nonces')
        .select('id', { count: 'exact', head: true })
        .gt('expires_at', new Date().toISOString()),
      countEvent(['verified']),
      countEvent(['rejected_classical_sig', 'rejected_pq_sig']),
      countEvent(['rejected_replay']),
      countEvent(['rejected_downgrade', 'downgrade_blocked_legacy_bearer', 'downgrade_blocked_runtime_pqc_unavailable']),
      countEvent(['rejected_unauthorized_operation']),
    ]);

    const policies = polRes.data || [];
    const keys = keyRes.data || [];

    const rotatedTimestamps = keys
      .filter((k: any) => k.status === 'rotated' && k.updated_at)
      .map((k: any) => String(k.updated_at))
      .sort();

    return {
      runtime: {
        nodeVersion: caps.nodeVersion,
        opensslVersion: caps.opensslVersion,
        ed25519: caps.ed25519,
        mlDsa65: caps.mlDsa65,
        mlKem768: caps.mlKem768,
        hybridSignaturesReady: caps.hybridSignaturesReady,
        hybridKemReady: caps.hybridKemReady,
      },
      policies: {
        enrolledServicesTotal: policies.length,
        hybridRequiredCount: policies.filter((p: any) => p.auth_policy === 'hybrid_required').length,
        hybridEnrolledCount: policies.filter((p: any) => p.auth_policy === 'hybrid_enrolled').length,
        legacyPermittedCount: policies.filter((p: any) => p.auth_policy === 'legacy_permitted').length,
        suspendedOrRevokedCount: policies.filter((p: any) => p.auth_policy === 'suspended' || p.auth_policy === 'revoked').length,
      },
      keys: {
        activeCount: keys.filter((k: any) => k.status === 'active').length,
        rotatedGraceCount: keys.filter((k: any) => k.status === 'rotated').length,
        expiringWithin14DaysCount: keys.filter((k: any) => k.status === 'active' && k.expires_at && Date.parse(k.expires_at) <= cutoff14d).length,
        lastRotationAt: rotatedTimestamps.at(-1) || null,
      },
      telemetry24h: {
        verifiedCount,
        rejectedSigCount,
        replayBlockedCount,
        downgradeBlockedCount,
        unauthorizedOpCount,
        activeNoncesCount: Number(nonceRes.count || 0),
      },
    };
  }
}

function readEnvTrustAnchors(): TrustedServiceSigningKey[] {
  const raw = process.env.HYBRID_SERVICE_TRUST_ANCHORS_JSON?.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is TrustedServiceSigningKey => {
      try {
        if (!item || typeof item !== 'object') return false;
        assertPublicKeyOnly(item.ed25519PublicKeyPem, 'ed25519');
        assertPublicKeyOnly(item.mlDsa65PublicKeyPem, 'ml-dsa-65');
        return item.algorithmSuite === HYBRID_SIGNATURE_SUITE_V1;
      } catch {
        return false;
      }
    });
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
  if (String(keyObj.asymmetricKeyType) !== expectedType) {
    throw new Error(`KEY_TYPE_MISMATCH: expected ${expectedType}, got ${String(keyObj.asymmetricKeyType)}`);
  }
  return computePublicKeyFingerprint(pem);
}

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

export async function registerServiceIdentity(params: {
  serviceId: string;
  description: string;
  authPolicy: ServiceAuthPolicyMode;
  allowedOperations: string[];
  allowedAudiences?: string[];
  allowedOrganizationId?: string | null;
  breakglassUntil?: string | null;
  actorId: string;
}): Promise<ServiceIdentityPolicy> {
  if (!params.actorId || params.actorId.trim().length < 2) {
    throw new Error('UNAUTHORIZED_ENROLLMENT: Explicit authorized actorId required.');
  }
  const adapter = getKeyRegistryAdapter();
  const saved = await adapter.upsertServicePolicy({
    serviceId: params.serviceId,
    description: params.description,
    authPolicy: params.authPolicy,
    allowedOperations: params.allowedOperations,
    allowedAudiences: params.allowedAudiences ?? ['starx-flow-api'],
    allowedOrganizationId: params.allowedOrganizationId ?? null,
    breakglassUntil: params.breakglassUntil ?? null,
    actorId: params.actorId,
  });
  await adapter.appendAudit({
    serviceId: params.serviceId,
    eventType: 'service_policy_updated',
    actorId: params.actorId,
    details: { authPolicy: params.authPolicy, allowedOperations: params.allowedOperations },
  });
  return saved;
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
  const collision = await adapter.getKeyById(params.newKeyId);
  if (collision && collision.serviceId !== params.serviceId) {
    throw new Error('UNAUTHORIZED_KEY_REPLACEMENT: Target keyId belongs to a different service.');
  }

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
  const existing = await adapter.getKeyById(params.keyId);
  if (!existing || existing.serviceId !== params.serviceId) {
    throw new Error('UNAUTHORIZED_KEY_REVOCATION: keyId does not belong to specified service.');
  }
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
  claimedServiceId: string,
  keyId: string
): Promise<
  | { ok: true; key: TrustedServiceSigningKey }
  | {
      ok: false;
      code: 'KEY_NOT_FOUND' | 'SERVICE_IDENTITY_MISMATCH' | 'KEY_PENDING' | 'KEY_REVOKED' | 'KEY_COMPROMISED' | 'KEY_EXPIRED';
    }
> {
  const adapter = getKeyRegistryAdapter();
  // Authoritative lookup by unique keyId so service identity is bound to trusted provisioning, never caller trust
  const key = await adapter.getKeyById(keyId);
  if (!key) return { ok: false, code: 'KEY_NOT_FOUND' };
  if (key.serviceId !== claimedServiceId) return { ok: false, code: 'SERVICE_IDENTITY_MISMATCH' };
  if (key.status === 'pending') return { ok: false, code: 'KEY_PENDING' };
  if (key.status === 'compromised') return { ok: false, code: 'KEY_COMPROMISED' };
  if (key.status === 'revoked' || key.revokedAt) return { ok: false, code: 'KEY_REVOKED' };
  if (key.status === 'expired') return { ok: false, code: 'KEY_EXPIRED' };
  if (key.expiresAt && Date.parse(key.expiresAt) <= Date.now()) {
    return { ok: false, code: 'KEY_EXPIRED' };
  }
  return { ok: true, key };
}

export async function runKeyAndLogMaintenance(params?: {
  keyGraceDays?: number;
  auditRetainDays?: number;
  nonceLimit?: number;
}): Promise<{ expiredKeysPurged: number; oldLogsPurged: number; expiredNoncesPurged: number }> {
  if (!isSupabaseAdminConfigured) {
    return { expiredKeysPurged: 0, oldLogsPurged: 0, expiredNoncesPurged: 0 };
  }
  const [noncesRes, logsRes, keysRes] = await Promise.all([
    supabaseAdmin.rpc('purge_expired_service_auth_nonces', { p_limit: params?.nonceLimit ?? 1000 }),
    supabaseAdmin.rpc('purge_old_service_key_audit_logs', { p_retain_days: params?.auditRetainDays ?? 90, p_limit: 1000 }),
    supabaseAdmin.rpc('purge_expired_service_signing_keys', { p_grace_days: params?.keyGraceDays ?? 30, p_limit: 500 }),
  ]);
  return {
    expiredNoncesPurged: Number(noncesRes.data || 0),
    oldLogsPurged: Number(logsRes.data || 0),
    expiredKeysPurged: Number(keysRes.data || 0),
  };
}
