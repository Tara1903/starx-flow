/**
 * StarX-Flow Official Meta WhatsApp Cloud API Provider
 * Centralizes Graph API messaging (text, templates, media, contextual replies),
 * media upload & server-side retrieval, structured Meta error handling, rate-limit retries,
 * token expiration detection, multi-tenant credential resolution, and 24h window tracking.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid, resolveValidOrganizationId } from '@/lib/crm/organizationHelper';
import {
  assertNoDevMetaTokenInProduction,
  isMetaGlobalEnvFallbackAllowed,
} from '@/lib/meta/metaEnvGuard';
import type {
  WhatsAppConnectionMode,
  WhatsAppHealthSnapshot,
  WhatsAppMediaMetadata,
  WhatsAppMediaType,
  WhatsAppSendResult,
  WhatsAppTemplateComponent,
  WhatsAppTemplateSummary,
  WhatsAppWindowStatus,
  WhatsAppWorkspaceCredentials,
} from './types';

const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80007, 130429, 131048, 131056]);
const DEFAULT_GRAPH_VERSION = 'v25.0';
const WINDOW_DURATION_MS = 24 * 60 * 60 * 1000;

export class WhatsAppApiError extends Error {
  readonly status: number;
  readonly code?: number;
  readonly errorSubcode?: number;
  readonly errorType?: string;
  readonly fbtraceId?: string;
  readonly isAuthExpired: boolean;
  readonly isRateLimited: boolean;
  readonly isWindowExpired: boolean;
  readonly isRecipientNotAllowed: boolean;
  readonly isRetryable: boolean;

  constructor(params: {
    message: string;
    status: number;
    code?: number;
    errorSubcode?: number;
    errorType?: string;
    fbtraceId?: string;
  }) {
    super(params.message);
    this.name = 'WhatsAppApiError';
    this.status = params.status;
    this.code = params.code;
    this.errorSubcode = params.errorSubcode;
    this.errorType = params.errorType;
    this.fbtraceId = params.fbtraceId;
    this.isAuthExpired = params.status === 401 || params.code === 190;
    this.isRateLimited = params.status === 429 || (typeof params.code === 'number' && RATE_LIMIT_CODES.has(params.code));
    this.isWindowExpired = params.code === 131047;
    this.isRecipientNotAllowed = params.code === 131030;
    this.isRetryable = this.isRateLimited || params.status >= 500 || params.status === 0;
  }
}

export function getWhatsAppGraphVersion(): string {
  const raw = (process.env.META_GRAPH_API_VERSION || process.env.WHATSAPP_GRAPH_API_VERSION || DEFAULT_GRAPH_VERSION).trim();
  if (!raw) return DEFAULT_GRAPH_VERSION;
  return raw.startsWith('v') ? raw : `v${raw}`;
}

export function normalizeWhatsAppDigits(phone: string): string {
  return String(phone || '').replace(/[^\d]/g, '');
}

export function normalizeWhatsAppE164(phone: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  return digits ? `+${digits}` : '';
}

export function maskSecretToken(token?: string | null): string | null {
  if (!token) return null;
  const clean = token.trim();
  if (clean.length <= 10) return '••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

function isPlaceholderCredential(val?: string | null): boolean {
  if (!val) return true;
  const lower = val.trim().toLowerCase();
  return (
    !lower ||
    lower.includes('placeholder') ||
    lower.includes('your-') ||
    lower.includes('your_') ||
    lower === 'simulated'
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseMetaError(status: number, bodyText: string): WhatsAppApiError {
  let parsed: any = null;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    // plain text body
  }

  const errObj = parsed?.error || {};
  const code = typeof errObj.code === 'number' ? errObj.code : undefined;
  const errorSubcode = typeof errObj.error_subcode === 'number' ? errObj.error_subcode : undefined;
  const fbtraceId = typeof errObj.fbtrace_id === 'string' ? errObj.fbtrace_id : undefined;
  const errorType = typeof errObj.type === 'string' ? errObj.type : undefined;

  let friendly = errObj.error_user_msg || errObj.message || bodyText.slice(0, 260) || `HTTP ${status}`;
  if (code === 190 || status === 401) {
    friendly = 'WhatsApp access token expired or revoked. Generate a fresh Meta token or System User token.';
  } else if (code === 131030) {
    friendly = 'Recipient phone number is not in your Meta App allowed test recipient list (code 131030).';
  } else if (code === 131047) {
    friendly = '24-hour customer messaging window closed. Send an approved WhatsApp template message instead (code 131047).';
  } else if (code === 131026) {
    friendly = 'Message undeliverable: recipient is not reachable on WhatsApp or blocked business messages (code 131026).';
  }

  return new WhatsAppApiError({
    message: `WhatsApp Cloud API error (${status}${code ? `/${code}` : ''}): ${friendly}`,
    status,
    code,
    errorSubcode,
    errorType,
    fbtraceId,
  });
}

export class WhatsAppCloudProvider {
  // In-memory 24h customer window fallback for offline unit/integration suites
  private static inMemoryWindows = new Map<string, number>();
  private static inMemoryOptOuts = new Set<string>();

  static clearInMemoryWindows(): void {
    this.inMemoryWindows.clear();
    this.inMemoryOptOuts.clear();
  }

  static async recordOptOutStatus(
    organizationId: string | null | undefined,
    customerPhone: string,
    optedOut: boolean
  ): Promise<void> {
    const orgKey = organizationId || 'default';
    const digits = normalizeWhatsAppDigits(customerPhone);
    if (!digits) return;
    const key = `${orgKey}:${digits}`;
    if (optedOut) this.inMemoryOptOuts.add(key);
    else this.inMemoryOptOuts.delete(key);

    if (isSupabaseAdminConfigured && organizationId) {
      try {
        await supabaseAdmin
          .from('leads')
          .update({
            status: optedOut ? 'opted_out' : 'contacted',
            updated_at: new Date().toISOString(),
          })
          .eq('organization_id', organizationId)
          .or(`phone.eq.+${digits},phone.eq.${digits}`);
      } catch {
        // Non-blocking best-effort lead opt-out sync
      }
    }
  }

  static async isRecipientOptedOut(
    organizationId: string | null | undefined,
    customerPhone: string
  ): Promise<boolean> {
    const orgKey = organizationId || 'default';
    const digits = normalizeWhatsAppDigits(customerPhone);
    if (!digits) return false;
    if (this.inMemoryOptOuts.has(`${orgKey}:${digits}`)) return true;

    if (isSupabaseAdminConfigured && organizationId) {
      try {
        const { data } = await supabaseAdmin
          .from('leads')
          .select('status')
          .eq('organization_id', organizationId)
          .or(`phone.eq.+${digits},phone.eq.${digits}`)
          .eq('status', 'opted_out')
          .limit(1)
          .maybeSingle();
        if (data) return true;
      } catch {
        // Fall through
      }
    }
    return false;
  }

  static getEnvCredentials(): {
    phoneNumberId: string | null;
    wabaId: string | null;
    accessToken: string | null;
    appId: string | null;
    appSecret: string | null;
    verifyToken: string | null;
    testRecipient: string | null;
    autonomousAiEnabled: boolean;
  } {
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.META_PHONE_NUMBER_ID || null;
    const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || process.env.META_WABA_ID || null;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN || null;
    const appId = process.env.META_APP_ID || null;
    const appSecret = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET || null;
    const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN || null;
    const testRecipient = process.env.WHATSAPP_TEST_RECIPIENT || null;
    const autonomousAiEnabled = process.env.WHATSAPP_AUTONOMOUS_REPLY === 'true';

    return {
      phoneNumberId: isPlaceholderCredential(phoneNumberId) ? null : phoneNumberId!.trim(),
      wabaId: isPlaceholderCredential(wabaId) ? null : wabaId!.trim(),
      accessToken: isPlaceholderCredential(accessToken) ? null : accessToken!.trim(),
      appId: isPlaceholderCredential(appId) ? null : appId!.trim(),
      appSecret: isPlaceholderCredential(appSecret) ? null : appSecret!.trim(),
      verifyToken: isPlaceholderCredential(verifyToken) ? null : verifyToken!.trim(),
      testRecipient: isPlaceholderCredential(testRecipient) ? null : testRecipient!.trim(),
      autonomousAiEnabled,
    };
  }

  /**
   * Resolves workspace credentials cleanly from connected_accounts (AES-256 encrypted) first,
   * then connected_channels, then environment fallback (respecting strict workspace isolation).
   */
  static async resolveWorkspaceCredentials(params: {
    organizationId?: string | null;
    userId?: string | null;
    phoneNumberId?: string | null;
  }): Promise<WhatsAppWorkspaceCredentials | null> {
    const { organizationId, userId, phoneNumberId } = params;
    const envCreds = this.getEnvCredentials();

    if (isSupabaseAdminConfigured) {
      try {
        // 1. Query encrypted connected_accounts
        let accRow: any = null;
        if (phoneNumberId) {
          const { data } = await supabaseAdmin
            .from('connected_accounts')
            .select('organization_id, user_id, status, account_identifier, account_name, encrypted_credentials, token_expires_at, metadata')
            .eq('provider', 'whatsapp')
            .eq('account_identifier', phoneNumberId)
            .in('status', ['connected', 'expired'])
            .limit(1)
            .maybeSingle();
          accRow = data;
        }

        if (!accRow && organizationId && isValidUuid(organizationId)) {
          const { data } = await supabaseAdmin
            .from('connected_accounts')
            .select('organization_id, user_id, status, account_identifier, account_name, encrypted_credentials, token_expires_at, metadata')
            .eq('provider', 'whatsapp')
            .eq('organization_id', organizationId)
            .in('status', ['connected', 'expired'])
            .limit(1)
            .maybeSingle();
          accRow = data;
        }

        if (!accRow && userId && isValidUuid(userId)) {
          const resolvedOrg = await resolveValidOrganizationId(userId, organizationId);
          if (resolvedOrg && isValidUuid(resolvedOrg)) {
            const { data } = await supabaseAdmin
              .from('connected_accounts')
              .select('organization_id, user_id, status, account_identifier, account_name, encrypted_credentials, token_expires_at, metadata')
              .eq('provider', 'whatsapp')
              .eq('organization_id', resolvedOrg)
              .in('status', ['connected', 'expired'])
              .limit(1)
              .maybeSingle();
            accRow = data;
          }
        }

        if (accRow && accRow.status !== 'disconnected') {
          let decrypted: Record<string, any> = {};
          if (typeof accRow.encrypted_credentials === 'string' && accRow.encrypted_credentials.length > 0) {
            try {
              decrypted = CredentialEncryption.decrypt<Record<string, any>>(accRow.encrypted_credentials) || {};
            } catch {
              decrypted = {};
            }
          }

          const resolvedPhoneId = String(decrypted.phone_number_id || accRow.account_identifier || '').trim();
          const resolvedToken = String(decrypted.access_token || '').trim();
          const meta = (accRow.metadata && typeof accRow.metadata === 'object' ? accRow.metadata : {}) as Record<string, any>;

          if (resolvedPhoneId && !isPlaceholderCredential(resolvedToken)) {
            return {
              organizationId: accRow.organization_id || organizationId || null,
              userId: accRow.user_id || userId || null,
              phoneNumberId: resolvedPhoneId,
              wabaId: (decrypted.waba_id || meta.waba_id || envCreds.wabaId || null) as string | null,
              accessToken: resolvedToken,
              displayPhoneNumber: (meta.display_phone_number as string) || null,
              verifiedName: (meta.verified_name as string) || null,
              mode: (meta.mode === 'production' ? 'production' : 'test') as WhatsAppConnectionMode,
              autonomousAiEnabled: meta.autonomous_ai_enabled === true,
              source: 'connected_accounts',
              tokenExpiresAt: accRow.token_expires_at || (meta.token_expires_at as string) || null,
            };
          }
        }

        // 2. Fallback to legacy connected_channels row ONLY when scoped by phoneNumberId, userId, or organizationId
        if (phoneNumberId || (userId && isValidUuid(userId)) || (organizationId && isValidUuid(organizationId))) {
          let chQuery = supabaseAdmin
            .from('connected_channels')
            .select('user_id, credentials, last_synced')
            .eq('channel_key', 'WhatsApp')
            .eq('is_connected', true);

          if (phoneNumberId) {
            chQuery = chQuery.eq('credentials->>phone_number_id', phoneNumberId);
          } else if (userId && isValidUuid(userId)) {
            chQuery = chQuery.eq('user_id', userId);
          } else if (organizationId && isValidUuid(organizationId)) {
            const { data: members } = await supabaseAdmin
              .from('organization_members')
              .select('user_id')
              .eq('organization_id', organizationId);
            const memberIds = (members || []).map((m: { user_id: string }) => m.user_id);
            if (memberIds.length > 0) {
              chQuery = chQuery.in('user_id', memberIds);
            } else {
              chQuery = chQuery.eq('user_id', organizationId);
            }
          }

          const { data: chRows } = await chQuery.order('last_synced', { ascending: false }).limit(1);
          const ch = chRows?.[0];
          if (ch?.credentials?.phone_number_id && !isPlaceholderCredential(ch.credentials.access_token)) {
            const resolvedOrg =
              organizationId && isValidUuid(organizationId)
                ? organizationId
                : await resolveValidOrganizationId(ch.user_id, null);

            return {
              organizationId: resolvedOrg || null,
              userId: ch.user_id,
              phoneNumberId: String(ch.credentials.phone_number_id).trim(),
              wabaId: (ch.credentials.waba_id as string) || envCreds.wabaId || null,
              accessToken: String(ch.credentials.access_token).trim(),
              displayPhoneNumber: (ch.credentials.display_phone_number as string) || null,
              verifiedName: (ch.credentials.verified_name as string) || null,
              mode: ch.credentials.mode === 'production' ? 'production' : 'test',
              autonomousAiEnabled: ch.credentials.autonomous_ai_enabled === true,
              source: 'connected_channels',
              tokenExpiresAt: null,
            };
          }
        }
      } catch (err: any) {
        console.warn('[WhatsAppCloudProvider] DB credential lookup warning:', err?.message);
      }
    }

    // 3. Environment fallback: blocked for customer workspaces in production and when
    // another tenant exclusively owns the env phoneNumberId.
    if (
      envCreds.phoneNumberId &&
      envCreds.accessToken &&
      isMetaGlobalEnvFallbackAllowed(organizationId, isSupabaseAdminConfigured)
    ) {
      if (!phoneNumberId || phoneNumberId === envCreds.phoneNumberId) {
        if (isSupabaseAdminConfigured && (organizationId || userId)) {
          let callerOrgId = organizationId && isValidUuid(organizationId) ? organizationId : null;
          if (!callerOrgId && userId && isValidUuid(userId)) {
            callerOrgId = await resolveValidOrganizationId(userId, null);
          }

          const { data: ownerAcc } = await supabaseAdmin
            .from('connected_accounts')
            .select('organization_id, user_id')
            .eq('provider', 'whatsapp')
            .eq('status', 'connected')
            .eq('account_identifier', envCreds.phoneNumberId)
            .limit(1)
            .maybeSingle();

          if (ownerAcc) {
            const matchesCallerOrg = callerOrgId && ownerAcc.organization_id === callerOrgId;
            const matchesCallerUser = userId && ownerAcc.user_id === userId;
            if (!matchesCallerOrg && !matchesCallerUser) {
              return null;
            }
          }
        }

        return {
          organizationId: organizationId || null,
          userId: userId || null,
          phoneNumberId: envCreds.phoneNumberId,
          wabaId: envCreds.wabaId,
          accessToken: envCreds.accessToken,
          displayPhoneNumber: null,
          verifiedName: null,
          mode: 'test',
          autonomousAiEnabled: envCreds.autonomousAiEnabled,
          source: 'environment',
          tokenExpiresAt: null,
        };
      }
    }

    return null;
  }

  /**
   * Resolves workspace (userId + organizationId) for an inbound webhook phone_number_id.
   * Ensures multi-tenant isolation: an organization's number only routes to that organization.
   */
  static async resolveWebhookWorkspace(phoneNumberId?: string | null): Promise<{
    userId: string | null;
    organizationId: string | null;
    autonomousAiEnabled: boolean;
  }> {
    const envCreds = this.getEnvCredentials();
    if (!isSupabaseAdminConfigured) {
      return {
        userId: null,
        organizationId: null,
        autonomousAiEnabled: false,
      };
    }

    if (phoneNumberId) {
      // 1. Primary lookup: encrypted connected_accounts (reject ambiguous multi-org matches)
      const { data: accs } = await supabaseAdmin
        .from('connected_accounts')
        .select('organization_id, user_id, metadata')
        .eq('provider', 'whatsapp')
        .eq('status', 'connected')
        .eq('account_identifier', phoneNumberId)
        .limit(2);

      const distinctOrgs = Array.from(
        new Set((accs || []).map((row) => row.organization_id).filter(Boolean))
      );
      if (distinctOrgs.length > 1) {
        console.warn('[WhatsAppCloudProvider] Ambiguous phone_number_id mapping across organizations; webhook rejected.');
        return {
          userId: null,
          organizationId: null,
          autonomousAiEnabled: false,
        };
      }
      const acc = accs?.[0] || null;

      if (acc) {
        let userId = acc.user_id || null;
        if (!userId && acc.organization_id) {
          const { data: member } = await supabaseAdmin
            .from('organization_members')
            .select('user_id')
            .eq('organization_id', acc.organization_id)
            .limit(1)
            .maybeSingle();
          userId = member?.user_id || null;
        }
        const meta = (acc.metadata && typeof acc.metadata === 'object' ? acc.metadata : {}) as Record<string, any>;
        return {
          userId,
          organizationId: acc.organization_id || null,
          autonomousAiEnabled: meta.autonomous_ai_enabled === true,
        };
      }

      // 2. Fallback lookup: legacy connected_channels (reject ambiguous multi-user matches)
      const { data: chRows } = await supabaseAdmin
        .from('connected_channels')
        .select('user_id, credentials')
        .eq('channel_key', 'WhatsApp')
        .eq('is_connected', true)
        .eq('credentials->>phone_number_id', phoneNumberId)
        .limit(2);

      const distinctUsers = Array.from(new Set((chRows || []).map((row) => row.user_id).filter(Boolean)));
      if (distinctUsers.length > 1) {
        console.warn('[WhatsAppCloudProvider] Ambiguous connected_channels phone_number_id mapping; webhook rejected.');
        return {
          userId: null,
          organizationId: null,
          autonomousAiEnabled: false,
        };
      }
      if (chRows?.[0]?.user_id) {
        const uid = chRows[0].user_id;
        const orgId = await resolveValidOrganizationId(uid, null);
        return {
          userId: uid,
          organizationId: orgId || null,
          autonomousAiEnabled: chRows[0].credentials?.autonomous_ai_enabled === true,
        };
      }
    }

    return {
      userId: null,
      organizationId: null,
      autonomousAiEnabled: false,
    };
  }

  /**
   * Executes a Graph API JSON request with controlled exponential backoff on rate limits / 5xx.
   * Handles token expiration telemetry automatically.
   */
  private static async requestGraph<T = any>(params: {
    url: string;
    method?: 'GET' | 'POST';
    accessToken: string;
    body?: any;
    formData?: FormData;
    organizationId?: string | null;
    maxRetries?: number;
    timeoutMs?: number;
  }): Promise<T> {
    const {
      url,
      method = 'GET',
      accessToken,
      body,
      formData,
      organizationId,
      maxRetries = 2,
      timeoutMs = 12000,
    } = params;

    let lastErr: WhatsAppApiError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${accessToken}`,
        };
        let fetchBody: BodyInit | undefined;

        if (formData) {
          fetchBody = formData;
        } else if (body !== undefined) {
          headers['Content-Type'] = 'application/json';
          fetchBody = JSON.stringify(body);
        }

        const res = await fetch(url, {
          method,
          headers,
          body: fetchBody,
          signal: AbortSignal.timeout(timeoutMs),
        });

        const rawText = await res.text().catch(() => '');

        if (res.ok) {
          await this.recordApiTelemetry(organizationId, { ok: true });
          return (rawText ? JSON.parse(rawText) : {}) as T;
        }

        const apiErr = parseMetaError(res.status, rawText);
        lastErr = apiErr;

        if (apiErr.isAuthExpired) {
          await this.recordApiTelemetry(organizationId, { ok: false, expired: true, error: apiErr.message });
          throw apiErr;
        }

        if (apiErr.isRetryable && attempt < maxRetries) {
          const retryAfterHeader = res.headers.get('retry-after');
          const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
          const baseDelay = Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 4000)
            : 350 * Math.pow(2, attempt);
          const jitter = Math.floor(Math.random() * 150);
          await sleep(baseDelay + jitter);
          continue;
        }

        await this.recordApiTelemetry(organizationId, { ok: false, error: apiErr.message });
        throw apiErr;
      } catch (err: any) {
        if (err instanceof WhatsAppApiError) {
          throw err;
        }
        lastErr = new WhatsAppApiError({
          message: `WhatsApp Graph API network error: ${err?.message || 'Request failed'}`,
          status: 0,
        });
        if (attempt < maxRetries) {
          await sleep(350 * Math.pow(2, attempt));
          continue;
        }
      }
    }

    await this.recordApiTelemetry(organizationId, {
      ok: false,
      error: lastErr?.message || 'WhatsApp request failed after retries',
    });
    throw lastErr || new WhatsAppApiError({ message: 'WhatsApp request failed', status: 500 });
  }

  /**
   * Records non-secret telemetry timestamps/status on connected_accounts.
   */
  static async recordApiTelemetry(
    organizationId: string | null | undefined,
    outcome: { ok: boolean; expired?: boolean; error?: string; lastWebhookAt?: string }
  ): Promise<void> {
    if (!isSupabaseAdminConfigured || !organizationId || !isValidUuid(organizationId)) return;
    try {
      const { data: existing } = await supabaseAdmin
        .from('connected_accounts')
        .select('id, status, metadata')
        .eq('organization_id', organizationId)
        .eq('provider', 'whatsapp')
        .maybeSingle();

      if (!existing) return;
      const prevMeta = (existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}) as Record<string, any>;
      const now = new Date().toISOString();
      const nextMeta: Record<string, any> = {
        ...prevMeta,
        ...(outcome.lastWebhookAt ? { lastWebhookAt: outcome.lastWebhookAt } : {}),
        ...(outcome.ok
          ? { lastApiSuccessAt: now, lastApiError: null }
          : outcome.error
            ? { lastApiError: outcome.error.slice(0, 300), lastApiErrorAt: now }
            : {}),
      };

      const { error: updErr } = await supabaseAdmin
        .from('connected_accounts')
        .update({
          ...(outcome.expired ? { status: 'expired' } : outcome.ok && existing.status === 'expired' ? { status: 'connected' } : {}),
          metadata: nextMeta,
          updated_at: now,
        })
        .eq('id', existing.id);
      if (updErr) {
        console.warn('[WhatsAppCloudProvider] Telemetry update warning:', updErr.message);
      }
    } catch (err: any) {
      console.warn('[WhatsAppCloudProvider] Telemetry exception:', err?.message);
    }
  }

  /**
   * Ensures a WhatsApp Business Account (WABA) is subscribed to deliver webhooks to this Meta app.
   */
  static async subscribeWabaToApp(wabaId: string, accessToken: string): Promise<boolean> {
    if (!wabaId || !accessToken) return false;
    try {
      const version = getWhatsAppGraphVersion();
      const res = await fetch(
        `https://graph.facebook.com/${version}/${encodeURIComponent(wabaId)}/subscribed_apps`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(5000),
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Sends a WhatsApp text message, optionally as a contextual reply to an incoming wamid.
   */
  static async sendTextMessage(params: {
    organizationId?: string | null;
    userId?: string | null;
    to: string;
    text: string;
    replyToMessageId?: string;
    previewUrl?: boolean;
    requireProvider?: boolean;
    phoneNumberIdOverride?: string;
    enforceWindowCheck?: boolean;
  }): Promise<WhatsAppSendResult> {
    if (await this.isRecipientOptedOut(params.organizationId, params.to)) {
      throw new WhatsAppApiError({
        message: 'Recipient has opted out of WhatsApp messages (STOP). Outbound send blocked until customer sends START.',
        status: 403,
        code: 131050,
      });
    }
    const creds = await this.resolveWorkspaceCredentials({
      organizationId: params.organizationId,
      userId: params.userId,
      phoneNumberId: params.phoneNumberIdOverride,
    });

    if (!creds) {
      if (params.requireProvider) {
        throw new WhatsAppApiError({
          message: 'WhatsApp Cloud API credentials are not configured for this workspace.',
          status: 422,
        });
      }
      return {
        success: true,
        simulated: true,
        status: 'sent',
        messageId: `wa-sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
    }

    const toDigits = normalizeWhatsAppDigits(params.to);
    if (!toDigits) {
      throw new WhatsAppApiError({ message: 'Invalid WhatsApp recipient phone number.', status: 422 });
    }

    if (params.enforceWindowCheck && creds.organizationId) {
      const win = await this.getWindowStatus(creds.organizationId, toDigits);
      if (win.lastInboundAt && !win.isOpen) {
        throw new WhatsAppApiError({
          message: '24-hour customer messaging window expired. Send an approved WhatsApp template message to re-engage.',
          status: 400,
          code: 131047,
        });
      }
    }

    const version = getWhatsAppGraphVersion();
    const url = `https://graph.facebook.com/${version}/${encodeURIComponent(creds.phoneNumberId)}/messages`;
    const payload: Record<string, any> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: 'text',
      text: {
        preview_url: Boolean(params.previewUrl),
        body: params.text,
      },
    };
    if (params.replyToMessageId) {
      payload.context = { message_id: params.replyToMessageId };
    }

    const data = await this.requestGraph<{ messages?: Array<{ id: string }>; contacts?: Array<{ wa_id: string }> }>({
      url,
      method: 'POST',
      accessToken: creds.accessToken,
      body: payload,
      organizationId: creds.organizationId,
    });

    const msgId = data?.messages?.[0]?.id;
    if (params.requireProvider && !msgId) {
      throw new WhatsAppApiError({ message: 'Meta Graph API did not return a WhatsApp message ID.', status: 502 });
    }

    return {
      success: true,
      messageId: msgId || `wa-out-${Date.now()}`,
      waId: data?.contacts?.[0]?.wa_id,
      status: 'sent',
      rawResponse: data,
    };
  }

  /**
   * Sends an approved WhatsApp template message (required outside 24h windows or for new conversations).
   */
  static async sendTemplateMessage(params: {
    organizationId?: string | null;
    userId?: string | null;
    to: string;
    templateName: string;
    languageCode?: string;
    components?: WhatsAppTemplateComponent[];
    replyToMessageId?: string;
    requireProvider?: boolean;
  }): Promise<WhatsAppSendResult> {
    if (await this.isRecipientOptedOut(params.organizationId, params.to)) {
      throw new WhatsAppApiError({
        message: 'Recipient has opted out of WhatsApp messages (STOP). Outbound template blocked until customer sends START.',
        status: 403,
        code: 131050,
      });
    }
    const creds = await this.resolveWorkspaceCredentials({
      organizationId: params.organizationId,
      userId: params.userId,
    });

    if (!creds) {
      if (params.requireProvider) {
        throw new WhatsAppApiError({
          message: 'WhatsApp Cloud API credentials are not configured for this workspace.',
          status: 422,
        });
      }
      return {
        success: true,
        simulated: true,
        status: 'sent',
        messageId: `wa-tpl-sim-${Date.now()}`,
      };
    }

    const toDigits = normalizeWhatsAppDigits(params.to);
    if (!toDigits) {
      throw new WhatsAppApiError({ message: 'Invalid WhatsApp recipient phone number.', status: 422 });
    }

    const version = getWhatsAppGraphVersion();
    const url = `https://graph.facebook.com/${version}/${encodeURIComponent(creds.phoneNumberId)}/messages`;
    const payload: Record<string, any> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: 'template',
      template: {
        name: params.templateName.trim(),
        language: { code: (params.languageCode || 'en_US').trim() },
        ...(params.components && params.components.length > 0 ? { components: params.components } : {}),
      },
    };
    if (params.replyToMessageId) {
      payload.context = { message_id: params.replyToMessageId };
    }

    const data = await this.requestGraph<{ messages?: Array<{ id: string }>; contacts?: Array<{ wa_id: string }> }>({
      url,
      method: 'POST',
      accessToken: creds.accessToken,
      body: payload,
      organizationId: creds.organizationId,
    });

    const msgId = data?.messages?.[0]?.id;
    if (params.requireProvider && !msgId) {
      throw new WhatsAppApiError({ message: 'Meta Graph API did not return a WhatsApp template message ID.', status: 502 });
    }

    return {
      success: true,
      messageId: msgId || `wa-tpl-${Date.now()}`,
      waId: data?.contacts?.[0]?.wa_id,
      status: 'sent',
      rawResponse: data,
    };
  }

  /**
   * Sends an image, document, audio, or video message via media ID or public HTTPS URL.
   */
  static async sendMediaMessage(params: {
    organizationId?: string | null;
    userId?: string | null;
    to: string;
    mediaType: WhatsAppMediaType;
    mediaId?: string;
    mediaUrl?: string;
    caption?: string;
    filename?: string;
    replyToMessageId?: string;
    requireProvider?: boolean;
  }): Promise<WhatsAppSendResult> {
    if (await this.isRecipientOptedOut(params.organizationId, params.to)) {
      throw new WhatsAppApiError({
        message: 'Recipient has opted out of WhatsApp messages (STOP). Outbound media blocked until customer sends START.',
        status: 403,
        code: 131050,
      });
    }
    const creds = await this.resolveWorkspaceCredentials({
      organizationId: params.organizationId,
      userId: params.userId,
    });

    if (!creds) {
      if (params.requireProvider) {
        throw new WhatsAppApiError({
          message: 'WhatsApp Cloud API credentials are not configured for this workspace.',
          status: 422,
        });
      }
      return {
        success: true,
        simulated: true,
        status: 'sent',
        messageId: `wa-media-sim-${Date.now()}`,
      };
    }

    const toDigits = normalizeWhatsAppDigits(params.to);
    if (!toDigits || (!params.mediaId && !params.mediaUrl)) {
      throw new WhatsAppApiError({ message: 'Recipient and mediaId or mediaUrl are required.', status: 422 });
    }

    const mediaObj: Record<string, any> = params.mediaId ? { id: params.mediaId } : { link: params.mediaUrl };
    if (params.caption && ['image', 'video', 'document'].includes(params.mediaType)) {
      mediaObj.caption = params.caption;
    }
    if (params.filename && params.mediaType === 'document') {
      mediaObj.filename = params.filename;
    }

    const version = getWhatsAppGraphVersion();
    const url = `https://graph.facebook.com/${version}/${encodeURIComponent(creds.phoneNumberId)}/messages`;
    const payload: Record<string, any> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: params.mediaType,
      [params.mediaType]: mediaObj,
    };
    if (params.replyToMessageId) {
      payload.context = { message_id: params.replyToMessageId };
    }

    const data = await this.requestGraph<{ messages?: Array<{ id: string }>; contacts?: Array<{ wa_id: string }> }>({
      url,
      method: 'POST',
      accessToken: creds.accessToken,
      body: payload,
      organizationId: creds.organizationId,
    });

    const msgId = data?.messages?.[0]?.id;
    return {
      success: true,
      messageId: msgId || `wa-media-${Date.now()}`,
      waId: data?.contacts?.[0]?.wa_id,
      status: 'sent',
      rawResponse: data,
    };
  }

  /**
   * Uploads media binary to Meta Cloud API to obtain a reusable media ID.
   */
  static async uploadMedia(params: {
    organizationId?: string | null;
    userId?: string | null;
    buffer: Buffer;
    mimeType: string;
    filename: string;
  }): Promise<{ mediaId: string }> {
    const creds = await this.resolveWorkspaceCredentials({
      organizationId: params.organizationId,
      userId: params.userId,
    });
    if (!creds) {
      throw new WhatsAppApiError({ message: 'WhatsApp Cloud API credentials not configured.', status: 422 });
    }

    const version = getWhatsAppGraphVersion();
    const url = `https://graph.facebook.com/${version}/${encodeURIComponent(creds.phoneNumberId)}/media`;
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', params.mimeType);
    form.append('file', new Blob([new Uint8Array(params.buffer)], { type: params.mimeType }), params.filename);

    const data = await this.requestGraph<{ id?: string }>({
      url,
      method: 'POST',
      accessToken: creds.accessToken,
      formData: form,
      organizationId: creds.organizationId,
    });

    if (!data?.id) {
      throw new WhatsAppApiError({ message: 'Meta media upload did not return a media ID.', status: 502 });
    }
    return { mediaId: data.id };
  }

  /**
   * Retrieves Meta media download metadata and binary bytes server-side using Bearer token.
   */
  static async downloadMedia(params: {
    mediaId: string;
    organizationId?: string | null;
    userId?: string | null;
    phoneNumberId?: string | null;
    maxBytes?: number;
  }): Promise<{ buffer: Buffer; metadata: WhatsAppMediaMetadata }> {
    const creds = await this.resolveWorkspaceCredentials({
      organizationId: params.organizationId,
      userId: params.userId,
      phoneNumberId: params.phoneNumberId,
    });
    if (!creds) {
      throw new WhatsAppApiError({ message: 'WhatsApp credentials unavailable to retrieve media.', status: 422 });
    }

    const version = getWhatsAppGraphVersion();
    const metaUrl = `https://graph.facebook.com/${version}/${encodeURIComponent(params.mediaId)}`;
    const metaJson = await this.requestGraph<any>({
      url: metaUrl,
      method: 'GET',
      accessToken: creds.accessToken,
      organizationId: creds.organizationId,
      maxRetries: 1,
      timeoutMs: 6000,
    });

    if (!metaJson?.url) {
      throw new WhatsAppApiError({ message: 'Meta Graph API did not return a media URL.', status: 502 });
    }

    const downloadUrl = new URL(metaJson.url);
    if (downloadUrl.protocol !== 'https:' || !downloadUrl.hostname.endsWith('.fbsbx.com') && !downloadUrl.hostname.endsWith('.facebook.com')) {
      throw new WhatsAppApiError({ message: 'Untrusted Meta media CDN host rejected.', status: 400 });
    }

    const binRes = await fetch(downloadUrl.toString(), {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!binRes.ok) {
      throw parseMetaError(binRes.status, await binRes.text().catch(() => ''));
    }

    const buf = Buffer.from(await binRes.arrayBuffer());
    const limit = params.maxBytes ?? 16 * 1024 * 1024;
    if (buf.length > limit) {
      throw new WhatsAppApiError({ message: 'Media file exceeds server proxy limit.', status: 413 });
    }

    return {
      buffer: buf,
      metadata: {
        id: String(metaJson.id || params.mediaId),
        url: String(metaJson.url),
        mimeType: String(metaJson.mime_type || binRes.headers.get('content-type') || 'application/octet-stream'),
        sha256: metaJson.sha256,
        fileSize: typeof metaJson.file_size === 'number' ? metaJson.file_size : buf.length,
      },
    };
  }

  /**
   * Lists approved WhatsApp message templates for the workspace's WABA.
   */
  static async fetchApprovedTemplates(params: {
    organizationId?: string | null;
    userId?: string | null;
  }): Promise<WhatsAppTemplateSummary[]> {
    const creds = await this.resolveWorkspaceCredentials(params);
    if (!creds || !creds.wabaId) return [];

    const version = getWhatsAppGraphVersion();
    const url = `https://graph.facebook.com/${version}/${encodeURIComponent(creds.wabaId)}/message_templates?fields=id,name,language,status,category,components&limit=25`;
    try {
      const data = await this.requestGraph<{ data?: any[] }>({
        url,
        method: 'GET',
        accessToken: creds.accessToken,
        organizationId: creds.organizationId,
        maxRetries: 1,
        timeoutMs: 5000,
      });

      return (data?.data || [])
        .filter((t) => String(t.status || '').toUpperCase() === 'APPROVED')
        .map((t) => {
          const bodyComp = Array.isArray(t.components)
            ? t.components.find((c: any) => String(c.type || '').toUpperCase() === 'BODY')
            : null;
          return {
            id: String(t.id),
            name: String(t.name),
            language: String(t.language || 'en_US'),
            status: String(t.status),
            category: t.category ? String(t.category) : undefined,
            bodyText: bodyComp?.text ? String(bodyComp.text) : undefined,
          };
        });
    } catch {
      return [];
    }
  }

  /**
   * Returns complete masked health, mode, expiry, telemetry, and approved templates for UI settings.
   * Never exposes raw tokens or app secrets.
   */
  static async inspectHealth(params: {
    organizationId?: string | null;
    userId?: string | null;
  }): Promise<WhatsAppHealthSnapshot> {
    const version = getWhatsAppGraphVersion();
    const envCreds = this.getEnvCredentials();
    const creds = await this.resolveWorkspaceCredentials(params);

    let lastWebhookAt: string | null = null;
    let lastApiSuccessAt: string | null = null;
    let lastApiError: string | null = null;
    let tokenExpiresAt: string | null = creds?.tokenExpiresAt || null;

    if (isSupabaseAdminConfigured && creds?.organizationId && isValidUuid(creds.organizationId)) {
      const { data: acc } = await supabaseAdmin
        .from('connected_accounts')
        .select('token_expires_at, metadata')
        .eq('organization_id', creds.organizationId)
        .eq('provider', 'whatsapp')
        .maybeSingle();
      if (acc) {
        const meta = (acc.metadata && typeof acc.metadata === 'object' ? acc.metadata : {}) as Record<string, any>;
        lastWebhookAt = (meta.lastWebhookAt as string) || null;
        lastApiSuccessAt = (meta.lastApiSuccessAt as string) || null;
        lastApiError = (meta.lastApiError as string) || null;
        tokenExpiresAt = acc.token_expires_at || tokenExpiresAt;
      }
    }

    if (!creds) {
      return {
        connected: false,
        mode: 'test',
        source: 'none',
        phoneNumberId: null,
        wabaId: null,
        displayPhoneNumber: null,
        verifiedName: null,
        qualityRating: null,
        codeVerificationStatus: null,
        tokenMasked: null,
        tokenValid: null,
        tokenExpiresAt: null,
        graphApiVersion: version,
        graphReachable: null,
        autonomousAiEnabled: envCreds.autonomousAiEnabled,
        lastWebhookAt,
        lastApiSuccessAt,
        lastApiError,
        templates: [],
      };
    }

    let displayPhoneNumber = creds.displayPhoneNumber || null;
    let verifiedName = creds.verifiedName || null;
    let qualityRating: string | null = null;
    let codeVerificationStatus: string | null = null;
    let graphReachable: boolean | null = null;
    let tokenValid: boolean | null = null;

    try {
      const phoneInfo = await this.requestGraph<any>({
        url: `https://graph.facebook.com/${version}/${encodeURIComponent(creds.phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status`,
        method: 'GET',
        accessToken: creds.accessToken,
        organizationId: creds.organizationId,
        maxRetries: 0,
        timeoutMs: 4500,
      });
      displayPhoneNumber = phoneInfo?.display_phone_number || displayPhoneNumber;
      verifiedName = phoneInfo?.verified_name || verifiedName;
      qualityRating = phoneInfo?.quality_rating || null;
      codeVerificationStatus = phoneInfo?.code_verification_status || null;
      graphReachable = Boolean(phoneInfo?.id);
      tokenValid = true;
    } catch (err: any) {
      graphReachable = false;
      tokenValid = err instanceof WhatsAppApiError && err.isAuthExpired ? false : null;
      lastApiError = err?.message || lastApiError;
    }

    if (envCreds.appId && envCreds.appSecret) {
      try {
        const dbgRes = await fetch(
          `https://graph.facebook.com/${version}/debug_token?input_token=${encodeURIComponent(creds.accessToken)}&access_token=${encodeURIComponent(`${envCreds.appId}|${envCreds.appSecret}`)}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (dbgRes.ok) {
          const dbg = await dbgRes.json();
          if (dbg?.data) {
            tokenValid = Boolean(dbg.data.is_valid);
            if (typeof dbg.data.expires_at === 'number' && dbg.data.expires_at > 0) {
              tokenExpiresAt = new Date(dbg.data.expires_at * 1000).toISOString();
            }
          }
        }
      } catch {
        // Non-blocking debug_token inspection
      }
    }

    const mode: WhatsAppConnectionMode =
      verifiedName?.toLowerCase().includes('test') || creds.mode === 'test' ? 'test' : 'production';

    const templates = graphReachable
      ? await this.fetchApprovedTemplates({ organizationId: creds.organizationId, userId: creds.userId })
      : [];

    return {
      connected: true,
      mode,
      source: creds.source,
      phoneNumberId: creds.phoneNumberId,
      wabaId: creds.wabaId,
      displayPhoneNumber,
      verifiedName,
      qualityRating,
      codeVerificationStatus,
      tokenMasked: maskSecretToken(creds.accessToken),
      tokenValid,
      tokenExpiresAt,
      graphApiVersion: version,
      graphReachable,
      autonomousAiEnabled: creds.autonomousAiEnabled,
      lastWebhookAt,
      lastApiSuccessAt,
      lastApiError,
      templates,
    };
  }

  /**
   * Records an inbound WhatsApp message timestamp to open/refresh the 24-hour messaging window
   * in PostgreSQL customer_channel_windows (with in-memory fallback for tests).
   */
  static async recordInboundWindow(organizationId: string | null | undefined, customerPhone: string): Promise<void> {
    const channelId = normalizeWhatsAppDigits(customerPhone);
    if (!channelId) return;

    const nowMs = Date.now();
    const key = `${organizationId || 'default'}:whatsapp:${channelId}`;
    this.inMemoryWindows.set(key, nowMs);

    if (!isSupabaseAdminConfigured || !organizationId || !isValidUuid(organizationId)) return;
    try {
      await supabaseAdmin.from('customer_channel_windows').upsert(
        {
          organization_id: organizationId,
          provider: 'whatsapp',
          customer_channel_id: channelId,
          last_inbound_at: new Date(nowMs).toISOString(),
          window_expires_at: new Date(nowMs + WINDOW_DURATION_MS).toISOString(),
          updated_at: new Date(nowMs).toISOString(),
        },
        { onConflict: 'organization_id,provider,customer_channel_id' }
      );
    } catch {
      // Non-blocking fallback
    }
  }

  /**
   * Checks whether a customer currently has an open 24-hour Meta WhatsApp messaging window.
   */
  static async getWindowStatus(
    organizationId: string | null | undefined,
    customerPhone: string
  ): Promise<WhatsAppWindowStatus> {
    const channelId = normalizeWhatsAppDigits(customerPhone);
    const closed: WhatsAppWindowStatus = {
      isOpen: false,
      lastInboundAt: null,
      expiresAt: null,
      remainingMinutes: 0,
      requiresTemplate: true,
    };
    if (!channelId) return closed;

    const memTs = this.inMemoryWindows.get(`${organizationId || 'default'}:whatsapp:${channelId}`);
    if (memTs) {
      const expiresMs = memTs + WINDOW_DURATION_MS;
      if (expiresMs > Date.now()) {
        return {
          isOpen: true,
          lastInboundAt: new Date(memTs).toISOString(),
          expiresAt: new Date(expiresMs).toISOString(),
          remainingMinutes: Math.max(1, Math.round((expiresMs - Date.now()) / 60000)),
          requiresTemplate: false,
        };
      }
    }

    if (isSupabaseAdminConfigured && organizationId && isValidUuid(organizationId)) {
      try {
        const { data } = await supabaseAdmin
          .from('customer_channel_windows')
          .select('last_inbound_at, window_expires_at')
          .eq('organization_id', organizationId)
          .eq('provider', 'whatsapp')
          .eq('customer_channel_id', channelId)
          .maybeSingle();

        if (data?.window_expires_at) {
          const expiresMs = new Date(data.window_expires_at).getTime();
          const isOpen = expiresMs > Date.now();
          return {
            isOpen,
            lastInboundAt: data.last_inbound_at || null,
            expiresAt: data.window_expires_at,
            remainingMinutes: isOpen ? Math.max(1, Math.round((expiresMs - Date.now()) / 60000)) : 0,
            requiresTemplate: !isOpen,
          };
        }
      } catch {
        // Fallback below
      }
    }

    return closed;
  }
}
