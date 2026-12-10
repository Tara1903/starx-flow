/**
 * StarX Flow — Integration Health Service
 * Evaluates live configuration, token validity, cooldowns, and external approval gates
 * across messaging, email, calendar, AI, billing, and mobile push integrations.
 * Never returns raw tokens, API keys, or decrypted secrets.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { CredentialEncryption } from '@/lib/security/encryption';
import { AIProvider } from '@/lib/ai/provider';
import { SINGLE_PLATFORM_CHANNEL_AVAILABILITY } from '@/lib/plans';
import {
  WhatsAppCloudProvider,
  getWhatsAppGraphVersion,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { detectPqcRuntimeCapabilities } from '@/lib/crypto/pqcAgility';
import { getHybridServiceAuthMode } from '@/lib/crypto/hybridAuth';

export type IntegrationHealthStatus =
  | 'verified'
  | 'configured_unverified'
  | 'incomplete'
  | 'expired'
  | 'pending_external_approval'
  | 'cooldown'
  | 'unavailable'
  | 'disconnected';

export type IntegrationCategory =
  | 'email'
  | 'ai'
  | 'calendar'
  | 'mobile'
  | 'billing'
  | 'messaging';

export interface IntegrationHealthItem {
  key:
    | 'resend_email'
    | 'nvidia_ai'
    | 'google_gemini'
    | 'google_calendar'
    | 'microsoft_outlook'
    | 'firebase_fcm'
    | 'creem_billing'
    | 'whatsapp_cloud'
    | 'instagram_messaging'
    | 'facebook_messenger';
  name: string;
  category: IntegrationCategory;
  status: IntegrationHealthStatus;
  badgeLabel: string;
  summary: string;
  detail: string;
  lastCheckedAt: string;
  lastActivityAt?: string | null;
  lastError?: string | null;
  requiresExternalApproval?: boolean;
  pendingApprovalNote?: string | null;
  actionLabel?: string;
  actionTarget?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface WorkspaceIntegrationHealthReport {
  organizationId: string;
  checkedAt: string;
  fromCache: boolean;
  summary: {
    total: number;
    verified: number;
    readyOrConfigured: number;
    attentionNeeded: number;
    pendingApproval: number;
  };
  integrations: IntegrationHealthItem[];
}

const CACHE_TTL_MS = 90_000;
const cachedHealthByOrg = new Map<
  string,
  { expiresAt: number; report: WorkspaceIntegrationHealthReport }
>();

function isRealEnvValue(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed) return false;
  return (
    !lower.includes('placeholder') &&
    !lower.includes('your-') &&
    !lower.includes('your_') &&
    !lower.startsWith('replace-') &&
    lower !== 'simulated'
  );
}

function isTokenExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const ms = Date.parse(expiresAt);
  if (Number.isNaN(ms)) return false;
  return ms <= Date.now();
}

function canDecryptSecret(encrypted?: string | null): boolean {
  if (!encrypted || typeof encrypted !== 'string') return false;
  if (!encrypted.startsWith('enc:v1:')) return false;
  try {
    const decrypted = CredentialEncryption.decrypt<Record<string, unknown>>(encrypted);
    return Boolean(decrypted && typeof decrypted === 'object');
  } catch {
    return false;
  }
}

export function clearIntegrationHealthCache(organizationId?: string): void {
  if (organizationId) {
    cachedHealthByOrg.delete(organizationId);
    return;
  }
  cachedHealthByOrg.clear();
}

export function getPublicSystemHealth() {
  const aiStatus = AIProvider.getProviderHealthStatus();
  const emailConfigured = isRealEnvValue(process.env.RESEND_API_KEY);
  const aiReady =
    aiStatus.geminiConfigured || (aiStatus.nvidiaConfigured && !aiStatus.nvidiaInCooldown);
  const status = isSupabaseAdminConfigured && aiReady ? 'ok' : 'degraded';
  const pqc = detectPqcRuntimeCapabilities();

  return {
    status,
    timestamp: new Date().toISOString(),
    service: 'starx-flow',
    checks: {
      database: isSupabaseAdminConfigured ? 'configured' : 'unconfigured',
      ai: aiReady ? 'ready' : aiStatus.nvidiaInCooldown ? 'cooldown' : 'unconfigured',
      email: emailConfigured ? 'configured' : 'unconfigured',
    },
    cryptography: {
      nodeVersion: pqc.nodeVersion,
      opensslVersion: pqc.opensslVersion,
      ed25519: pqc.ed25519,
      mlDsa65: pqc.mlDsa65,
      mlKem768: pqc.mlKem768,
      hybridSignaturesReady: pqc.hybridSignaturesReady,
      hybridKemReady: pqc.hybridKemReady,
      hybridServiceAuthMode: getHybridServiceAuthMode(),
    },
  };
}

export class IntegrationHealthService {
  static async getWorkspaceHealth(params: {
    organizationId?: string | null;
    userId?: string | null;
    probe?: boolean;
  }): Promise<WorkspaceIntegrationHealthReport> {
    const resolvedOrg =
      (await lookupExistingOrganizationId(params.userId || '', params.organizationId)) ||
      params.organizationId ||
      params.userId ||
      'preview';

    const probe = Boolean(params.probe);
    const nowMs = Date.now();

    if (!probe) {
      const cached = cachedHealthByOrg.get(resolvedOrg);
      if (cached && cached.expiresAt > nowMs) {
        return {
          ...cached.report,
          fromCache: true,
        };
      }
    }

    const checkedAt = new Date().toISOString();
    const accountsByProvider = new Map<string, any>();
    let activeMobileDevices = 0;

    if (isSupabaseAdminConfigured && isValidUuid(resolvedOrg)) {
      const [accountsRes, devicesRes] = await Promise.all([
        supabaseAdmin
          .from('connected_accounts')
          .select(
            'provider, status, account_identifier, account_name, encrypted_credentials, token_expires_at, metadata, updated_at'
          )
          .eq('organization_id', resolvedOrg),
        supabaseAdmin
          .from('mobile_push_devices')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', resolvedOrg)
          .eq('is_active', true),
      ]);

      for (const row of accountsRes.data || []) {
        accountsByProvider.set(String(row.provider).toLowerCase(), row);
      }
      activeMobileDevices = Number(devicesRes.count || 0);
    }

    const aiStatus = AIProvider.getProviderHealthStatus();
    const metaVersion = getWhatsAppGraphVersion();
    const integrations: IntegrationHealthItem[] = [];

    // 1. Resend Email
    const hasResendKey = isRealEnvValue(process.env.RESEND_API_KEY);
    const hasResendWebhook = isRealEnvValue(process.env.RESEND_WEBHOOK_SECRET);
    const resendAccount = accountsByProvider.get('resend_email');
    let resendStatus: IntegrationHealthStatus = hasResendKey
      ? hasResendWebhook
        ? 'configured_unverified'
        : 'incomplete'
      : 'unavailable';
    let resendDetail = hasResendKey
      ? hasResendWebhook
        ? 'API key and inbound webhook secret are configured.'
        : 'API key configured; RESEND_WEBHOOK_SECRET is missing for webhook verification.'
      : 'RESEND_API_KEY is not configured in environment.';
    let resendError: string | null = null;

    if (hasResendKey && probe) {
      try {
        const res = await fetch('https://api.resend.com/domains', {
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          resendStatus = hasResendWebhook ? 'verified' : 'incomplete';
          resendDetail = hasResendWebhook
            ? 'Resend API authenticated and webhook secret configured.'
            : 'Resend API reachable, but RESEND_WEBHOOK_SECRET is missing.';
        } else {
          resendStatus = res.status === 401 || res.status === 403 ? 'expired' : 'incomplete';
          resendError = `Resend API returned HTTP ${res.status}`;
          resendDetail = resendError;
        }
      } catch (err: any) {
        resendStatus = 'configured_unverified';
        resendError = err?.message || 'Resend probe timed out';
      }
    }

    integrations.push({
      key: 'resend_email',
      name: 'Resend Email System',
      category: 'email',
      status: resendStatus,
      badgeLabel:
        resendStatus === 'verified'
          ? 'Verified'
          : resendStatus === 'configured_unverified'
            ? 'Configured'
            : resendStatus === 'expired'
              ? 'Auth error'
              : resendStatus === 'incomplete'
                ? 'Incomplete'
                : 'Unavailable',
      summary: resendAccount?.account_identifier
        ? `Inbox ${resendAccount.account_identifier}`
        : 'Sending: notifications@starx-flow.runs-on.dev',
      detail: resendDetail,
      lastCheckedAt: checkedAt,
      lastActivityAt: resendAccount?.updated_at || null,
      lastError: resendError,
      actionLabel: 'Verify email setup',
      actionTarget: 'settings',
      metadata: {
        webhookSecretConfigured: hasResendWebhook,
        inboxProvisioned: Boolean(resendAccount?.status === 'connected'),
      },
    });

    // 2. NVIDIA AI
    let nvidiaStatus: IntegrationHealthStatus = !aiStatus.nvidiaConfigured
      ? 'unavailable'
      : aiStatus.nvidiaInCooldown
        ? 'cooldown'
        : 'configured_unverified';
    let nvidiaDetail = !aiStatus.nvidiaConfigured
      ? 'NVIDIA_API_KEY is not configured.'
      : aiStatus.nvidiaInCooldown
        ? `Circuit breaker active until ${aiStatus.nvidiaCooldownUntil}. Gemini remains available as fallback.`
        : `Model ${aiStatus.nvidiaModel} configured.`;
    let nvidiaError: string | null = null;

    if (aiStatus.nvidiaConfigured && !aiStatus.nvidiaInCooldown && probe) {
      try {
        const res = await fetch('https://integrate.api.nvidia.com/v1/models', {
          headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}` },
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          nvidiaStatus = 'verified';
          nvidiaDetail = `NVIDIA NIM reachable (${aiStatus.nvidiaModel}).`;
        } else {
          nvidiaStatus = res.status === 401 ? 'expired' : 'cooldown';
          nvidiaError = `NVIDIA endpoint HTTP ${res.status}`;
          nvidiaDetail = nvidiaError;
        }
      } catch (err: any) {
        nvidiaStatus = 'configured_unverified';
        nvidiaError = err?.message || 'Probe failed';
      }
    }

    integrations.push({
      key: 'nvidia_ai',
      name: 'NVIDIA NIM Reasoning',
      category: 'ai',
      status: nvidiaStatus,
      badgeLabel:
        nvidiaStatus === 'verified'
          ? 'Verified'
          : nvidiaStatus === 'cooldown'
            ? 'Cooldown'
            : nvidiaStatus === 'expired'
              ? 'Auth error'
              : nvidiaStatus === 'configured_unverified'
                ? 'Ready'
                : 'Unavailable',
      summary: `Model: ${aiStatus.nvidiaModel}`,
      detail: nvidiaDetail,
      lastCheckedAt: checkedAt,
      lastError: nvidiaError,
      metadata: {
        inCooldown: aiStatus.nvidiaInCooldown,
        cooldownUntil: aiStatus.nvidiaCooldownUntil,
      },
    });

    // 3. Google Gemini AI
    let geminiStatus: IntegrationHealthStatus = aiStatus.geminiConfigured
      ? 'configured_unverified'
      : 'unavailable';
    let geminiDetail = aiStatus.geminiConfigured
      ? `Model ${aiStatus.geminiModel} configured.`
      : 'GEMINI_API_KEY is not configured.';
    let geminiError: string | null = null;

    if (aiStatus.geminiConfigured && probe) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiStatus.geminiModel)}?key=${encodeURIComponent(process.env.GEMINI_API_KEY || '')}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (res.ok) {
          geminiStatus = 'verified';
          geminiDetail = `Gemini API reachable (${aiStatus.geminiModel}).`;
        } else {
          geminiStatus = res.status === 401 || res.status === 403 ? 'expired' : 'incomplete';
          geminiError = `Gemini API HTTP ${res.status}`;
          geminiDetail = geminiError;
        }
      } catch (err: any) {
        geminiStatus = 'configured_unverified';
        geminiError = err?.message || 'Probe timed out';
      }
    }

    integrations.push({
      key: 'google_gemini',
      name: 'Google Gemini AI',
      category: 'ai',
      status: geminiStatus,
      badgeLabel:
        geminiStatus === 'verified'
          ? 'Verified'
          : geminiStatus === 'configured_unverified'
            ? 'Ready'
            : geminiStatus === 'expired'
              ? 'Auth error'
              : geminiStatus === 'incomplete'
                ? 'Degraded'
                : 'Unavailable',
      summary: `Model: ${aiStatus.geminiModel}`,
      detail: geminiDetail,
      lastCheckedAt: checkedAt,
      lastError: geminiError,
    });

    // 4. Google Calendar
    const gcalEnvOk =
      isRealEnvValue(process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID) &&
      isRealEnvValue(
        process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET
      );
    const gcalRow = accountsByProvider.get('google_calendar');
    const gcalHasVault = canDecryptSecret(gcalRow?.encrypted_credentials);
    const gcalExpired =
      gcalRow?.status === 'expired' ||
      gcalRow?.status === 'revoked' ||
      (Boolean(gcalRow?.token_expires_at) &&
        isTokenExpired(gcalRow.token_expires_at) &&
        !gcalRow?.metadata?.hasRefreshToken &&
        !gcalHasVault);

    let gcalStatus: IntegrationHealthStatus;
    let gcalDetail: string;
    if (gcalRow?.status === 'connected') {
      gcalStatus = !gcalHasVault ? 'incomplete' : gcalExpired ? 'expired' : 'verified';
      gcalDetail = !gcalHasVault
        ? 'Connected account missing decryptable OAuth credentials.'
        : gcalExpired
          ? 'Google OAuth token expired; reconnect Google Calendar.'
          : `Synced calendar for ${gcalRow.account_identifier || gcalRow.account_name || 'workspace'}.`;
    } else if (!gcalEnvOk) {
      gcalStatus = 'unavailable';
      gcalDetail = 'Google Calendar OAuth client credentials are not configured.';
    } else {
      gcalStatus = 'pending_external_approval';
      gcalDetail =
        'Public Google OAuth app verification is pending; authorized test users can still connect via OAuth.';
    }

    integrations.push({
      key: 'google_calendar',
      name: 'Google Calendar',
      category: 'calendar',
      status: gcalStatus,
      badgeLabel:
        gcalStatus === 'verified'
          ? 'Verified'
          : gcalStatus === 'expired'
            ? 'Expired'
            : gcalStatus === 'incomplete'
              ? 'Incomplete'
              : gcalStatus === 'pending_external_approval'
                ? 'OAuth review pending'
                : 'Unavailable',
      summary:
        gcalRow?.status === 'connected'
          ? gcalRow.account_identifier || 'Connected'
          : 'Two-way booking sync & busy lock',
      detail: gcalDetail,
      lastCheckedAt: checkedAt,
      lastActivityAt: gcalRow?.updated_at || null,
      requiresExternalApproval: gcalStatus === 'pending_external_approval',
      pendingApprovalNote:
        gcalStatus === 'pending_external_approval'
          ? 'Google OAuth public verification pending'
          : null,
      actionLabel: gcalRow?.status === 'connected' ? 'Manage' : 'Connect',
      actionTarget: 'settings',
    });

    // 5. Microsoft Outlook Calendar
    const outlookEnvOk =
      isRealEnvValue(process.env.MICROSOFT_CLIENT_ID || process.env.AZURE_CLIENT_ID) &&
      isRealEnvValue(process.env.MICROSOFT_CLIENT_SECRET || process.env.AZURE_CLIENT_SECRET);
    const outlookRow = accountsByProvider.get('microsoft_calendar');
    const outlookVault = canDecryptSecret(outlookRow?.encrypted_credentials);
    let outlookStatus: IntegrationHealthStatus = 'disconnected';
    let outlookDetail = 'Not connected. Connect Microsoft Outlook for calendar sync.';
    if (outlookRow?.status === 'connected') {
      outlookStatus = !outlookVault
        ? 'incomplete'
        : isTokenExpired(outlookRow.token_expires_at)
          ? 'expired'
          : 'verified';
      outlookDetail =
        outlookStatus === 'verified'
          ? `Connected as ${outlookRow.account_identifier || 'Microsoft account'}.`
          : outlookStatus === 'expired'
            ? 'Microsoft token expired; reconnect Outlook Calendar.'
            : 'Connected Outlook entry has invalid encrypted credentials.';
    } else if (!outlookEnvOk) {
      outlookStatus = 'incomplete';
      outlookDetail = 'Microsoft OAuth client credentials are not configured in environment.';
    }

    integrations.push({
      key: 'microsoft_outlook',
      name: 'Microsoft Outlook Calendar',
      category: 'calendar',
      status: outlookStatus,
      badgeLabel:
        outlookStatus === 'verified'
          ? 'Verified'
          : outlookStatus === 'expired'
            ? 'Expired'
            : outlookStatus === 'incomplete'
              ? 'Incomplete'
              : 'Disconnected',
      summary: outlookRow?.account_identifier || 'Microsoft Graph calendar sync',
      detail: outlookDetail,
      lastCheckedAt: checkedAt,
      lastActivityAt: outlookRow?.updated_at || null,
      actionLabel: outlookRow?.status === 'connected' ? 'Manage' : 'Connect',
      actionTarget: 'settings',
    });

    // 6. Firebase Cloud Messaging (Android Push)
    let fcmStatus: IntegrationHealthStatus = 'unavailable';
    let fcmDetail = 'FCM_SERVICE_ACCOUNT_JSON is not configured.';
    const rawFcm = process.env.FCM_SERVICE_ACCOUNT_JSON;
    if (isRealEnvValue(rawFcm)) {
      try {
        const parsed = JSON.parse(rawFcm || '{}');
        if (parsed.project_id && parsed.client_email && parsed.private_key) {
          fcmStatus = activeMobileDevices > 0 ? 'verified' : 'configured_unverified';
          fcmDetail =
            activeMobileDevices > 0
              ? `FCM configured for project ${parsed.project_id}; ${activeMobileDevices} active Android device(s).`
              : `FCM configured for project ${parsed.project_id}; no Android devices registered yet.`;
        } else {
          fcmStatus = 'incomplete';
          fcmDetail = 'FCM_SERVICE_ACCOUNT_JSON is missing required service account fields.';
        }
      } catch {
        fcmStatus = 'incomplete';
        fcmDetail = 'FCM_SERVICE_ACCOUNT_JSON could not be parsed as valid JSON.';
      }
    }

    integrations.push({
      key: 'firebase_fcm',
      name: 'Android Push (Firebase FCM)',
      category: 'mobile',
      status: fcmStatus,
      badgeLabel:
        fcmStatus === 'verified'
          ? 'Verified'
          : fcmStatus === 'configured_unverified'
            ? 'Ready'
            : fcmStatus === 'incomplete'
              ? 'Incomplete'
              : 'Unavailable',
      summary:
        activeMobileDevices > 0
          ? `${activeMobileDevices} active device(s)`
          : 'Mobile push alerts & handoff notices',
      detail: fcmDetail,
      lastCheckedAt: checkedAt,
      metadata: { activeDevices: activeMobileDevices },
    });

    // 7. Creem Billing
    const hasCreemKey = isRealEnvValue(process.env.CREEM_API_KEY);
    const hasCreemWebhook = isRealEnvValue(process.env.CREEM_WEBHOOK_SECRET);
    const creemStatus: IntegrationHealthStatus = !hasCreemKey
      ? 'unavailable'
      : hasCreemWebhook
        ? 'configured_unverified'
        : 'incomplete';

    integrations.push({
      key: 'creem_billing',
      name: 'Creem Billing',
      category: 'billing',
      status: creemStatus,
      badgeLabel:
        creemStatus === 'configured_unverified'
          ? 'Configured'
          : creemStatus === 'incomplete'
            ? 'Incomplete'
            : 'Unavailable',
      summary: 'Subscriptions ($19–$99/mo & annual)',
      detail: !hasCreemKey
        ? 'CREEM_API_KEY is missing.'
        : hasCreemWebhook
          ? 'Creem API key and webhook signature verification secret are configured.'
          : 'CREEM_API_KEY configured; CREEM_WEBHOOK_SECRET is missing.',
      lastCheckedAt: checkedAt,
      actionLabel: 'Billing',
      actionTarget: 'settings',
    });

    // 8. WhatsApp Cloud API
    const waRow = accountsByProvider.get('whatsapp');
    const waAvailability = SINGLE_PLATFORM_CHANNEL_AVAILABILITY.whatsapp;
    let waStatus: IntegrationHealthStatus = 'pending_external_approval';
    let waDetail =
      waAvailability.detail || 'Awaiting Meta Cloud API approval for public messaging.';
    let waError: string | null = null;

    if (waRow?.status === 'connected') {
      const hasVault = canDecryptSecret(waRow.encrypted_credentials);
      if (!hasVault) {
        waStatus = 'incomplete';
        waDetail = 'WhatsApp connection is missing valid encrypted credentials.';
      } else if (probe) {
        const waHealth = await WhatsAppCloudProvider.inspectHealth({
          organizationId: isValidUuid(resolvedOrg) ? resolvedOrg : null,
          userId: params.userId || null,
        });
        waStatus =
          waHealth.tokenValid === false
            ? 'expired'
            : waHealth.graphReachable
              ? 'verified'
              : 'incomplete';
        waError = waHealth.lastApiError;
        waDetail = waHealth.graphReachable
          ? `Connected (${waHealth.displayPhoneNumber || waHealth.phoneNumberId || 'Cloud API'}).`
          : waError || 'WhatsApp Graph API check failed.';
      } else {
        waStatus = isTokenExpired(waRow.token_expires_at) ? 'expired' : 'configured_unverified';
        waDetail =
          waStatus === 'expired'
            ? 'WhatsApp token expired; reconnect in WhatsApp setup.'
            : `Cloud API connected (${waRow.account_name || waRow.account_identifier || 'Verified'}).`;
      }
    }

    integrations.push({
      key: 'whatsapp_cloud',
      name: 'WhatsApp Business Cloud API',
      category: 'messaging',
      status: waStatus,
      badgeLabel:
        waStatus === 'verified'
          ? 'Verified'
          : waStatus === 'configured_unverified'
            ? 'Connected'
            : waStatus === 'expired'
              ? 'Expired'
              : waStatus === 'incomplete'
                ? 'Incomplete'
                : 'Awaiting Meta approval',
      summary: waRow?.account_name || waRow?.account_identifier || 'Official Meta Cloud API',
      detail: waDetail,
      lastCheckedAt: checkedAt,
      lastActivityAt: waRow?.updated_at || null,
      lastError: waError,
      requiresExternalApproval: waStatus === 'pending_external_approval',
      pendingApprovalNote:
        waStatus === 'pending_external_approval' ? 'Awaiting Meta approval' : null,
      actionLabel: waRow?.status === 'connected' ? 'Manage WhatsApp' : 'Setup WhatsApp',
      actionTarget: 'whatsapp',
    });

    // 9 & 10. Instagram & Facebook Messenger
    const hasMetaAppSecret = isRealEnvValue(process.env.META_APP_SECRET);
    const metaSpecs: Array<{
      provider: 'instagram' | 'messenger';
      key: 'instagram_messaging' | 'facebook_messenger';
      name: string;
      summaryFallback: string;
    }> = [
      {
        provider: 'instagram',
        key: 'instagram_messaging',
        name: 'Instagram Direct Messaging',
        summaryFallback: 'Instagram DM & 24h messaging window',
      },
      {
        provider: 'messenger',
        key: 'facebook_messenger',
        name: 'Facebook Messenger',
        summaryFallback: 'Facebook Page messaging & engagement',
      },
    ];

    for (const spec of metaSpecs) {
      const row = accountsByProvider.get(spec.provider);
      let status: IntegrationHealthStatus = 'pending_external_approval';
      let detail = 'Awaiting Meta app review approval for general customer onboarding.';
      let errorMsg: string | null = null;

      if (row?.status === 'connected') {
        const hasVault = canDecryptSecret(row.encrypted_credentials);
        if (!hasVault || !hasMetaAppSecret) {
          status = 'incomplete';
          detail = !hasVault
            ? 'Encrypted Meta page credentials are missing or invalid.'
            : 'META_APP_SECRET is required to verify Meta webhook signatures.';
        } else if (isTokenExpired(row.token_expires_at)) {
          status = 'expired';
          detail = 'Meta page token expired; reconnect page to restore delivery.';
        } else if (probe) {
          try {
            const decrypted = CredentialEncryption.decrypt<{
              pageAccessToken?: string;
              accessToken?: string;
            }>(row.encrypted_credentials);
            const token = decrypted?.pageAccessToken || decrypted?.accessToken || '';
            if (!token) {
              status = 'incomplete';
              detail = 'Page access token missing inside vault payload.';
            } else {
              const graphRes = await fetch(
                `https://graph.facebook.com/${metaVersion}/me?fields=id,name&access_token=${encodeURIComponent(token)}`,
                { signal: AbortSignal.timeout(4000) }
              );
              if (graphRes.ok) {
                status = 'verified';
                detail = `Meta Graph token verified for ${row.account_name || row.account_identifier || spec.name}.`;
              } else {
                status = graphRes.status === 401 || graphRes.status === 400 ? 'expired' : 'incomplete';
                errorMsg = `Meta Graph HTTP ${graphRes.status}`;
                detail = errorMsg;
              }
            }
          } catch (err: any) {
            status = 'configured_unverified';
            errorMsg = err?.message || 'Graph API probe timed out';
            detail = errorMsg || 'Graph probe timed out';
          }
        } else {
          status = 'configured_unverified';
          detail = `Connected (${row.account_name || row.account_identifier || 'Page configured'}).`;
        }
      }

      integrations.push({
        key: spec.key,
        name: spec.name,
        category: 'messaging',
        status,
        badgeLabel:
          status === 'verified'
            ? 'Verified'
            : status === 'configured_unverified'
              ? 'Connected'
              : status === 'expired'
                ? 'Expired'
                : status === 'incomplete'
                  ? 'Incomplete'
                  : 'Awaiting Meta approval',
        summary: row?.account_name || row?.account_identifier || spec.summaryFallback,
        detail,
        lastCheckedAt: checkedAt,
        lastActivityAt: row?.updated_at || null,
        lastError: errorMsg,
        requiresExternalApproval: status === 'pending_external_approval',
        pendingApprovalNote:
          status === 'pending_external_approval' ? 'Awaiting Meta approval' : null,
        actionLabel: row?.status === 'connected' ? 'Manage' : 'Configure',
        actionTarget: 'settings',
      });
    }

    const report: WorkspaceIntegrationHealthReport = {
      organizationId: resolvedOrg,
      checkedAt,
      fromCache: false,
      summary: {
        total: integrations.length,
        verified: integrations.filter((i) => i.status === 'verified').length,
        readyOrConfigured: integrations.filter((i) => i.status === 'configured_unverified').length,
        attentionNeeded: integrations.filter((i) =>
          ['incomplete', 'expired', 'cooldown', 'unavailable'].includes(i.status)
        ).length,
        pendingApproval: integrations.filter((i) => i.status === 'pending_external_approval').length,
      },
      integrations,
    };

    cachedHealthByOrg.set(resolvedOrg, {
      expiresAt: nowMs + CACHE_TTL_MS,
      report,
    });

    return report;
  }
}
