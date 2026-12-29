import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import {
  getWhatsAppGraphVersion,
  maskSecretToken,
  WhatsAppCloudProvider,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { isAllowedMetaOrigin } from '@/lib/integrations/whatsapp/embeddedSignupHelpers';
import { INTERNAL_PLATFORM_ORG_ID } from '@/lib/meta/metaEnvGuard';
import { base64UrlDecode, base64UrlEncode } from '@/lib/meta/signedRequest';

const CSRF_COOKIE_NAME = 'wa_es_csrf';
const STATE_TTL_MS = 10 * 60 * 1000;
const consumedNonces = new Set<string>();
const consumedCodeHashes = new Set<string>();

const EmbeddedSignupSchema = z
  .object({
    code: z.string().trim().min(10, 'Meta authorization code is required').max(2048),
    stateToken: z.string().trim().min(20, 'Embedded Signup state token is required').max(2048),
    wabaId: z.string().regex(/^\d{5,32}$/, 'Invalid WhatsApp Business Account ID').optional(),
    phoneNumberId: z.string().regex(/^\d{5,32}$/, 'Invalid WhatsApp Phone Number ID').optional(),
    businessId: z.string().regex(/^\d{5,32}$/, 'Invalid Meta Business ID').optional(),
    eventOrigin: z.string().trim().max(120).optional(),
    autonomousAiEnabled: z.boolean().optional().default(false),
  })
  .strict();

function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    'https://starx-flow.runs-on.dev'
  ).replace(/\/+$/, '');
}

function getServerMetaAppCredentials(): { appId: string; appSecret: string; configId: string } | null {
  const appId = (
    process.env.META_APP_ID ||
    process.env.WHATSAPP_APP_ID ||
    process.env.NEXT_PUBLIC_META_APP_ID ||
    ''
  ).trim();
  const appSecret = (process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET || '').trim();
  const configId = (process.env.META_EMBEDDED_CONFIG_ID || process.env.NEXT_PUBLIC_META_CONFIG_ID || '').trim();

  if (
    !appId ||
    !appSecret ||
    appId.includes('your-') ||
    appSecret.includes('your-') ||
    appSecret.includes('placeholder')
  ) {
    return null;
  }
  return { appId, appSecret, configId };
}

function isEmbeddedSignupServerEnabled(): boolean {
  const enabledFlag =
    process.env.META_EMBEDDED_SIGNUP_ENABLED === 'true' ||
    process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED === 'true';
  const creds = getServerMetaAppCredentials();
  return Boolean(enabledFlag && creds?.configId);
}

interface EmbeddedStatePayload {
  nonce: string;
  userId: string;
  organizationId: string;
  iat: number;
  exp: number;
}

function signEmbeddedState(payload: EmbeddedStatePayload, secret: string): string {
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest();
  return `${encoded}.${base64UrlEncode(sig)}`;
}

function verifyEmbeddedState(
  token: string,
  secret: string
): { valid: true; payload: EmbeddedStatePayload } | { valid: false; reason: string } {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'Malformed Embedded Signup state token' };
  }
  const [encoded, encodedSig] = parts;
  let sigBuf: Buffer;
  let payload: EmbeddedStatePayload;
  try {
    sigBuf = base64UrlDecode(encodedSig);
    payload = JSON.parse(base64UrlDecode(encoded).toString('utf8'));
  } catch {
    return { valid: false, reason: 'Corrupted Embedded Signup state token' };
  }

  const expected = crypto.createHmac('sha256', secret).update(encoded).digest();
  if (sigBuf.length !== expected.length || !crypto.timingSafeEqual(sigBuf, expected)) {
    return { valid: false, reason: 'Invalid Embedded Signup state signature' };
  }

  if (!payload?.nonce || !payload?.userId || !payload?.organizationId || typeof payload.exp !== 'number') {
    return { valid: false, reason: 'Incomplete Embedded Signup state claims' };
  }

  if (Date.now() > payload.exp) {
    return { valid: false, reason: 'Embedded Signup state token expired. Please restart onboarding.' };
  }

  return { valid: true, payload };
}

async function consumeSingleUseKey(provider: string, key: string, organizationId: string): Promise<boolean> {
  if (isSupabaseAdminConfigured) {
    const { error } = await supabaseAdmin.from('provider_webhook_events').insert({
      provider,
      event_id: key,
      organization_id: isValidUuid(organizationId) ? organizationId : null,
      event_type: 'single_use_consumed',
      payload_hash: crypto.createHash('sha256').update(key).digest('hex').slice(0, 16),
      status: 'processed',
      raw_payload: { consumed_at: new Date().toISOString() },
      created_at: new Date().toISOString(),
    });
    if (error) {
      return false;
    }
    return true;
  }

  const store = provider === 'meta_embedded_signup_code' ? consumedCodeHashes : consumedNonces;
  if (store.has(key)) return false;
  if (store.size > 5000) store.clear();
  store.add(key);
  return true;
}

/**
 * GET /api/integrations/whatsapp/embedded-signup
 * Issues an HMAC-signed, single-use, session-bound CSRF state challenge + HttpOnly cookie.
 * Strictly disabled (503) until META_EMBEDDED_SIGNUP_ENABLED=true and Meta Config ID are set.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    if (!isEmbeddedSignupServerEnabled()) {
      return apiErrorResponse(
        503,
        'META_EMBEDDED_SIGNUP_DISABLED',
        'Meta Embedded Signup popup is not currently enabled on this environment (Configuration ID activation pending). Use standard Meta OAuth or manual Cloud API setup on /setup/whatsapp.'
      );
    }

    const metaCreds = getServerMetaAppCredentials();
    if (!metaCreds) {
      return apiErrorResponse(503, 'META_APP_NOT_CONFIGURED', 'Meta App credentials missing.');
    }

    const nonce = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    const stateToken = signEmbeddedState(
      {
        nonce,
        userId: auth.session.user.id,
        organizationId: auth.session.organizationId,
        iat: now,
        exp: now + STATE_TTL_MS,
      },
      metaCreds.appSecret
    );

    const res = NextResponse.json(
      {
        success: true,
        stateToken,
        expiresAt: new Date(now + STATE_TTL_MS).toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(CSRF_COOKIE_NAME, nonce, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/integrations/whatsapp/embedded-signup',
      maxAge: Math.floor(STATE_TTL_MS / 1000),
    });
    return res;
  } catch (err) {
    return internalErrorResponse(err, 'Failed to initialize Meta Embedded Signup challenge');
  }
}

/**
 * POST /api/integrations/whatsapp/embedded-signup
 * Completes official Meta Embedded Signup with strict feature gate, CSRF cookie + HMAC state
 * session binding, single-use replay protection, code exchange, ownership conflict prevention,
 * WABA webhook subscription, and AES-256-GCM encryption.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    if (!isEmbeddedSignupServerEnabled()) {
      return apiErrorResponse(
        503,
        'META_EMBEDDED_SIGNUP_DISABLED',
        'Meta Embedded Signup popup is currently disabled pending Configuration ID activation. Use standard Meta OAuth or manual Cloud API setup on /setup/whatsapp.'
      );
    }

    const metaCreds = getServerMetaAppCredentials();
    if (!metaCreds) {
      return apiErrorResponse(
        503,
        'META_APP_NOT_CONFIGURED',
        'Meta App ID and App Secret are not configured on the server.'
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON request body');
    }

    const parsed = EmbeddedSignupSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid Meta Embedded Signup payload');
    }

    const {
      code,
      stateToken,
      wabaId: rawWabaId,
      phoneNumberId: rawPhoneId,
      businessId,
      eventOrigin,
      autonomousAiEnabled,
    } = parsed.data;

    if (eventOrigin && !isAllowedMetaOrigin(eventOrigin)) {
      return apiErrorResponse(403, 'INVALID_META_ORIGIN', 'Untrusted Meta Embedded Signup postMessage origin.');
    }

    // 1. Validate HMAC state signature, expiration, session binding, CSRF cookie & replay
    const stateCheck = verifyEmbeddedState(stateToken, metaCreds.appSecret);
    if (!stateCheck.valid) {
      return apiErrorResponse(403, 'INVALID_OAUTH_STATE', stateCheck.reason);
    }

    const { user, organizationId } = auth.session;
    if (
      stateCheck.payload.userId !== user.id ||
      stateCheck.payload.organizationId !== organizationId
    ) {
      return apiErrorResponse(
        403,
        'OAUTH_STATE_SESSION_MISMATCH',
        'Embedded Signup state token does not match the active user or workspace.'
      );
    }

    const csrfCookie = req.cookies.get(CSRF_COOKIE_NAME)?.value?.trim();
    if (!csrfCookie || csrfCookie !== stateCheck.payload.nonce) {
      return apiErrorResponse(
        403,
        'CSRF_COOKIE_MISMATCH',
        'Missing or mismatched Embedded Signup CSRF protection cookie.'
      );
    }

    const nonceAccepted = await consumeSingleUseKey(
      'meta_embedded_signup_state',
      stateCheck.payload.nonce,
      organizationId
    );
    if (!nonceAccepted) {
      return apiErrorResponse(409, 'STATE_REPLAYED', 'This Embedded Signup session was already consumed.');
    }

    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const codeAccepted = await consumeSingleUseKey('meta_embedded_signup_code', codeHash, organizationId);
    if (!codeAccepted) {
      return apiErrorResponse(409, 'CODE_REPLAYED', 'This Meta authorization code was already used.');
    }

    const graphVersion = getWhatsAppGraphVersion();

    // Official JS SDK Embedded Signup codes are exchanged server-to-server without redirect_uri
    const tokenParams = new URLSearchParams({
      client_id: metaCreds.appId,
      client_secret: metaCreds.appSecret,
      code,
    });
    const tokenRes = await fetch(
      `https://graph.facebook.com/${graphVersion}/oauth/access_token?${tokenParams.toString()}`,
      { method: 'GET', cache: 'no-store' }
    ).catch(() => null);

    if (!tokenRes || !tokenRes.ok) {
      const errJson = tokenRes ? await tokenRes.json().catch(() => null) : null;
      return apiErrorResponse(
        422,
        'META_CODE_EXCHANGE_FAILED',
        errJson?.error?.message || 'Failed to exchange Meta authorization code for an access token.'
      );
    }

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as Record<string, any>;
    const accessToken = typeof tokenJson.access_token === 'string' ? tokenJson.access_token.trim() : '';
    const expiresInSeconds = typeof tokenJson.expires_in === 'number' ? tokenJson.expires_in : null;
    if (!accessToken) {
      return apiErrorResponse(422, 'META_TOKEN_MISSING', 'Meta OAuth response did not contain an access token.');
    }

    const tokenExpiresAt =
      expiresInSeconds && expiresInSeconds > 0
        ? new Date(Date.now() + expiresInSeconds * 1000).toISOString()
        : null;

    let resolvedWabaId = rawWabaId || null;
    let resolvedPhoneId = rawPhoneId || null;
    const resolvedBusinessId = businessId || null;

    if (!resolvedWabaId || !resolvedPhoneId) {
      try {
        const appToken = `${metaCreds.appId}|${metaCreds.appSecret}`;
        const debugRes = await fetch(
          `https://graph.facebook.com/${graphVersion}/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`,
          { cache: 'no-store' }
        );
        if (debugRes.ok) {
          const debugJson = await debugRes.json().catch(() => ({}));
          const granularScopes = (debugJson?.data?.granular_scopes || []) as Array<{
            scope: string;
            target_ids?: string[];
          }>;
          const waScope = granularScopes.find(
            (s) =>
              (s.scope === 'whatsapp_business_messaging' || s.scope === 'whatsapp_business_management') &&
              Array.isArray(s.target_ids) &&
              s.target_ids.length > 0
          );
          if (!resolvedWabaId && waScope?.target_ids?.[0]) {
            resolvedWabaId = String(waScope.target_ids[0]);
          }
        }
      } catch {
        // Continue to WABA lookup
      }

      if (resolvedWabaId && !resolvedPhoneId) {
        const phonesRes = await fetch(
          `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(resolvedWabaId)}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating`,
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
        ).catch(() => null);
        if (phonesRes?.ok) {
          const phonesJson = await phonesRes.json().catch(() => ({}));
          if (Array.isArray(phonesJson?.data) && phonesJson.data[0]?.id) {
            resolvedPhoneId = String(phonesJson.data[0].id);
          }
        }
      }
    }

    if (!resolvedPhoneId) {
      return apiErrorResponse(
        422,
        'WHATSAPP_PHONE_NOT_SELECTED',
        'Meta onboarding finished without selecting a WhatsApp Business Phone Number.'
      );
    }

    const phoneProfileRes = await fetch(
      `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(resolvedPhoneId)}?fields=id,display_phone_number,verified_name,quality_rating`,
      { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
    ).catch(() => null);

    if (!phoneProfileRes || !phoneProfileRes.ok) {
      const errJson = phoneProfileRes ? await phoneProfileRes.json().catch(() => null) : null;
      return apiErrorResponse(
        422,
        'WHATSAPP_NUMBER_VERIFICATION_FAILED',
        errJson?.error?.message || 'Unable to verify the onboarded WhatsApp Phone Number ID against Meta Graph API.'
      );
    }

    const phoneProfile = await phoneProfileRes.json().catch(() => ({}));
    const displayPhoneNumber = phoneProfile?.display_phone_number || null;
    const verifiedName = phoneProfile?.verified_name || null;
    const qualityRating = phoneProfile?.quality_rating || null;
    const userId = user.id;

    if (isSupabaseAdminConfigured) {
      const { data: existingOwners } = await supabaseAdmin
        .from('connected_accounts')
        .select('organization_id')
        .eq('provider', 'whatsapp')
        .eq('account_identifier', resolvedPhoneId)
        .eq('status', 'connected');

      const ownedByOtherOrg = (existingOwners || []).some(
        (row: any) => row.organization_id && row.organization_id !== organizationId
      );
      if (ownedByOtherOrg) {
        return apiErrorResponse(
          409,
          'ACCOUNT_OWNERSHIP_CONFLICT',
          'This WhatsApp Business Phone Number is already connected to another workspace.'
        );
      }
    }

    const wabaSubscribed = resolvedWabaId
      ? await WhatsAppCloudProvider.subscribeWabaToApp(resolvedWabaId, accessToken)
      : false;

    const tokenMasked = maskSecretToken(accessToken);
    const detectedMode: 'test' | 'production' = verifiedName?.toLowerCase().includes('test')
      ? 'test'
      : 'production';
    const nowIso = new Date().toISOString();

    if (isSupabaseAdminConfigured) {
      const encrypted = CredentialEncryption.encrypt({
        phone_number_id: resolvedPhoneId,
        access_token: accessToken,
        ...(resolvedWabaId ? { waba_id: resolvedWabaId } : {}),
        ...(resolvedBusinessId ? { business_id: resolvedBusinessId } : {}),
      });

      const { error: accErr } = await supabaseAdmin.from('connected_accounts').upsert(
        {
          organization_id: organizationId,
          user_id: isValidUuid(userId) ? userId : organizationId,
          provider: 'whatsapp',
          status: 'connected',
          account_identifier: resolvedPhoneId,
          account_name: displayPhoneNumber ? `WhatsApp ${displayPhoneNumber}` : `WhatsApp (${resolvedPhoneId})`,
          encrypted_credentials: encrypted,
          metadata: {
            phone_number_id: resolvedPhoneId,
            ...(resolvedWabaId ? { waba_id: resolvedWabaId } : {}),
            ...(resolvedBusinessId ? { business_id: resolvedBusinessId } : {}),
            display_phone_number: displayPhoneNumber,
            verified_name: verifiedName,
            quality_rating: qualityRating,
            token_masked: tokenMasked,
            token_expires_at: tokenExpiresAt,
            has_access_token: true,
            mode: detectedMode,
            onboarding_method: 'embedded_signup',
            waba_subscribed: wabaSubscribed,
            autonomous_ai_enabled: autonomousAiEnabled,
            encryptedVault: true,
            connectedAt: nowIso,
            lastApiSuccessAt: nowIso,
          },
          updated_at: nowIso,
        },
        { onConflict: 'organization_id,provider' }
      );

      if (accErr) {
        return apiErrorResponse(500, 'WHATSAPP_PERSIST_FAILED', 'Failed to persist encrypted WhatsApp credentials.');
      }

      if (isValidUuid(userId) && organizationId === INTERNAL_PLATFORM_ORG_ID) {
        await supabaseAdmin.from('connected_channels').upsert(
          {
            user_id: userId,
            organization_id: organizationId,
            channel_key: 'WhatsApp',
            is_connected: true,
            credentials: {
              phone_number_id: resolvedPhoneId,
              ...(resolvedWabaId ? { waba_id: resolvedWabaId } : {}),
              ...(displayPhoneNumber ? { display_phone_number: displayPhoneNumber } : {}),
              ...(verifiedName ? { verified_name: verifiedName } : {}),
              ...(tokenMasked ? { token_masked: tokenMasked } : {}),
              has_access_token: true,
              encrypted_vault: true,
              connection_type: 'meta_embedded_signup',
              mode: detectedMode,
              waba_subscribed: wabaSubscribed,
              autonomous_ai_enabled: autonomousAiEnabled,
              updated_at: nowIso,
            },
            last_synced: nowIso,
          },
          { onConflict: 'user_id, channel_key' }
        );

        await supabaseAdmin
          .from('execution_logs')
          .insert({
            user_id: userId,
            organization_id: isValidUuid(organizationId) ? organizationId : null,
            channel: 'WhatsApp',
            type: 'info',
            message: `WhatsApp connected via Meta Embedded Signup (${displayPhoneNumber || resolvedPhoneId}, WABA subscribed: ${wabaSubscribed})`,
            timestamp: nowIso,
          })
          .then(() => {}, () => {});
      }
    }

    const response = NextResponse.json(
      {
        success: true,
        mode: detectedMode,
        onboardingMethod: 'embedded_signup',
        phoneNumberId: resolvedPhoneId,
        wabaId: resolvedWabaId,
        displayPhoneNumber,
        verifiedName,
        qualityRating,
        tokenMasked,
        tokenExpiresAt,
        wabaSubscribed,
        autonomousAiEnabled,
        webhookUrl: `${getAppBaseUrl()}/api/whatsapp/webhook`,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    response.cookies.set(CSRF_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/integrations/whatsapp/embedded-signup',
      maxAge: 0,
    });
    return response;
  } catch (err) {
    return internalErrorResponse(err, 'Failed to complete Meta WhatsApp Embedded Signup');
  }
}
