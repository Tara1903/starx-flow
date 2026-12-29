/**
 * StarX-Flow Meta Production Credential Lifecycle & Isolation Architecture (Phase 3)
 * Enforces:
 * - Strict separation between local development tokens, internal platform credentials,
 *   and tenant-specific OAuth / Embedded Signup credentials.
 * - Fail-closed rejection if local development Meta tokens are injected into production.
 * - Least-privilege scope sets per integration (WhatsApp, Instagram, Messenger).
 * - AES-256-GCM server-side storage, rotation, upstream/local revocation, and immutable audit trails.
 * - Zero raw secret exposure in responses, client bundles, or logs.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import {
  getWhatsAppGraphVersion,
  maskSecretToken,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import {
  assertNoDevMetaTokenInProduction,
  INTERNAL_PLATFORM_ORG_ID,
  INTERNAL_PLATFORM_OWNER_ID,
  isMetaGlobalEnvFallbackAllowed,
} from './metaEnvGuard';

export {
  assertNoDevMetaTokenInProduction,
  INTERNAL_PLATFORM_ORG_ID,
  INTERNAL_PLATFORM_OWNER_ID,
  isMetaGlobalEnvFallbackAllowed,
};

export type MetaCredentialTier = 'development_local' | 'internal_platform' | 'tenant_oauth';
export type MetaIntegrationProvider = 'whatsapp' | 'instagram' | 'messenger' | 'catalog';

/**
 * Minimal least-privilege Meta permissions required per channel integration.
 * Messaging channels exclude commerce catalog, insights, ads, posts, comments, and event permissions.
 * Catalog integration is strictly read-only (`catalog_management` + `business_management`) and isolated under provider='catalog'.
 */
export const LEAST_PRIVILEGE_META_SCOPES: Record<MetaIntegrationProvider, readonly string[]> = {
  whatsapp: ['whatsapp_business_management', 'whatsapp_business_messaging'],
  instagram: ['instagram_basic', 'instagram_manage_messages', 'pages_show_list', 'pages_manage_metadata'],
  messenger: ['pages_show_list', 'pages_messaging', 'pages_manage_metadata', 'pages_read_engagement'],
  catalog: ['catalog_management', 'business_management'],
};

export function getMinimumMetaScopes(channel?: string | null): string[] {
  const normalized = (channel || '').trim().toLowerCase();
  if (normalized === 'whatsapp') return [...LEAST_PRIVILEGE_META_SCOPES.whatsapp];
  if (normalized === 'instagram') return [...LEAST_PRIVILEGE_META_SCOPES.instagram];
  if (normalized === 'messenger' || normalized === 'facebook') return [...LEAST_PRIVILEGE_META_SCOPES.messenger];
  if (normalized === 'catalog' || normalized === 'commerce') return [...LEAST_PRIVILEGE_META_SCOPES.catalog];

  return Array.from(
    new Set([
      ...LEAST_PRIVILEGE_META_SCOPES.whatsapp,
      ...LEAST_PRIVILEGE_META_SCOPES.instagram,
      ...LEAST_PRIVILEGE_META_SCOPES.messenger,
    ])
  );
}

/**
 * Classifies granted token permissions against least-privilege channel requirements.
 */
export function evaluateMetaPermissionLeastPrivilege(
  grantedPermissions: string[],
  channels: MetaIntegrationProvider[] = ['whatsapp', 'instagram', 'messenger']
): {
  required: string[];
  missing: string[];
  excessive: string[];
} {
  const requiredSet = new Set<string>();
  for (const ch of channels) {
    for (const s of LEAST_PRIVILEGE_META_SCOPES[ch]) {
      requiredSet.add(s);
    }
  }
  const grantedSet = new Set(grantedPermissions.map((s) => s.trim()).filter(Boolean));
  const missing = Array.from(requiredSet).filter((s) => !grantedSet.has(s));
  const excessive = Array.from(grantedSet).filter((s) => !requiredSet.has(s) && s !== 'public_profile');
  return {
    required: Array.from(requiredSet),
    missing,
    excessive,
  };
}

/**
 * Subscribes a Facebook Page (used for Messenger and/or linked Instagram DMs) to the StarX Flow Meta App
 * so page webhook events (`messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`) are delivered.
 */
export async function subscribeMetaPageToApp(params: {
  pageId: string;
  pageAccessToken: string;
  fields?: string[];
}): Promise<{ subscribed: boolean; error?: string }> {
  const pageId = String(params.pageId || '').trim();
  const pageAccessToken = String(params.pageAccessToken || '').trim();
  if (!/^\d+$/.test(pageId) || !pageAccessToken) {
    return { subscribed: false, error: 'Valid numeric Page ID and Page Access Token required' };
  }

  // Skip upstream Graph API calls for simulated or unit-test tokens
  if (
    pageAccessToken.startsWith('test_') ||
    pageAccessToken.startsWith('EAA_test') ||
    pageAccessToken.includes('simulated')
  ) {
    return { subscribed: false, error: 'Skipped for non-production test credential' };
  }

  const subscribedFields = (
    params.fields && params.fields.length > 0
      ? params.fields
      : ['messages', 'messaging_postbacks', 'messaging_optins', 'message_deliveries', 'message_reads']
  ).join(',');

  try {
    const graphVer = getWhatsAppGraphVersion();
    const res = await fetch(
      `https://graph.facebook.com/${graphVer}/${encodeURIComponent(pageId)}/subscribed_apps`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${pageAccessToken}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ subscribed_fields: subscribedFields }).toString(),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return {
        subscribed: false,
        error: errData?.error?.message || `HTTP ${res.status}`,
      };
    }

    const data = await res.json().catch(() => ({}));
    return { subscribed: data?.success !== false };
  } catch (err: any) {
    return { subscribed: false, error: err?.message || 'Page subscription request failed' };
  }
}

export async function recordMetaCredentialAudit(params: {
  organizationId: string;
  actorUserId?: string | null;
  provider: MetaIntegrationProvider;
  action: 'meta_credential_connected' | 'meta_credential_rotated' | 'meta_credential_revoked' | 'meta_credential_access_denied';
  accountIdentifier?: string | null;
  tokenMask?: string | null;
  tier?: MetaCredentialTier;
  details?: Record<string, unknown>;
}): Promise<void> {
  if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId)) {
    return;
  }

  try {
    await supabaseAdmin.from('audit_logs').insert({
      organization_id: params.organizationId,
      actor_id: isValidUuid(params.actorUserId) ? params.actorUserId : null,
      actor_type: isValidUuid(params.actorUserId) ? 'user' : 'system',
      action: params.action,
      target_type: 'connected_account',
      target_id: params.accountIdentifier || params.provider,
      changes: {
        provider: params.provider,
        tier: params.tier || 'tenant_oauth',
        tokenMask: params.tokenMask || null,
        ...(params.details || {}),
      },
    });
  } catch {
    // Non-blocking audit persistence failure must not break revocation/cleanup paths
  }
}

export async function getWorkspaceMetaCredentialStatus(organizationId: string): Promise<
  Array<{
    provider: MetaIntegrationProvider;
    connected: boolean;
    status: string;
    tier: MetaCredentialTier;
    accountIdentifier: string | null;
    accountName: string | null;
    tokenMask: string | null;
    tokenExpiresAt: string | null;
    updatedAt: string | null;
  }>
> {
  const providers: MetaIntegrationProvider[] = ['whatsapp', 'instagram', 'messenger', 'catalog'];
  if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
    return providers.map((provider) => ({
      provider,
      connected: false,
      status: 'disconnected',
      tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
      accountIdentifier: null,
      accountName: null,
      tokenMask: null,
      tokenExpiresAt: null,
      updatedAt: null,
    }));
  }

  const { data: rows } = await supabaseAdmin
    .from('connected_accounts')
    .select('provider, status, account_identifier, account_name, encrypted_credentials, token_expires_at, metadata, updated_at')
    .eq('organization_id', organizationId)
    .in('provider', providers);

  const byProvider = new Map<string, any>();
  for (const r of rows || []) {
    byProvider.set(r.provider, r);
  }

  return providers.map((provider) => {
    const row = byProvider.get(provider);
    let tokenMask: string | null = (row?.metadata?.token_masked as string) || null;
    if (!tokenMask && typeof row?.encrypted_credentials === 'string' && row.encrypted_credentials.length > 0) {
      try {
        const decrypted = CredentialEncryption.decrypt<Record<string, any>>(row.encrypted_credentials);
        const rawTok = decrypted?.access_token || decrypted?.pageAccessToken || decrypted?.accessToken || '';
        tokenMask = rawTok ? maskSecretToken(String(rawTok)) : null;
      } catch {
        tokenMask = null;
      }
    }

    return {
      provider,
      connected: row?.status === 'connected',
      status: row?.status || 'disconnected',
      tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
      accountIdentifier: row?.account_identifier || null,
      accountName: row?.account_name || null,
      tokenMask,
      tokenExpiresAt: row?.token_expires_at || (row?.metadata?.token_expires_at as string) || null,
      updatedAt: row?.updated_at || null,
    };
  });
}

export async function rotateWorkspaceMetaCredential(params: {
  organizationId: string;
  actorUserId: string;
  provider: MetaIntegrationProvider;
  newAccessToken: string;
  tokenExpiresAt?: string | null;
}): Promise<{ success: boolean; tokenMask: string }> {
  const token = params.newAccessToken.trim();
  if (token.length < 16 || /\s/.test(token)) {
    throw new Error('A valid Meta access token is required for rotation.');
  }
  const tokenMask = maskSecretToken(token) || '••••';

  if (isSupabaseAdminConfigured && isValidUuid(params.organizationId)) {
    const { data: existing } = await supabaseAdmin
      .from('connected_accounts')
      .select('id, account_identifier, encrypted_credentials, metadata')
      .eq('organization_id', params.organizationId)
      .eq('provider', params.provider)
      .maybeSingle();

    if (!existing) {
      throw new Error(`No ${params.provider} connection found in this workspace to rotate.`);
    }

    let decrypted: Record<string, any> = {};
    if (existing.encrypted_credentials) {
      try {
        decrypted = CredentialEncryption.decrypt<Record<string, any>>(existing.encrypted_credentials) || {};
      } catch {
        decrypted = {};
      }
    }

    const updatedSecrets =
      params.provider === 'whatsapp'
        ? { ...decrypted, access_token: token }
        : { ...decrypted, pageAccessToken: token };

    const encrypted = CredentialEncryption.encrypt(updatedSecrets);
    const updatedMeta = {
      ...(existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
      token_masked: tokenMask,
      has_access_token: true,
      rotatedAt: new Date().toISOString(),
    };

    const { error } = await supabaseAdmin
      .from('connected_accounts')
      .update({
        status: 'connected',
        encrypted_credentials: encrypted,
        token_expires_at: params.tokenExpiresAt || null,
        metadata: updatedMeta,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .eq('organization_id', params.organizationId);

    if (error) {
      throw new Error('Failed to rotate workspace Meta credential.');
    }

    await recordMetaCredentialAudit({
      organizationId: params.organizationId,
      actorUserId: params.actorUserId,
      provider: params.provider,
      action: 'meta_credential_rotated',
      accountIdentifier: existing.account_identifier,
      tokenMask,
    });
  }

  return { success: true, tokenMask };
}

export async function revokeWorkspaceMetaConnection(params: {
  organizationId: string;
  actorUserId: string;
  provider: MetaIntegrationProvider;
  revokeUpstream?: boolean;
}): Promise<{ revokedUpstream: boolean; tokenMask: string | null }> {
  let rawTokenToRevoke: string | null = null;
  let accountIdentifier: string | null = null;

  if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId)) {
    return { revokedUpstream: false, tokenMask: null };
  }

  const { data: existing } = await supabaseAdmin
    .from('connected_accounts')
    .select('id, account_identifier, encrypted_credentials, metadata')
    .eq('organization_id', params.organizationId)
    .eq('provider', params.provider)
    .maybeSingle();

  accountIdentifier = existing?.account_identifier || null;
  if (existing?.encrypted_credentials) {
    try {
      const decrypted = CredentialEncryption.decrypt<Record<string, any>>(existing.encrypted_credentials) || {};
      rawTokenToRevoke = String(
        decrypted.access_token || decrypted.pageAccessToken || decrypted.accessToken || ''
      ).trim() || null;
    } catch {
      rawTokenToRevoke = null;
    }
  }

  const tokenMask = rawTokenToRevoke ? maskSecretToken(rawTokenToRevoke) : null;
  let revokedUpstream = false;

  if (
    params.revokeUpstream === true &&
    rawTokenToRevoke &&
    !rawTokenToRevoke.startsWith('test_') &&
    !rawTokenToRevoke.startsWith('EAA_test') &&
    !rawTokenToRevoke.includes('simulated')
  ) {
    try {
      const graphVer = getWhatsAppGraphVersion();
      const res = await fetch(`https://graph.facebook.com/${graphVer}/me/permissions`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${rawTokenToRevoke}`,
        },
        signal: AbortSignal.timeout(5000),
      });
      revokedUpstream = res.ok;
    } catch {
      revokedUpstream = false;
    }
  }

  // Clear encrypted secrets and mark disconnected inside this workspace only
  await supabaseAdmin
    .from('connected_accounts')
    .update({
      status: 'disconnected',
      encrypted_credentials: '',
      token_expires_at: null,
      metadata: {
        ...(existing?.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
        token_masked: null,
        has_access_token: false,
        revokedAt: new Date().toISOString(),
        revokedUpstream,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('organization_id', params.organizationId)
    .eq('provider', params.provider);

  const channelKey =
    params.provider === 'whatsapp'
      ? 'WhatsApp'
      : params.provider === 'instagram'
        ? 'Instagram'
        : params.provider === 'messenger'
          ? 'Messenger'
          : null;

  if (channelKey && isValidUuid(params.actorUserId) && params.organizationId === INTERNAL_PLATFORM_ORG_ID) {
    await supabaseAdmin
      .from('connected_channels')
      .update({ is_connected: false, credentials: {}, last_synced: new Date().toISOString() })
      .eq('user_id', params.actorUserId)
      .eq('channel_key', channelKey);
  }

  if (params.provider === 'catalog') {
    await supabaseAdmin
      .from('meta_catalogs')
      .update({
        sync_enabled: false,
        is_selected: false,
        sync_status: 'idle',
        next_sync_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', params.organizationId);
  }

  await recordMetaCredentialAudit({
    organizationId: params.organizationId,
    actorUserId: params.actorUserId,
    provider: params.provider,
    action: 'meta_credential_revoked',
    accountIdentifier,
    tokenMask,
    details: { revokedUpstream },
  });

  return { revokedUpstream, tokenMask };
}
