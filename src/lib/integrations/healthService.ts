/**
 * StarX Flow — Integration Health Service
 * Separates customer-facing workspace integration health from platform-internal
 * infrastructure diagnostics (email transport, AI providers, billing, push, OAuth apps).
 * Never returns raw tokens, API keys, webhook secrets, or decrypted credentials.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { CredentialEncryption } from '@/lib/security/encryption';
import { AIProvider } from '@/lib/ai/provider';
import { DEFAULT_NVIDIA_MODEL, NVIDIA_LIGHTNING_CAPABILITIES } from '@/lib/ai/nvidiaModels';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { isPlatformAllowed, type EffectiveEntitlements } from '@/lib/entitlements/entitlementEngine';
import { SINGLE_PLATFORM_CHANNEL_AVAILABILITY } from '@/lib/plans';
import {
  WhatsAppCloudProvider,
  getWhatsAppGraphVersion,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { getLightweightPqcReadiness } from '@/lib/crypto/pqcAgility';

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
  | 'website'
  | 'email'
  | 'ai'
  | 'calendar'
  | 'messaging'
  | 'catalog'
  | 'mobile'
  | 'billing';

export type IntegrationScope = 'customer_workspace' | 'platform_infrastructure';

export type CustomerIntegrationKey =
  | 'website_chat'
  | 'business_email'
  | 'ai_workforce'
  | 'google_calendar'
  | 'microsoft_outlook'
  | 'whatsapp_cloud'
  | 'instagram_messaging'
  | 'facebook_messenger'
  | 'product_catalog';

export type PlatformInfrastructureKey =
  | 'resend_email'
  | 'nvidia_ai'
  | 'google_gemini'
  | 'firebase_fcm'
  | 'creem_billing'
  | 'meta_app_review'
  | 'google_oauth_app'
  | 'microsoft_oauth_app';

export type IntegrationHealthKey = CustomerIntegrationKey | PlatformInfrastructureKey;

export interface IntegrationStatusDimensions {
  accountConnection: 'connected' | 'not_connected' | 'platform_managed';
  providerAuthorization: 'authorized' | 'unverified' | 'expired' | 'missing' | 'not_applicable';
  externalApprovalRequired: boolean;
  operationalReadiness: 'operational' | 'limited' | 'attention_needed' | 'unavailable';
  workspaceProvisioned: boolean;
  subscriptionEligible: boolean;
  serviceDegradation: boolean;
}

export interface IntegrationHealthItem {
  key: IntegrationHealthKey;
  scope: IntegrationScope;
  name: string;
  category: IntegrationCategory;
  status: IntegrationHealthStatus;
  badgeLabel: string;
  summary: string;
  detail: string;
  dimensions: IntegrationStatusDimensions;
  lastCheckedAt: string;
  lastActivityAt?: string | null;
  lastError?: string | null;
  requiresExternalApproval?: boolean;
  pendingApprovalNote?: string | null;
  actionLabel?: string;
  actionTarget?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface IntegrationHealthSummary {
  total: number;
  verified: number;
  readyOrConfigured: number;
  attentionNeeded: number;
  pendingApproval: number;
  degraded: number;
}

export interface WorkspaceIntegrationHealthReport {
  scope: 'customer_workspace';
  organizationId: string;
  checkedAt: string;
  fromCache: boolean;
  summary: IntegrationHealthSummary;
  integrations: IntegrationHealthItem[];
}

export interface PlatformInfrastructureHealthReport {
  scope: 'platform_infrastructure';
  checkedAt: string;
  fromCache: boolean;
  summary: IntegrationHealthSummary;
  infrastructure: IntegrationHealthItem[];
}

const CACHE_TTL_MS = 30_000;
const cachedHealthByOrg = new Map<
  string,
  { expiresAt: number; report: WorkspaceIntegrationHealthReport }
>();
let cachedPlatformHealth: {
  expiresAt: number;
  report: PlatformInfrastructureHealthReport;
} | null = null;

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
  // Remediates F-03: recognize both legacy enc:v1: and separated enc:v2: envelopes
  if (encrypted.startsWith('enc:v2:')) {
    const parts = encrypted.split(':');
    return parts.length === 5 && parts[2].length === 24 && parts[3].length === 32 && parts[4].length > 0;
  }
  if (!encrypted.startsWith('enc:v1:')) return false;
  try {
    const decrypted = CredentialEncryption.decrypt<Record<string, unknown>>(encrypted);
    return Boolean(decrypted && typeof decrypted === 'object');
  } catch {
    return false;
  }
}

function sanitizeCustomerEmailLabel(identifier?: string | null): string {
  if (!identifier) return 'Workspace email inbox';
  const lower = identifier.toLowerCase();
  if (
    lower.includes('resend') ||
    lower.includes('aisilalune') ||
    lower.includes('starx-flow.runs-on.dev')
  ) {
    return 'Managed workspace inbox';
  }
  return identifier;
}

function buildSummary(items: IntegrationHealthItem[]): IntegrationHealthSummary {
  return {
    total: items.length,
    verified: items.filter((i) => i.status === 'verified').length,
    readyOrConfigured: items.filter((i) => i.status === 'configured_unverified').length,
    attentionNeeded: items.filter((i) =>
      ['incomplete', 'expired', 'cooldown', 'unavailable'].includes(i.status)
    ).length,
    pendingApproval: items.filter((i) => i.status === 'pending_external_approval').length,
    degraded: items.filter((i) => i.dimensions.serviceDegradation).length,
  };
}

export function clearIntegrationHealthCache(organizationId?: string): void {
  if (organizationId) {
    cachedHealthByOrg.delete(organizationId);
    return;
  }
  cachedHealthByOrg.clear();
  cachedPlatformHealth = null;
}

export function getPublicSystemHealth() {
  const aiStatus = AIProvider.getProviderHealthStatus();
  const emailConfigured = isRealEnvValue(process.env.RESEND_API_KEY);
  const aiReady =
    aiStatus.geminiConfigured || (aiStatus.nvidiaConfigured && !aiStatus.nvidiaInCooldown);
  const status = isSupabaseAdminConfigured && aiReady ? 'ok' : 'degraded';
  const pqc = getLightweightPqcReadiness();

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
      nodeMajor: Number(pqc.nodeVersion.split('.')[0] || 0),
      pqcRuntimeSupported: pqc.hybridSignaturesReady && pqc.hybridKemReady,
    },
  };
}

export class IntegrationHealthService {
  /**
   * Customer-facing workspace capabilities & connected accounts only.
   * Excludes all platform-internal vendor names, model IDs, env keys, webhook internals, and FCM/Creem infra.
   */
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
    let orgSubdomain: string | null = null;
    let entitlements: EffectiveEntitlements | null = null;

    if (isSupabaseAdminConfigured && isValidUuid(resolvedOrg)) {
      const [accountsRes, orgRes, entRes] = await Promise.all([
        supabaseAdmin
          .from('connected_accounts')
          .select(
            'provider, status, account_identifier, account_name, encrypted_credentials, token_expires_at, metadata, updated_at'
          )
          .eq('organization_id', resolvedOrg),
        supabaseAdmin
          .from('organizations')
          .select('slug, status')
          .eq('id', resolvedOrg)
          .maybeSingle(),
        loadOrganizationEntitlements(resolvedOrg).catch(() => null),
      ]);

      for (const row of accountsRes.data || []) {
        accountsByProvider.set(String(row.provider).toLowerCase(), row);
      }
      orgSubdomain = orgRes.data?.slug || null;
      entitlements = entRes;
    }

    const isEligibleChannel = (channel: 'whatsapp' | 'instagram' | 'messenger' | 'email' | 'web_chat') => {
      if (!entitlements) return true;
      if (entitlements.isReadOnly) return false;
      return isPlatformAllowed(entitlements, channel);
    };
    const isGoogleCalendarEligible = entitlements
      ? !entitlements.isReadOnly && entitlements.featureFlags.google_calendar
      : true;
    const isOutlookCalendarEligible = entitlements
      ? !entitlements.isReadOnly && entitlements.featureFlags.outlook_calendar
      : true;
    const isPlanActive = entitlements
      ? !entitlements.isReadOnly && !['expired', 'cancelled'].includes(entitlements.lifecycleState)
      : true;

    const aiStatus = AIProvider.getProviderHealthStatus();
    const metaVersion = getWhatsAppGraphVersion();
    const integrations: IntegrationHealthItem[] = [];

    // 1. Website Chat Widget
    const webRow = accountsByProvider.get('web_chat') || accountsByProvider.get('web');
    const webEligible = isEligibleChannel('web_chat');
    const webProvisioned = Boolean(webRow?.status === 'connected' || isValidUuid(resolvedOrg));
    integrations.push({
      key: 'website_chat',
      scope: 'customer_workspace',
      name: 'Website Chat Widget',
      category: 'website',
      status: !webEligible
        ? 'unavailable'
        : webRow?.status === 'connected'
          ? 'verified'
          : 'configured_unverified',
      badgeLabel: !webEligible
        ? 'Upgrade required'
        : webRow?.status === 'connected'
          ? 'Live'
          : 'Ready',
      summary: orgSubdomain ? `Public chat ready (${orgSubdomain})` : 'Embeddable customer chat',
      detail: !webEligible
        ? 'Your current plan requires upgrading or selecting Website Chat to accept live visitor chats.'
        : 'Embeddable web chat widget is ready for live customer conversations and bookings.',
      dimensions: {
        accountConnection: webRow?.status === 'connected' ? 'connected' : 'platform_managed',
        providerAuthorization: webEligible ? 'authorized' : 'not_applicable',
        externalApprovalRequired: false,
        operationalReadiness: !webEligible ? 'unavailable' : 'operational',
        workspaceProvisioned: webProvisioned,
        subscriptionEligible: webEligible,
        serviceDegradation: false,
      },
      lastCheckedAt: checkedAt,
      lastActivityAt: webRow?.updated_at || null,
      actionLabel: 'Manage chat widget',
      actionTarget: 'Web',
    });

    // 2. Business Email Channel (sanitized - zero Resend vendor/webhook/internal routing leaks)
    const emailRow = accountsByProvider.get('resend_email') || accountsByProvider.get('email');
    const emailTransportReady = isRealEnvValue(process.env.RESEND_API_KEY);
    const emailEligible = isEligibleChannel('email');
    const emailConnected = Boolean(emailRow?.status === 'connected' || emailTransportReady);

    let emailStatus: IntegrationHealthStatus = 'unavailable';
    let emailDetail = 'Workspace email delivery is currently unavailable.';
    let emailDegraded = false;
    if (!emailEligible) {
      emailStatus = 'unavailable';
      emailDetail = 'Email channel is not enabled on the current subscription plan.';
    } else if (!emailTransportReady) {
      emailStatus = 'unavailable';
      emailDetail = 'Outbound email service is temporarily unavailable.';
      emailDegraded = true;
    } else if (emailRow?.status === 'connected') {
      emailStatus = 'verified';
      emailDetail = 'Workspace email channel is active for inbound and outbound customer threads.';
    } else {
      emailStatus = 'configured_unverified';
      emailDetail = 'Managed workspace email channel is ready for customer replies.';
    }

    integrations.push({
      key: 'business_email',
      scope: 'customer_workspace',
      name: 'Business Email',
      category: 'email',
      status: emailStatus,
      badgeLabel:
        emailStatus === 'verified'
          ? 'Active'
          : emailStatus === 'configured_unverified'
            ? 'Ready'
            : !emailEligible
              ? 'Plan locked'
              : 'Unavailable',
      summary: sanitizeCustomerEmailLabel(emailRow?.account_identifier),
      detail: emailDetail,
      dimensions: {
        accountConnection: emailRow?.status === 'connected' ? 'connected' : 'platform_managed',
        providerAuthorization: emailTransportReady ? 'authorized' : 'missing',
        externalApprovalRequired: false,
        operationalReadiness: !emailEligible || !emailTransportReady ? 'unavailable' : 'operational',
        workspaceProvisioned: emailConnected,
        subscriptionEligible: emailEligible,
        serviceDegradation: emailDegraded,
      },
      lastCheckedAt: checkedAt,
      lastActivityAt: emailRow?.updated_at || null,
      actionLabel: 'Email settings',
      actionTarget: 'settings',
    });

    // 3. AI Receptionist & Workforce (sanitized - zero NVIDIA/Gemini model names or API keys)
    const aiAnyReady =
      aiStatus.geminiConfigured || (aiStatus.nvidiaConfigured && !aiStatus.nvidiaInCooldown);
    const aiPrimaryDegraded = aiStatus.nvidiaInCooldown || !aiStatus.nvidiaConfigured || !aiStatus.geminiConfigured;
    let aiBadge = 'Active';
    let aiItemStatus: IntegrationHealthStatus = 'verified';
    let aiDetail = 'AI receptionist and automated responses are active for this workspace.';
    if (!isPlanActive) {
      aiItemStatus = 'unavailable';
      aiBadge = 'Read-only';
      aiDetail = 'AI execution is paused because your subscription requires renewal.';
    } else if (!aiAnyReady) {
      aiItemStatus = 'cooldown';
      aiBadge = 'Degraded';
      aiDetail = 'AI inference is temporarily degraded; automatic fallback and queueing are active.';
    } else if (aiStatus.nvidiaInCooldown) {
      aiItemStatus = 'configured_unverified';
      aiBadge = 'Fallback active';
      aiDetail = 'AI assistant is operating on redundant fallback capacity.';
    }

    integrations.push({
      key: 'ai_workforce',
      scope: 'customer_workspace',
      name: 'AI Assistant Runtime',
      category: 'ai',
      status: aiItemStatus,
      badgeLabel: aiBadge,
      summary: 'Knowledge-grounded customer replies & workflow actions',
      detail: aiDetail,
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: aiAnyReady ? 'authorized' : 'missing',
        externalApprovalRequired: false,
        operationalReadiness: !isPlanActive
          ? 'unavailable'
          : !aiAnyReady
            ? 'attention_needed'
            : aiStatus.nvidiaInCooldown
              ? 'limited'
              : 'operational',
        workspaceProvisioned: true,
        subscriptionEligible: isPlanActive,
        serviceDegradation: aiPrimaryDegraded && isPlanActive,
      },
      lastCheckedAt: checkedAt,
      actionLabel: 'Manage AI settings',
      actionTarget: 'settings',
    });

    // 4. Google Calendar
    const gcalEnvOk =
      isRealEnvValue(process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID) &&
      isRealEnvValue(process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET);
    const gcalRow = accountsByProvider.get('google_calendar');
    const gcalConnected = gcalRow?.status === 'connected';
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
    if (gcalConnected) {
      gcalStatus = !gcalHasVault ? 'incomplete' : gcalExpired ? 'expired' : 'verified';
      gcalDetail = !gcalHasVault
        ? 'Connected Google account requires re-authorization to restore sync.'
        : gcalExpired
          ? 'Google Calendar authorization expired; reconnect to restore sync.'
          : !isGoogleCalendarEligible
            ? 'Account connected, but your current plan does not include automated Google Calendar sync.'
            : `Synced calendar for ${gcalRow.account_identifier || gcalRow.account_name || 'workspace'}.`;
    } else if (!gcalEnvOk) {
      gcalStatus = 'unavailable';
      gcalDetail = 'Google Calendar OAuth sign-in is currently unavailable on this server.';
    } else {
      gcalStatus = 'disconnected';
      gcalDetail = 'Not connected. Connect Google Calendar for two-way booking sync & busy lock.';
    }

    integrations.push({
      key: 'google_calendar',
      scope: 'customer_workspace',
      name: 'Google Calendar',
      category: 'calendar',
      status: gcalStatus,
      badgeLabel:
        gcalStatus === 'verified'
          ? isGoogleCalendarEligible
            ? 'Verified'
            : 'Plan locked'
          : gcalStatus === 'expired'
            ? 'Expired'
            : gcalStatus === 'incomplete'
              ? 'Incomplete'
              : gcalStatus === 'unavailable'
                ? 'Unavailable'
                : 'Disconnected',
      summary: gcalConnected ? gcalRow.account_identifier || 'Connected' : 'Two-way booking sync & busy lock',
      detail: gcalDetail,
      dimensions: {
        accountConnection: gcalConnected ? 'connected' : 'not_connected',
        providerAuthorization: !gcalConnected
          ? 'missing'
          : gcalStatus === 'verified'
            ? 'authorized'
            : gcalStatus === 'expired'
              ? 'expired'
              : 'unverified',
        externalApprovalRequired: false,
        operationalReadiness: !isGoogleCalendarEligible
          ? 'unavailable'
          : gcalStatus === 'verified'
            ? 'operational'
            : gcalConnected
              ? 'attention_needed'
              : 'unavailable',
        workspaceProvisioned: gcalConnected,
        subscriptionEligible: isGoogleCalendarEligible,
        serviceDegradation: gcalConnected && gcalStatus !== 'verified',
      },
      lastCheckedAt: checkedAt,
      lastActivityAt: gcalRow?.updated_at || null,
      requiresExternalApproval: false,
      pendingApprovalNote: null,
      actionLabel: gcalConnected ? 'Manage' : 'Connect',
      actionTarget: 'settings',
    });

    // 5. Microsoft Outlook Calendar
    const outlookEnvOk =
      isRealEnvValue(process.env.MICROSOFT_CLIENT_ID || process.env.AZURE_CLIENT_ID) &&
      isRealEnvValue(process.env.MICROSOFT_CLIENT_SECRET || process.env.AZURE_CLIENT_SECRET);
    const outlookRow = accountsByProvider.get('microsoft_calendar');
    const outlookConnected = outlookRow?.status === 'connected';
    const outlookVault = canDecryptSecret(outlookRow?.encrypted_credentials);
    let outlookStatus: IntegrationHealthStatus = 'disconnected';
    let outlookDetail = 'Not connected. Connect Microsoft Outlook for calendar sync.';
    if (outlookConnected) {
      const expiredNoRefresh =
        isTokenExpired(outlookRow.token_expires_at) && !outlookRow?.metadata?.hasRefreshToken && !outlookVault;
      outlookStatus = !outlookVault ? 'incomplete' : expiredNoRefresh ? 'expired' : 'verified';
      outlookDetail =
        outlookStatus === 'verified'
          ? isOutlookCalendarEligible
            ? `Connected as ${outlookRow.account_identifier || 'Microsoft account'}.`
            : 'Account connected, but your current plan does not include automated Outlook Calendar sync.'
          : outlookStatus === 'expired'
            ? 'Microsoft authorization expired; reconnect Outlook Calendar.'
            : 'Connected Outlook entry requires re-authorization.';
    } else if (!outlookEnvOk) {
      outlookStatus = 'unavailable';
      outlookDetail = 'Microsoft Outlook OAuth sign-in is currently unavailable on this server.';
    }

    integrations.push({
      key: 'microsoft_outlook',
      scope: 'customer_workspace',
      name: 'Microsoft Outlook Calendar',
      category: 'calendar',
      status: outlookStatus,
      badgeLabel:
        outlookStatus === 'verified'
          ? isOutlookCalendarEligible
            ? 'Verified'
            : 'Plan locked'
          : outlookStatus === 'expired'
            ? 'Expired'
            : outlookStatus === 'incomplete'
              ? 'Incomplete'
              : outlookStatus === 'unavailable'
                ? 'Unavailable'
                : 'Disconnected',
      summary: outlookRow?.account_identifier || 'Microsoft Graph calendar sync',
      detail: outlookDetail,
      dimensions: {
        accountConnection: outlookConnected ? 'connected' : 'not_connected',
        providerAuthorization: !outlookConnected
          ? 'missing'
          : outlookStatus === 'verified'
            ? 'authorized'
            : outlookStatus === 'expired'
              ? 'expired'
              : 'unverified',
        externalApprovalRequired: false,
        operationalReadiness: !isOutlookCalendarEligible
          ? 'unavailable'
          : outlookStatus === 'verified'
            ? 'operational'
            : outlookConnected
              ? 'attention_needed'
              : 'unavailable',
        workspaceProvisioned: outlookConnected,
        subscriptionEligible: isOutlookCalendarEligible,
        serviceDegradation: outlookConnected && outlookStatus !== 'verified',
      },
      lastCheckedAt: checkedAt,
      lastActivityAt: outlookRow?.updated_at || null,
      actionLabel: outlookConnected ? 'Manage' : 'Connect',
      actionTarget: 'settings',
    });

    // 6. WhatsApp Cloud API
    const waRow = accountsByProvider.get('whatsapp');
    const waConnected = waRow?.status === 'connected';
    const waEligible = isEligibleChannel('whatsapp');
    const waAvailability = SINGLE_PLATFORM_CHANNEL_AVAILABILITY.whatsapp;
    let waStatus: IntegrationHealthStatus = 'disconnected';
    let waDetail = 'Meta App Review approved. Connect your workspace WhatsApp Business Account and phone number to start messaging.';
    let waError: string | null = null;

    if (waConnected) {
      const hasVault = canDecryptSecret(waRow.encrypted_credentials);
      if (!hasVault) {
        waStatus = 'incomplete';
        waDetail = 'WhatsApp credentials are incomplete; reconnect in WhatsApp settings.';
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
          : 'WhatsApp connection check could not verify messaging reachability.';
      } else {
        waStatus = isTokenExpired(waRow.token_expires_at) ? 'expired' : 'configured_unverified';
        waDetail =
          waStatus === 'expired'
            ? 'WhatsApp token expired; reconnect in WhatsApp setup.'
            : `Connected (${waRow.account_name || waRow.account_identifier || 'WhatsApp Business'}).`;
      }
    }

    const waBadgeLabel =
      waStatus === 'verified'
        ? 'Verified'
        : waStatus === 'configured_unverified'
          ? 'Connected'
          : waStatus === 'expired'
            ? 'Expired'
            : waStatus === 'incomplete'
              ? 'Incomplete'
              : 'Not connected';
    void waAvailability;

    integrations.push({
      key: 'whatsapp_cloud',
      scope: 'customer_workspace',
      name: 'WhatsApp Business',
      category: 'messaging',
      status: waStatus,
      badgeLabel: waBadgeLabel,
      summary: waRow?.account_name || waRow?.account_identifier || 'WhatsApp Cloud messaging',
      detail: waDetail,
      dimensions: {
        accountConnection: waConnected ? 'connected' : 'not_connected',
        providerAuthorization: !waConnected
          ? 'missing'
          : waStatus === 'verified'
            ? 'authorized'
            : waStatus === 'expired'
              ? 'expired'
              : waStatus === 'configured_unverified'
                ? 'unverified'
                : 'missing',
        externalApprovalRequired: false,
        operationalReadiness:
          !waEligible
            ? 'unavailable'
            : waStatus === 'verified'
              ? 'operational'
              : waStatus === 'configured_unverified'
                ? 'limited'
                : waConnected
                  ? 'attention_needed'
                  : 'unavailable',
        workspaceProvisioned: waConnected,
        subscriptionEligible: waEligible,
        serviceDegradation: waConnected && (waStatus === 'expired' || waStatus === 'incomplete'),
      },
      lastCheckedAt: checkedAt,
      lastActivityAt: waRow?.updated_at || null,
      lastError: waError,
      requiresExternalApproval: false,
      actionLabel: waConnected ? 'Manage WhatsApp' : 'Setup WhatsApp',
      actionTarget: 'whatsapp',
    });

    // 7 & 8. Instagram & Facebook Messenger
    const hasMetaAppSecret = isRealEnvValue(process.env.META_APP_SECRET);
    const metaSpecs: Array<{
      provider: 'instagram' | 'messenger';
      key: 'instagram_messaging' | 'facebook_messenger';
      name: string;
      channel: 'instagram' | 'messenger';
      summaryFallback: string;
    }> = [
      {
        provider: 'instagram',
        key: 'instagram_messaging',
        name: 'Instagram Direct Messaging',
        channel: 'instagram',
        summaryFallback: 'Instagram DM & 24h messaging window',
      },
      {
        provider: 'messenger',
        key: 'facebook_messenger',
        name: 'Facebook Messenger',
        channel: 'messenger',
        summaryFallback: 'Facebook Page messaging & engagement',
      },
    ];

    for (const spec of metaSpecs) {
      const row = accountsByProvider.get(spec.provider);
      const rowConnected = row?.status === 'connected';
      const chEligible = isEligibleChannel(spec.channel);
      let status: IntegrationHealthStatus = 'disconnected';
      let detail = `Meta App Review approved. Connect your workspace ${spec.provider === 'instagram' ? 'Instagram professional account' : 'Facebook Page'} to start messaging.`;
      let errorMsg: string | null = null;

      if (rowConnected) {
        const hasVault = canDecryptSecret(row.encrypted_credentials);
        if (!hasVault || !hasMetaAppSecret) {
          status = 'incomplete';
          detail = !hasVault
            ? 'Connected channel credentials are incomplete; reconnect page.'
            : 'Webhook verification configuration is incomplete on this server.';
        } else if (isTokenExpired(row.token_expires_at)) {
          status = 'expired';
          detail = 'Page authorization token expired; reconnect page to restore delivery.';
        } else if (probe) {
          try {
            const decrypted = CredentialEncryption.decrypt<{
              pageAccessToken?: string;
              accessToken?: string;
            }>(row.encrypted_credentials);
            const token = decrypted?.pageAccessToken || decrypted?.accessToken || '';
            if (!token) {
              status = 'incomplete';
              detail = 'Page access token missing; reconnect page.';
            } else {
              const graphRes = await fetch(
                `https://graph.facebook.com/${metaVersion}/me?fields=id,name`,
                {
                  headers: { Authorization: `Bearer ${token}` },
                  signal: AbortSignal.timeout(4000),
                }
              );
              if (graphRes.ok) {
                status = 'verified';
                detail = `Page authorization verified for ${row.account_name || row.account_identifier || spec.name}.`;
              } else {
                status = graphRes.status === 401 || graphRes.status === 400 ? 'expired' : 'incomplete';
                errorMsg = `Provider verification returned HTTP ${graphRes.status}`;
                detail = 'Page token could not be verified; reconnect page.';
              }
            }
          } catch {
            status = 'configured_unverified';
            detail = 'Connected; live verification probe timed out.';
          }
        } else {
          status = 'configured_unverified';
          detail = `Connected (${row.account_name || row.account_identifier || 'Page configured'}).`;
        }
      }

      integrations.push({
        key: spec.key,
        scope: 'customer_workspace',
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
                  : 'Not connected',
        summary: row?.account_name || row?.account_identifier || spec.summaryFallback,
        detail,
        dimensions: {
          accountConnection: rowConnected ? 'connected' : 'not_connected',
          providerAuthorization: !rowConnected
            ? 'missing'
            : status === 'verified'
              ? 'authorized'
              : status === 'expired'
                ? 'expired'
                : status === 'configured_unverified'
                  ? 'unverified'
                  : 'missing',
          externalApprovalRequired: false,
          operationalReadiness: !chEligible
            ? 'unavailable'
            : status === 'verified'
              ? 'operational'
              : status === 'configured_unverified'
                ? 'limited'
                : rowConnected
                  ? 'attention_needed'
                  : 'unavailable',
          workspaceProvisioned: rowConnected,
          subscriptionEligible: chEligible,
          serviceDegradation: rowConnected && (status === 'expired' || status === 'incomplete'),
        },
        lastCheckedAt: checkedAt,
        lastActivityAt: row?.updated_at || null,
        lastError: errorMsg,
        requiresExternalApproval: false,
        actionLabel: rowConnected ? 'Manage' : 'Configure',
        actionTarget: 'settings',
      });
    }

    // 9. Product & Service Catalog
    const catalogRow = accountsByProvider.get('catalog');
    const catalogConnected = catalogRow?.status === 'connected';
    integrations.push({
      key: 'product_catalog',
      scope: 'customer_workspace',
      name: 'Product & Service Catalog',
      category: 'catalog',
      status: !isPlanActive ? 'unavailable' : catalogConnected ? 'verified' : 'disconnected',
      badgeLabel: !isPlanActive ? 'Read-only' : catalogConnected ? 'Synced' : 'Disconnected',
      summary: catalogRow?.account_identifier || 'AI quoting & catalog lookup',
      detail: catalogConnected
        ? 'Business product and service catalog is connected for AI responses.'
        : 'Optional: import your catalog in Business Settings so AI can quote items directly.',
      dimensions: {
        accountConnection: catalogConnected ? 'connected' : 'not_connected',
        providerAuthorization: catalogConnected ? 'authorized' : 'not_applicable',
        externalApprovalRequired: false,
        operationalReadiness: !isPlanActive ? 'unavailable' : catalogConnected ? 'operational' : 'unavailable',
        workspaceProvisioned: catalogConnected,
        subscriptionEligible: isPlanActive,
        serviceDegradation: false,
      },
      lastCheckedAt: checkedAt,
      lastActivityAt: catalogRow?.updated_at || null,
      actionLabel: 'Manage catalog',
      actionTarget: 'settings',
    });

    const report: WorkspaceIntegrationHealthReport = {
      scope: 'customer_workspace',
      organizationId: resolvedOrg,
      checkedAt,
      fromCache: false,
      summary: buildSummary(integrations),
      integrations,
    };

    cachedHealthByOrg.set(resolvedOrg, {
      expiresAt: nowMs + CACHE_TTL_MS,
      report,
    });

    return report;
  }

  /**
   * Platform-administrator infrastructure diagnostics ONLY.
   * Exposes Resend, NVIDIA NIM, Google Gemini, Firebase FCM, Creem billing,
   * and platform OAuth/Meta App Review readiness (never raw credentials).
   */
  static async getPlatformInfrastructureHealth(params?: {
    probe?: boolean;
  }): Promise<PlatformInfrastructureHealthReport> {
    const probe = Boolean(params?.probe);
    const nowMs = Date.now();
    if (!probe && cachedPlatformHealth && cachedPlatformHealth.expiresAt > nowMs) {
      return {
        ...cachedPlatformHealth.report,
        fromCache: true,
      };
    }

    const checkedAt = new Date().toISOString();
    const aiStatus = AIProvider.getProviderHealthStatus();
    const items: IntegrationHealthItem[] = [];

    let activeMobileDevices = 0;
    if (isSupabaseAdminConfigured) {
      const { count } = await supabaseAdmin
        .from('mobile_push_devices')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true);
      activeMobileDevices = Number(count || 0);
    }

    // 1. Resend Email Infrastructure
    const hasResendKey = isRealEnvValue(process.env.RESEND_API_KEY);
    const hasResendWebhook = isRealEnvValue(process.env.RESEND_WEBHOOK_SECRET);
    let resendStatus: IntegrationHealthStatus = hasResendKey
      ? hasResendWebhook
        ? 'configured_unverified'
        : 'incomplete'
      : 'unavailable';
    let resendDetail = hasResendKey
      ? hasResendWebhook
        ? 'RESEND_API_KEY and RESEND_WEBHOOK_SECRET configured.'
        : 'RESEND_API_KEY configured; RESEND_WEBHOOK_SECRET is missing.'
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

    items.push({
      key: 'resend_email',
      scope: 'platform_infrastructure',
      name: 'Resend Email Infrastructure',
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
      summary: 'Platform inbound & transactional email transport',
      detail: resendDetail,
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: !hasResendKey
          ? 'missing'
          : resendStatus === 'verified'
            ? 'authorized'
            : resendStatus === 'expired'
              ? 'expired'
              : 'unverified',
        externalApprovalRequired: false,
        operationalReadiness:
          resendStatus === 'verified' || resendStatus === 'configured_unverified'
            ? 'operational'
            : resendStatus === 'incomplete'
              ? 'attention_needed'
              : 'unavailable',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: resendStatus === 'expired' || resendStatus === 'unavailable',
      },
      lastCheckedAt: checkedAt,
      lastError: resendError,
      metadata: {
        webhookSecretConfigured: hasResendWebhook,
      },
    });

    // 2. NVIDIA NIM AI
    let nvidiaStatus: IntegrationHealthStatus = !aiStatus.nvidiaConfigured
      ? 'unavailable'
      : aiStatus.nvidiaInCooldown
        ? 'cooldown'
        : 'configured_unverified';
    let nvidiaDetail = !aiStatus.nvidiaConfigured
      ? 'NVIDIA_API_KEY is not configured.'
      : aiStatus.nvidiaInCooldown
        ? `Circuit breaker active until ${aiStatus.nvidiaCooldownUntil}.`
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

    items.push({
      key: 'nvidia_ai',
      scope: 'platform_infrastructure',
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
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: !aiStatus.nvidiaConfigured
          ? 'missing'
          : nvidiaStatus === 'verified'
            ? 'authorized'
            : nvidiaStatus === 'expired'
              ? 'expired'
              : 'unverified',
        externalApprovalRequired: false,
        operationalReadiness:
          nvidiaStatus === 'verified' || nvidiaStatus === 'configured_unverified'
            ? 'operational'
            : nvidiaStatus === 'cooldown'
              ? 'limited'
              : 'unavailable',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: nvidiaStatus === 'cooldown' || nvidiaStatus === 'unavailable',
      },
      lastCheckedAt: checkedAt,
      lastError: nvidiaError,
      metadata: {
        inCooldown: aiStatus.nvidiaInCooldown,
        cooldownUntil: aiStatus.nvidiaCooldownUntil,
        ...(aiStatus.nvidiaModel === DEFAULT_NVIDIA_MODEL ? NVIDIA_LIGHTNING_CAPABILITIES : {}),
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
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(process.env.GEMINI_API_KEY || '')}`,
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

    items.push({
      key: 'google_gemini',
      scope: 'platform_infrastructure',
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
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: !aiStatus.geminiConfigured
          ? 'missing'
          : geminiStatus === 'verified'
            ? 'authorized'
            : geminiStatus === 'expired'
              ? 'expired'
              : 'unverified',
        externalApprovalRequired: false,
        operationalReadiness:
          geminiStatus === 'verified' || geminiStatus === 'configured_unverified'
            ? 'operational'
            : 'unavailable',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: geminiStatus === 'incomplete' || geminiStatus === 'unavailable',
      },
      lastCheckedAt: checkedAt,
      lastError: geminiError,
    });

    // 4. Firebase Cloud Messaging
    let fcmStatus: IntegrationHealthStatus = 'unavailable';
    let fcmDetail = 'FCM_SERVICE_ACCOUNT_JSON is not configured.';
    const rawFcm = process.env.FCM_SERVICE_ACCOUNT_JSON;
    if (isRealEnvValue(rawFcm)) {
      try {
        const parsed = JSON.parse(rawFcm || '{}');
        if (parsed.project_id && parsed.client_email && parsed.private_key) {
          fcmStatus = activeMobileDevices > 0 ? 'verified' : 'configured_unverified';
          fcmDetail = `FCM configured (${parsed.project_id}); ${activeMobileDevices} active Android device(s).`;
        } else {
          fcmStatus = 'incomplete';
          fcmDetail = 'FCM_SERVICE_ACCOUNT_JSON is missing required service account fields.';
        }
      } catch {
        fcmStatus = 'incomplete';
        fcmDetail = 'FCM_SERVICE_ACCOUNT_JSON could not be parsed as valid JSON.';
      }
    }

    items.push({
      key: 'firebase_fcm',
      scope: 'platform_infrastructure',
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
      summary: `${activeMobileDevices} active mobile push device(s)`,
      detail: fcmDetail,
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: fcmStatus === 'verified' ? 'authorized' : fcmStatus === 'configured_unverified' ? 'unverified' : 'missing',
        externalApprovalRequired: false,
        operationalReadiness: fcmStatus === 'verified' || fcmStatus === 'configured_unverified' ? 'operational' : 'unavailable',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: fcmStatus === 'incomplete' || fcmStatus === 'unavailable',
      },
      lastCheckedAt: checkedAt,
      metadata: { activeDevices: activeMobileDevices },
    });

    // 5. Creem Billing
    const hasCreemKey = isRealEnvValue(process.env.CREEM_API_KEY);
    const hasCreemWebhook = isRealEnvValue(process.env.CREEM_WEBHOOK_SECRET);
    const creemStatus: IntegrationHealthStatus = !hasCreemKey
      ? 'unavailable'
      : hasCreemWebhook
        ? 'configured_unverified'
        : 'incomplete';

    items.push({
      key: 'creem_billing',
      scope: 'platform_infrastructure',
      name: 'Creem Billing Gateway',
      category: 'billing',
      status: creemStatus,
      badgeLabel:
        creemStatus === 'configured_unverified'
          ? 'Configured'
          : creemStatus === 'incomplete'
            ? 'Incomplete'
            : 'Unavailable',
      summary: `Mode: ${process.env.CREEM_MODE || 'auto'}`,
      detail: !hasCreemKey
        ? 'CREEM_API_KEY is missing.'
        : hasCreemWebhook
          ? 'CREEM_API_KEY and CREEM_WEBHOOK_SECRET are configured.'
          : 'CREEM_API_KEY configured; CREEM_WEBHOOK_SECRET is missing.',
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: !hasCreemKey ? 'missing' : hasCreemWebhook ? 'authorized' : 'unverified',
        externalApprovalRequired: false,
        operationalReadiness: creemStatus === 'configured_unverified' ? 'operational' : 'attention_needed',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: !hasCreemKey || !hasCreemWebhook,
      },
      lastCheckedAt: checkedAt,
    });

    // 6. Meta App Review / Secret Readiness
    const hasMetaAppSecret = isRealEnvValue(process.env.META_APP_SECRET);
    items.push({
      key: 'meta_app_review',
      scope: 'platform_infrastructure',
      name: 'Meta Platform (WhatsApp / IG / Messenger / Catalog)',
      category: 'messaging',
      status: hasMetaAppSecret ? 'configured_unverified' : 'unavailable',
      badgeLabel: hasMetaAppSecret ? 'App Review Approved' : 'Config Missing',
      summary: hasMetaAppSecret ? '11 live Meta permissions · META_APP_SECRET configured' : 'META_APP_SECRET missing',
      detail: 'Meta App Review approved (11 live permissions across WhatsApp, Instagram, Messenger & Catalog). Embedded Signup popup and 7-day HUMAN_AGENT tag remain separately gated.',
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: hasMetaAppSecret ? 'authorized' : 'missing',
        externalApprovalRequired: false,
        operationalReadiness: hasMetaAppSecret ? 'operational' : 'attention_needed',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: !hasMetaAppSecret,
      },
      lastCheckedAt: checkedAt,
      requiresExternalApproval: false,
    });

    // 7. Google OAuth App
    const googleOAuthOk =
      isRealEnvValue(process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID) &&
      isRealEnvValue(process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET);
    items.push({
      key: 'google_oauth_app',
      scope: 'platform_infrastructure',
      name: 'Google OAuth App Config',
      category: 'calendar',
      status: googleOAuthOk ? 'configured_unverified' : 'unavailable',
      badgeLabel: googleOAuthOk ? 'Configured' : 'Unavailable',
      summary: 'Workspace calendar OAuth client',
      detail: googleOAuthOk
        ? 'Google Calendar OAuth client credentials configured.'
        : 'Google Calendar OAuth client credentials missing.',
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: googleOAuthOk ? 'authorized' : 'missing',
        externalApprovalRequired: false,
        operationalReadiness: googleOAuthOk ? 'operational' : 'unavailable',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: !googleOAuthOk,
      },
      lastCheckedAt: checkedAt,
    });

    // 8. Microsoft OAuth App
    const msOAuthOk =
      isRealEnvValue(process.env.MICROSOFT_CLIENT_ID || process.env.AZURE_CLIENT_ID) &&
      isRealEnvValue(process.env.MICROSOFT_CLIENT_SECRET || process.env.AZURE_CLIENT_SECRET);
    items.push({
      key: 'microsoft_oauth_app',
      scope: 'platform_infrastructure',
      name: 'Microsoft Azure OAuth App Config',
      category: 'calendar',
      status: msOAuthOk ? 'configured_unverified' : 'unavailable',
      badgeLabel: msOAuthOk ? 'Configured' : 'Unavailable',
      summary: 'Microsoft Graph OAuth client',
      detail: msOAuthOk
        ? 'Microsoft Outlook OAuth client credentials configured.'
        : 'Microsoft Outlook OAuth client credentials missing.',
      dimensions: {
        accountConnection: 'platform_managed',
        providerAuthorization: msOAuthOk ? 'authorized' : 'missing',
        externalApprovalRequired: false,
        operationalReadiness: msOAuthOk ? 'operational' : 'unavailable',
        workspaceProvisioned: true,
        subscriptionEligible: true,
        serviceDegradation: !msOAuthOk,
      },
      lastCheckedAt: checkedAt,
    });

    const report: PlatformInfrastructureHealthReport = {
      scope: 'platform_infrastructure',
      checkedAt,
      fromCache: false,
      summary: buildSummary(items),
      infrastructure: items,
    };

    cachedPlatformHealth = {
      expiresAt: nowMs + CACHE_TTL_MS,
      report,
    };

    return report;
  }
}
