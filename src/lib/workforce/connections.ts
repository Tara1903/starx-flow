/**
 * StarX Agentic Workforce V1 — External Connection Manager & Metadata Service
 * Never returns encrypted_credentials or plaintext tokens to callers/UI/models.
 * Reuses existing connected_accounts for Google/Outlook Calendar, Meta, and Email.
 */

import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { recordCommandAudit } from '@/lib/command/audit';
import { encryptCustomerCredentialV2 } from './credentialBroker';
import { validateAndResolveEgressUrl } from './egressGuard';
import type { AutopilotScope } from '@/lib/autopilot/types';
import type { ExternalConnectionState } from './types';

export interface SafeExternalConnection {
  id: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  providerKey: string;
  instanceLabel: string;
  authKind: string;
  adapterKind: 'native' | 'custom_rest' | 'mcp_remote';
  linkedConnectedAccountId: string | null;
  baseUrl: string | null;
  allowedPaths: string[];
  encryptionKeyVersion: string;
  secretFingerprint: string | null;
  secretLast4: string | null;
  grantedScopes: string[];
  tokenExpiresAt: string | null;
  status: ExternalConnectionState;
  readinessTier: string;
  rateLimitRpm: number;
  timeoutMs: number;
  maxResponseBytes: number;
  lastCheckedAt: string | null;
  lastErrorRedacted: string | null;
  createdAt: string;
}

const SAFE_COLUMNS =
  'id, domain_scope, organization_id, provider_key, instance_label, auth_kind, adapter_kind, linked_connected_account_id, base_url, allowed_paths, encryption_key_version, secret_fingerprint, secret_last4, granted_scopes, token_expires_at, status, readiness_tier, rate_limit_rpm, timeout_ms, max_response_bytes, last_checked_at, last_error_redacted, created_at';

function toSafe(r: Record<string, any>): SafeExternalConnection {
  return {
    id: String(r.id),
    domainScope: r.domain_scope === 'platform' ? 'platform' : 'workspace',
    organizationId: r.organization_id ? String(r.organization_id) : null,
    providerKey: String(r.provider_key),
    instanceLabel: String(r.instance_label),
    authKind: String(r.auth_kind),
    adapterKind: r.adapter_kind,
    linkedConnectedAccountId: r.linked_connected_account_id ? String(r.linked_connected_account_id) : null,
    baseUrl: r.base_url ? String(r.base_url) : null,
    allowedPaths: Array.isArray(r.allowed_paths) ? r.allowed_paths.map(String) : [],
    encryptionKeyVersion: String(r.encryption_key_version || 'v2'),
    secretFingerprint: r.secret_fingerprint ? String(r.secret_fingerprint) : null,
    secretLast4: r.secret_last4 ? String(r.secret_last4) : null,
    grantedScopes: Array.isArray(r.granted_scopes) ? r.granted_scopes.map(String) : [],
    tokenExpiresAt: r.token_expires_at ? String(r.token_expires_at) : null,
    status: r.status as ExternalConnectionState,
    readinessTier: String(r.readiness_tier || 'tier1_custom'),
    rateLimitRpm: Number(r.rate_limit_rpm || 30),
    timeoutMs: Number(r.timeout_ms || 10000),
    maxResponseBytes: Number(r.max_response_bytes || 262144),
    lastCheckedAt: r.last_checked_at ? String(r.last_checked_at) : null,
    lastErrorRedacted: r.last_error_redacted ? String(r.last_error_redacted) : null,
    createdAt: String(r.created_at),
  };
}

export async function listExternalConnections(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
}): Promise<SafeExternalConnection[]> {
  if (!isSupabaseAdminConfigured) return [];
  let q = supabaseAdmin
    .from('workforce_external_connections')
    .select(SAFE_COLUMNS)
    .eq('domain_scope', params.domainScope)
    .order('created_at', { ascending: false })
    .limit(100);
  q = params.domainScope === 'workspace' ? q.eq('organization_id', params.organizationId!) : q.is('organization_id', null);
  const { data } = await q;
  return (data || []).map(toSafe);
}

export async function createExternalConnection(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  actorUserId: string;
  providerKey: string;
  instanceLabel: string;
  authKind: 'oauth2' | 'oauth2_pkce' | 'api_key' | 'bearer_token' | 'webhook_only' | 'none';
  adapterKind: 'native' | 'custom_rest' | 'mcp_remote';
  baseUrl?: string | null;
  allowedPaths?: string[];
  credentialsPayload?: Record<string, unknown> | null;
  grantedScopes?: string[];
  readinessTier?: string;
  initialStatus?: ExternalConnectionState;
  rateLimitRpm?: number;
  allowTestLoopback?: boolean;
}): Promise<{ ok: true; connection: SafeExternalConnection } | { ok: false; code: string; error: string; status: number }> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, code: 'DB_UNAVAILABLE', error: 'Database unavailable.', status: 503 };
  }
  if (params.baseUrl) {
    try {
      await validateAndResolveEgressUrl(params.baseUrl, { allowTestLoopback: params.allowTestLoopback });
    } catch (err) {
      return { ok: false, code: 'EGRESS_BLOCKED', error: err instanceof Error ? err.message : 'Blocked URL.', status: 400 };
    }
  }

  const connectionId = crypto.randomUUID();
  let encryptedEnvelope: string | null = null;
  let fingerprint: string | null = null;
  let last4: string | null = null;

  if (params.credentialsPayload && Object.keys(params.credentialsPayload).length > 0) {
    const enc = encryptCustomerCredentialV2(params.credentialsPayload, {
      domainScope: params.domainScope,
      organizationId: params.organizationId,
      connectionId,
      purpose: params.adapterKind === 'mcp_remote' ? 'mcp_auth' : 'external_connection',
    });
    encryptedEnvelope = enc.ciphertext;
    fingerprint = enc.fingerprint;
    last4 = enc.last4;
  }

  const { data, error } = await supabaseAdmin
    .from('workforce_external_connections')
    .insert({
      id: connectionId,
      domain_scope: params.domainScope,
      organization_id: params.organizationId,
      provider_key: params.providerKey.trim().toLowerCase(),
      instance_label: params.instanceLabel.trim().slice(0, 80),
      auth_kind: params.authKind,
      adapter_kind: params.adapterKind,
      base_url: params.baseUrl ?? null,
      allowed_paths: params.allowedPaths ?? [],
      encrypted_credentials: encryptedEnvelope,
      encryption_key_version: 'v2',
      secret_fingerprint: fingerprint,
      secret_last4: last4,
      granted_scopes: params.grantedScopes ?? [],
      status: params.initialStatus ?? (encryptedEnvelope || params.authKind === 'none' ? 'connected' : 'requires_customer_authorization'),
      readiness_tier: params.readinessTier ?? (params.adapterKind === 'mcp_remote' ? 'tier1_mcp' : 'tier1_custom'),
      rate_limit_rpm: Math.min(300, Math.max(1, params.rateLimitRpm ?? 30)),
      created_by: params.actorUserId,
    })
    .select(SAFE_COLUMNS)
    .single();

  if (error || !data) {
    return {
      ok: false,
      code: error?.code === '23505' ? 'DUPLICATE_CONNECTION' : 'CREATE_FAILED',
      error: error?.code === '23505' ? 'A connection with this provider and label already exists.' : error?.message || 'Failed to create connection.',
      status: error?.code === '23505' ? 409 : 400,
    };
  }

  await recordCommandAudit({
    actorUserId: params.actorUserId,
    actorType: 'human',
    contextMode: params.domainScope === 'platform' ? 'platform' : 'workspace',
    targetOrganizationId: params.organizationId,
    action: 'workforce.connection.created',
    targetType: 'workforce_external_connection',
    targetId: data.id,
    scope: params.domainScope,
    outcome: 'succeeded',
    after: { providerKey: data.provider_key, adapterKind: data.adapter_kind, fingerprint },
  });

  return { ok: true, connection: toSafe(data) };
}

export async function revokeOrPauseExternalConnection(params: {
  connectionId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  actorUserId: string;
  action: 'pause' | 'resume' | 'revoke';
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, error: 'Database unavailable.' };
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  if (params.action === 'revoke') {
    patch.status = 'revoked';
    patch.encrypted_credentials = null;
    patch.revoked_by = params.actorUserId;
    patch.revoked_at = now;
  } else if (params.action === 'pause') {
    patch.status = 'paused';
  } else {
    patch.status = 'connected';
  }

  let q = supabaseAdmin
    .from('workforce_external_connections')
    .update(patch)
    .eq('id', params.connectionId)
    .eq('domain_scope', params.domainScope);
  q = params.domainScope === 'workspace' ? q.eq('organization_id', params.organizationId!) : q.is('organization_id', null);
  const { error } = await q;
  if (error) return { ok: false, error: error.message };

  if (params.action === 'revoke') {
    await supabaseAdmin
      .from('workforce_connection_grants')
      .update({ status: 'revoked', revoked_by: params.actorUserId, revoked_at: now, updated_at: now })
      .eq('external_connection_id', params.connectionId);
    await supabaseAdmin
      .from('workforce_mcp_servers')
      .update({ status: 'revoked', updated_at: now })
      .eq('connection_id', params.connectionId);
  } else if (params.action === 'pause') {
    await supabaseAdmin
      .from('workforce_mcp_servers')
      .update({ status: 'paused', updated_at: now })
      .eq('connection_id', params.connectionId);
  } else {
    await supabaseAdmin
      .from('workforce_mcp_servers')
      .update({ status: 'active', updated_at: now })
      .eq('connection_id', params.connectionId);
  }

  return { ok: true };
}
