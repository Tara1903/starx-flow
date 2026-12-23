/**
 * StarX Connect V1 — Workspace-Scoped Developer API Keys
 * Extends existing public.developer_api_keys cleanly while keeping platform keys
 * (domain_scope='platform', organization_id=NULL) strictly separated from customer APIs!
 */
import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { CANONICAL_PLANS } from '@/lib/plans';
import { ConnectError, normalizeScopes, randomToken, sha256Hex, type ConnectScope } from './contracts';

export interface VerifiedWorkspaceApiKey {
  id: string;
  organizationId: string;
  createdBy: string;
  keyKind: 'workspace_api' | 'widget_diagnostic';
  scopes: ConnectScope[];
  rateLimitRpm: number;
  name: string;
  keyPrefix: string;
}

export function resolvePlanApiKeyLimit(planId: string | null | undefined): number {
  const key = (planId || 'trial').toLowerCase() as keyof typeof CANONICAL_PLANS;
  const plan = CANONICAL_PLANS[key] || CANONICAL_PLANS.trial;
  return Number(plan?.limits?.api_keys ?? 1);
}

const memKeys = new Map<string, VerifiedWorkspaceApiKey & { keyHash: string; status: 'active' | 'revoked'; expiresAtMs: number | null }>();

export function seedTestWorkspaceApiKey(input: VerifiedWorkspaceApiKey & { rawKey: string; expiresAtMs?: number | null }): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seedTestWorkspaceApiKey is prohibited in production.');
  }
  memKeys.set(sha256Hex(input.rawKey), {
    id: input.id,
    organizationId: input.organizationId,
    createdBy: input.createdBy,
    keyKind: input.keyKind,
    scopes: input.scopes,
    rateLimitRpm: input.rateLimitRpm,
    name: input.name,
    keyPrefix: input.keyPrefix,
    keyHash: sha256Hex(input.rawKey),
    status: 'active',
    expiresAtMs: input.expiresAtMs ?? null,
  });
}

export function clearMemoryApiKeysForTest(): void {
  memKeys.clear();
}

export async function provisionWorkspaceApiKey(input: {
  organizationId: string;
  createdBy: string;
  name: string;
  scopes: ConnectScope[];
  keyKind?: 'workspace_api' | 'widget_diagnostic';
  rateLimitRpm?: number;
  expiresInDays?: number;
  planId: string | null | undefined;
  rotationOfId?: string | null;
}): Promise<{ id: string; apiKey: string; keyPrefix: string; expiresAt: string; activeCount: number; limit: number }> {
  const safeScopes = normalizeScopes(input.scopes);
  if (safeScopes.length === 0) {
    throw new ConnectError(400, 'invalid_scope', 'At least one valid Connect workspace scope is required.');
  }
  const cleanName = input.name.trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    throw new ConnectError(400, 'VALIDATION_ERROR', 'Key name must be 2–80 characters.');
  }
  const ttlDays = Math.min(365, Math.max(1, Math.floor(input.expiresInDays ?? 90)));
  const expiresAt = new Date(Date.now() + ttlDays * 86_400_000).toISOString();
  const limit = resolvePlanApiKeyLimit(input.planId);

  const rawKey = randomToken('sxf_dev_', 24);
  const keyHash = sha256Hex(rawKey);
  const keyPrefix = rawKey.slice(0, 14);

  if (isSupabaseAdminConfigured) {
    const { data, error } = await supabaseAdmin.rpc('provision_connect_developer_key_atomic', {
      p_organization_id: input.organizationId,
      p_name: cleanName,
      p_key_prefix: keyPrefix,
      p_key_hash: keyHash,
      p_scopes: safeScopes,
      p_key_kind: input.keyKind ?? 'workspace_api',
      p_rate_limit_rpm: Math.min(600, Math.max(1, Math.floor(input.rateLimitRpm ?? 60))),
      p_expires_at: expiresAt,
      p_created_by: input.createdBy,
      p_max_active_keys: limit,
      p_rotation_of_id: input.rotationOfId ?? null,
    });
    const res = (data || {}) as Record<string, unknown>;
    if (error || res.ok !== true) {
      const code = String(res.code || 'KEY_PROVISION_FAILED');
      throw new ConnectError(
        code === 'API_KEY_LIMIT_REACHED' ? 409 : 400,
        code,
        code === 'API_KEY_LIMIT_REACHED'
          ? `Workspace API key limit reached (${String(res.activeCount)}/${limit}). Revoke or rotate an existing key.`
          : 'Unable to create workspace API key.'
      );
    }
    return {
      id: String(res.id),
      apiKey: rawKey, // Returned ONCE only!
      keyPrefix,
      expiresAt,
      activeCount: Number(res.activeCount),
      limit,
    };
  }

  const active = Array.from(memKeys.values()).filter(
    (k) => k.organizationId === input.organizationId && k.status === 'active' && k.id !== input.rotationOfId
  );
  if (active.length >= limit) {
    throw new ConnectError(409, 'API_KEY_LIMIT_REACHED', `Workspace API key limit reached (${active.length}/${limit}).`);
  }
  const id = crypto.randomUUID();
  memKeys.set(keyHash, {
    id,
    organizationId: input.organizationId,
    createdBy: input.createdBy,
    keyKind: input.keyKind ?? 'workspace_api',
    scopes: safeScopes,
    rateLimitRpm: Math.min(600, Math.max(1, Math.floor(input.rateLimitRpm ?? 60))),
    name: cleanName,
    keyPrefix,
    keyHash,
    status: 'active',
    expiresAtMs: Date.parse(expiresAt),
  });
  if (input.rotationOfId) {
    for (const v of memKeys.values()) {
      if (v.id === input.rotationOfId && v.organizationId === input.organizationId) v.status = 'revoked';
    }
  }
  return { id, apiKey: rawKey, keyPrefix, expiresAt, activeCount: active.length + 1, limit };
}

export async function verifyWorkspaceApiKey(rawKey: string, ipHash?: string): Promise<VerifiedWorkspaceApiKey | null> {
  if (!rawKey.startsWith('sxf_dev_') || rawKey.length < 24 || rawKey.length > 200) return null;
  const keyHash = sha256Hex(rawKey);

  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('developer_api_keys')
      .select('id, name, key_prefix, organization_id, created_by, domain_scope, key_kind, scopes, rate_limit_rpm, status, expires_at, last_used_at, last_used_ip_hash')
      .eq('key_hash', keyHash)
      .maybeSingle();

    // STRICT: Reject platform-scoped keys on customer workspace APIs!
    if (!data || data.domain_scope !== 'workspace' || !data.organization_id) return null;
    if (data.status !== 'active') return null;
    if (data.expires_at && Date.parse(String(data.expires_at)) <= Date.now()) return null;

    // Debounce last_used_at update (only if > 5 min stale OR IP hash changed)
    const lastUsedMs = data.last_used_at ? Date.parse(String(data.last_used_at)) : 0;
    const ipChanged = Boolean(ipHash && data.last_used_ip_hash !== ipHash);
    if (!lastUsedMs || Date.now() - lastUsedMs >= 5 * 60_000 || ipChanged) {
      supabaseAdmin
        .from('developer_api_keys')
        .update({ last_used_at: new Date().toISOString(), ...(ipHash ? { last_used_ip_hash: ipHash } : {}) })
        .eq('id', data.id)
        .then(() => undefined, () => undefined);
    }

    return {
      id: String(data.id),
      organizationId: String(data.organization_id),
      createdBy: String(data.created_by || ''),
      keyKind: data.key_kind === 'widget_diagnostic' ? 'widget_diagnostic' : 'workspace_api',
      scopes: normalizeScopes(data.scopes as string[]),
      rateLimitRpm: Number(data.rate_limit_rpm ?? 60),
      name: String(data.name),
      keyPrefix: String(data.key_prefix),
    };
  }

  const k = memKeys.get(keyHash);
  if (!k || k.status !== 'active') return null;
  if (k.expiresAtMs !== null && k.expiresAtMs <= Date.now()) return null;
  return {
    id: k.id,
    organizationId: k.organizationId,
    createdBy: k.createdBy,
    keyKind: k.keyKind,
    scopes: k.scopes,
    rateLimitRpm: k.rateLimitRpm,
    name: k.name,
    keyPrefix: k.keyPrefix,
  };
}
