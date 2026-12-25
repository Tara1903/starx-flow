import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { INTERNAL_PLATFORM_ORG_ID } from '@/lib/meta/metaEnvGuard';
import {
  getWhatsAppGraphVersion,
  maskSecretToken,
  WhatsAppCloudProvider,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';

const ChannelConnectSchema = z
  .object({
    channelKey: z.enum(['WhatsApp', 'SMS', 'Reviews', 'Web', 'Instagram']),
    credentials: z.record(z.string(), z.union([z.string().max(1500), z.boolean()])),
    disconnect: z.boolean().optional().default(false),
  })
  .strict();

const ALLOWED_CHANNEL_METADATA_KEYS = [
  'phone_number_id', 'twilio_phone', 'waba_id', 'domain', 'display_phone_number',
  'verified_name', 'username', 'page_id', 'ig_account_id', 'mode', 'autonomous_ai_enabled',
] as const;

function sanitizeChannelMetadata(raw: unknown): Record<string, string | boolean> {
  const metadata = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const normalized: Record<string, unknown> = {
    ...metadata,
    ...(metadata.page_id === undefined && typeof metadata.pageId === 'string'
      ? { page_id: metadata.pageId }
      : {}),
    ...(metadata.ig_account_id === undefined && typeof metadata.igAccountId === 'string'
      ? { ig_account_id: metadata.igAccountId }
      : {}),
  };
  return Object.fromEntries(
    ALLOWED_CHANNEL_METADATA_KEYS
      .filter((key) => typeof normalized[key] === 'string' || typeof normalized[key] === 'boolean')
      .map((key) => [key, normalized[key] as string | boolean])
  );
}

// Only the workspace-owned account establishes connection status. Never expose
// encrypted credentials or arbitrary metadata to the browser.
export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
  }
  const { organizationId } = auth.session;
  if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
    return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Channel storage is unavailable.');
  }
  const labels: Record<string, string> = {
    whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger',
    sms: 'SMS', reviews: 'Reviews', web: 'Web',
  };
  const { data, error } = await supabaseAdmin.from('connected_accounts')
    .select('id, provider, status, metadata, updated_at')
    .eq('organization_id', organizationId)
    .in('provider', Object.keys(labels));
  if (error) return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Channel status is unavailable.');
  const channels = (data || []).map(account => ({
    id: account.id,
    channel_key: labels[account.provider],
    is_connected: account.status === 'connected',
    credentials: sanitizeChannelMetadata(account.metadata),
    last_synced: account.updated_at,
  }));
  return NextResponse.json({ organizationId, channels }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON payload');
    }
    const parsed = ChannelConnectSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid channel configuration payload');
    }

    const { channelKey, credentials, disconnect } = parsed.data;
    const strCreds: Record<string, string> = {};
    for (const [k, v] of Object.entries(credentials)) {
      if (typeof v === 'string') strCreds[k] = v;
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId;

    const providerKey = channelKey.toLowerCase();

    if (!disconnect) {
      const entCheck = await enforceEntitlement({
        organizationId: orgId,
        userId,
        ...(channelKey === 'WhatsApp'
          ? { channel: 'whatsapp' as const }
          : channelKey === 'Web'
            ? { channel: 'web_chat' as const }
            : {}),
        category: 'db_writes_per_min',
        requireWriteAccess: true,
      });
      if (!entCheck.allowed) return entCheck.response;
    }

    if (channelKey === 'Instagram' && !disconnect) {
      return apiErrorResponse(
        400,
        'OAUTH_REQUIRED',
        'Instagram must be connected via Meta OAuth (/api/meta/auth?channel=instagram).'
      );
    }

    if (channelKey === 'SMS' && !disconnect && process.env.ENABLE_DEFERRED_TWILIO !== 'true') {
      return apiErrorResponse(
        403,
        'DEFERRED_FEATURE',
        'SMS and Twilio integration is deferred from StarX Flow 1.0 and unavailable in production.'
      );
    }

    if (channelKey === 'WhatsApp' && !disconnect) {
      const phoneId = strCreds.phone_number_id?.trim() || '';
      const rawToken = strCreds.access_token?.trim() || '';
      const isSettingsOnlyUpdate =
        credentials.settings_only === true || strCreds.settings_only === 'true';

      if (!isSettingsOnlyUpdate) {
        if (!phoneId || !rawToken) {
          return apiErrorResponse(422, 'MISSING_WHATSAPP_CREDS', 'Both WhatsApp Phone Number ID and Access Token are required.');
        }
        if (phoneId.includes('embedded_flow') || !/^\d{5,32}$/.test(phoneId)) {
          return apiErrorResponse(422, 'INVALID_PHONE_ID', 'Please enter a valid numeric Meta Phone Number ID.');
        }
      }
    }

    const safeMetadata: Record<string, any> = {};
    if (strCreds.phone_number_id) safeMetadata.phone_number_id = strCreds.phone_number_id.trim();
    if (strCreds.twilio_phone) safeMetadata.twilio_phone = strCreds.twilio_phone.trim();
    if (strCreds.waba_id) safeMetadata.waba_id = strCreds.waba_id.trim();
    if (strCreds.domain) safeMetadata.domain = strCreds.domain.trim();

    if (!isSupabaseAdminConfigured || !isValidUuid(orgId)) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Channel storage is unavailable.');
    }

    if (isSupabaseAdminConfigured && isValidUuid(orgId)) {
      if (disconnect) {
        const { error: accErr } = await supabaseAdmin
          .from('connected_accounts')
          .update({
            status: 'disconnected',
            encrypted_credentials: '',
            token_expires_at: null,
            metadata: { disconnectedAt: new Date().toISOString() },
            updated_at: new Date().toISOString(),
          })
          .eq('organization_id', orgId)
          .eq('provider', providerKey);
        if (accErr) throw accErr;

        if (isValidUuid(userId) && orgId === INTERNAL_PLATFORM_ORG_ID) {
          const { error: chErr } = await supabaseAdmin
            .from('connected_channels')
            .upsert(
              {
                user_id: userId,
                organization_id: orgId,
                channel_key: channelKey,
                is_connected: false,
                credentials: {},
                last_synced: new Date().toISOString(),
              },
              { onConflict: 'user_id, channel_key' }
            );
          if (chErr) throw chErr;
        }

        return NextResponse.json({ success: true, connected: false, channelKey });
      }

      if (channelKey === 'WhatsApp') {
        const isSettingsOnlyUpdate =
          credentials.settings_only === true || strCreds.settings_only === 'true';
        const autonomousAiEnabled =
          credentials.autonomous_ai_enabled === true || strCreds.autonomous_ai_enabled === 'true';

        const { data: existingAcc } = await supabaseAdmin
          .from('connected_accounts')
          .select('id, status, account_identifier, account_name, encrypted_credentials, metadata')
          .eq('organization_id', orgId)
          .eq('provider', 'whatsapp')
          .maybeSingle();

        if (isSettingsOnlyUpdate) {
          if (!existingAcc || existingAcc.status !== 'connected') {
            return apiErrorResponse(422, 'WHATSAPP_NOT_CONNECTED', 'Connect WhatsApp credentials first before updating toggles.');
          }
          const prevMeta = (existingAcc.metadata && typeof existingAcc.metadata === 'object'
            ? existingAcc.metadata
            : {}) as Record<string, any>;
          const effectiveMode =
            strCreds.mode === 'production' || strCreds.mode === 'test'
              ? strCreds.mode
              : prevMeta.mode === 'production'
                ? 'production'
                : 'test';
          const nextMeta = {
            ...prevMeta,
            autonomous_ai_enabled: autonomousAiEnabled,
            mode: effectiveMode,
            updatedAt: new Date().toISOString(),
          };
          const { error: waToggleErr } = await supabaseAdmin
            .from('connected_accounts')
            .update({ metadata: nextMeta, updated_at: new Date().toISOString() })
            .eq('id', existingAcc.id)
            .eq('organization_id', orgId);
          if (waToggleErr) throw waToggleErr;

          if (isValidUuid(userId) && orgId === INTERNAL_PLATFORM_ORG_ID) {
            const { error: waChToggleErr } = await supabaseAdmin.from('connected_channels').upsert(
              {
                user_id: userId,
                organization_id: orgId,
                channel_key: 'WhatsApp',
                is_connected: true,
                credentials: {
                  phone_number_id: prevMeta.phone_number_id || existingAcc.account_identifier,
                  waba_id: prevMeta.waba_id || null,
                  display_phone_number: prevMeta.display_phone_number || null,
                  verified_name: prevMeta.verified_name || null,
                  token_masked: prevMeta.token_masked || null,
                  has_access_token: true,
                  connection_type: 'meta_cloud_api',
                  mode: effectiveMode,
                  autonomous_ai_enabled: autonomousAiEnabled,
                  updated_at: new Date().toISOString(),
                },
                last_synced: new Date().toISOString(),
              },
              { onConflict: 'user_id, channel_key' }
            );
            if (waChToggleErr) throw waChToggleErr;
          }

          return NextResponse.json({
            success: true,
            connected: true,
            channelKey,
            encryptedAtRest: true,
            metadata: sanitizeChannelMetadata(nextMeta),
          });
        }

        const phoneNumberId = strCreds.phone_number_id.trim();
        const accessToken = strCreds.access_token.trim();
        const wabaId = strCreds.waba_id?.trim() || null;

        // Prevent cross-tenant collision on the same WhatsApp Phone Number ID
        const { data: conflict } = await supabaseAdmin
          .from('connected_accounts')
          .select('organization_id')
          .eq('provider', 'whatsapp')
          .in('status', ['connected', 'expired'])
          .eq('account_identifier', phoneNumberId)
          .neq('organization_id', orgId)
          .limit(1)
          .maybeSingle();

        if (conflict) {
          return apiErrorResponse(
            409,
            'PHONE_NUMBER_IN_USE',
            'This WhatsApp Phone Number ID is already connected to another StarX Flow workspace.'
          );
        }

        // Validate credentials live against Meta Graph API before storing
        const version = getWhatsAppGraphVersion();
        const verifyRes = await fetch(
          `https://graph.facebook.com/${version}/${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(6000),
          }
        ).catch(() => null);

        if (!verifyRes || !verifyRes.ok) {
          const errJson = verifyRes ? await verifyRes.json().catch(() => null) : null;
          const metaMsg = errJson?.error?.message || 'Could not validate Phone Number ID and Access Token with Meta Graph API.';
          return apiErrorResponse(422, 'META_VALIDATION_FAILED', metaMsg);
        }

        const phoneProfile = await verifyRes.json().catch(() => ({}));
        if (wabaId) {
          await WhatsAppCloudProvider.subscribeWabaToApp(wabaId, accessToken);
        }
        const displayPhoneNumber = phoneProfile?.display_phone_number || null;
        const verifiedName = phoneProfile?.verified_name || null;
        const detectedMode =
          strCreds.mode === 'production'
            ? 'production'
            : verifiedName?.toLowerCase().includes('test')
              ? 'test'
              : 'production';
        const tokenMasked = maskSecretToken(accessToken);

        const encrypted = CredentialEncryption.encrypt({
          phone_number_id: phoneNumberId,
          access_token: accessToken,
          ...(wabaId ? { waba_id: wabaId } : {}),
        });

        const accountMeta = {
          phone_number_id: phoneNumberId,
          ...(wabaId ? { waba_id: wabaId } : {}),
          display_phone_number: displayPhoneNumber,
          verified_name: verifiedName,
          token_masked: tokenMasked,
          has_access_token: true,
          mode: detectedMode,
          autonomous_ai_enabled: autonomousAiEnabled,
          encryptedVault: true,
          connectedAt: new Date().toISOString(),
          lastApiSuccessAt: new Date().toISOString(),
        };

        const { error: waAccErr } = await supabaseAdmin.from('connected_accounts').upsert(
          {
            organization_id: orgId,
            user_id: isValidUuid(userId) ? userId : orgId,
            provider: 'whatsapp',
            status: 'connected',
            account_identifier: phoneNumberId,
            account_name: displayPhoneNumber
              ? `WhatsApp ${displayPhoneNumber}`
              : verifiedName
                ? `WhatsApp (${verifiedName})`
                : `WhatsApp (${phoneNumberId})`,
            encrypted_credentials: encrypted,
            metadata: accountMeta,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id,provider' }
        );
        if (waAccErr) throw waAccErr;

        // Mirror masked display metadata to legacy connected_channels strictly for internal platform support.
        if (isValidUuid(userId) && orgId === INTERNAL_PLATFORM_ORG_ID) {
          const { error: waChErr } = await supabaseAdmin.from('connected_channels').upsert(
            {
              user_id: userId,
              organization_id: orgId,
              channel_key: 'WhatsApp',
              is_connected: true,
              credentials: {
                phone_number_id: phoneNumberId,
                ...(wabaId ? { waba_id: wabaId } : {}),
                ...(displayPhoneNumber ? { display_phone_number: displayPhoneNumber } : {}),
                ...(verifiedName ? { verified_name: verifiedName } : {}),
                ...(tokenMasked ? { token_masked: tokenMasked } : {}),
                has_access_token: true,
                connection_type: 'meta_cloud_api',
                mode: detectedMode,
                autonomous_ai_enabled: autonomousAiEnabled,
                updated_at: new Date().toISOString(),
              },
              last_synced: new Date().toISOString(),
            },
            { onConflict: 'user_id, channel_key' }
          );
          if (waChErr) throw waChErr;
        }

        return NextResponse.json({
          success: true,
          connected: true,
          channelKey,
          encryptedAtRest: true,
          metadata: sanitizeChannelMetadata(accountMeta),
        });
      }

      const encrypted = CredentialEncryption.encrypt(strCreds);
      const { error: accUpsertErr } = await supabaseAdmin.from('connected_accounts').upsert(
        {
          organization_id: orgId,
          user_id: isValidUuid(userId) ? userId : orgId,
          provider: providerKey,
          status: 'connected',
          account_identifier:
            strCreds.phone_number_id?.trim() ||
            strCreds.twilio_phone?.trim() ||
            strCreds.domain?.trim() ||
            channelKey,
          account_name: `${channelKey} (${safeMetadata.phone_number_id || safeMetadata.twilio_phone || 'Configured'})`,
          encrypted_credentials: encrypted,
          metadata: {
            ...safeMetadata,
            encryptedVault: true,
            connectedAt: new Date().toISOString(),
          },
        },
        { onConflict: 'organization_id,provider' }
      );
      if (accUpsertErr) throw accUpsertErr;

      if (isValidUuid(userId) && orgId === INTERNAL_PLATFORM_ORG_ID) {
        const { error: chUpsertErr } = await supabaseAdmin.from('connected_channels').upsert(
          {
            user_id: userId,
            organization_id: orgId,
            channel_key: channelKey,
            is_connected: true,
            credentials: {
              ...safeMetadata,
              has_credentials: true,
              updated_at: new Date().toISOString(),
            },
            last_synced: new Date().toISOString(),
          },
          { onConflict: 'user_id, channel_key' }
        );
        if (chUpsertErr) throw chUpsertErr;
      }
    }

    return NextResponse.json({
      success: true,
      connected: !disconnect,
      channelKey,
      encryptedAtRest: true,
      metadata: safeMetadata,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to store channel credentials');
  }
}
