import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import {
  maskSecretToken,
  WhatsAppCloudProvider,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import {
  assertNoDevMetaTokenInProduction,
  INTERNAL_PLATFORM_ORG_ID,
  recordMetaCredentialAudit,
} from '@/lib/meta/credentialLifecycle';
import { decryptScopedSelection, encryptScopedSelection } from './selectionCookie';

export const WHATSAPP_WABA_SELECTION_COOKIE = 'sf_whatsapp_waba_choices';

export interface PendingWhatsappWabaChoice {
  wabaId: string;
  wabaName: string;
  phoneNumberId: string;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  businessId?: string | null;
  businessName?: string | null;
  accessToken: string;
}

export interface SanitizedWhatsappWabaChoice {
  wabaId: string;
  wabaName: string;
  phoneNumberId: string;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  businessId?: string | null;
  businessName?: string | null;
}

export function sanitizeWhatsappWabaChoice(choice: PendingWhatsappWabaChoice): SanitizedWhatsappWabaChoice {
  return {
    wabaId: choice.wabaId,
    wabaName: choice.wabaName,
    phoneNumberId: choice.phoneNumberId,
    displayPhoneNumber: choice.displayPhoneNumber ?? null,
    verifiedName: choice.verifiedName ?? null,
    businessId: choice.businessId ?? null,
    businessName: choice.businessName ?? null,
  };
}

export function encryptWhatsappWabaSelection(params: {
  userId: string;
  organizationId: string;
  wabas: PendingWhatsappWabaChoice[];
}): string {
  return encryptScopedSelection({
    userId: params.userId,
    organizationId: params.organizationId,
    items: params.wabas,
    maxItems: 12,
  });
}

export function decryptWhatsappWabaSelection(
  rawCookie: string | undefined,
  expected: { userId: string; organizationId: string }
): PendingWhatsappWabaChoice[] | null {
  return decryptScopedSelection<PendingWhatsappWabaChoice>(
    rawCookie,
    expected,
    (w) => Boolean(w?.wabaId && w?.phoneNumberId && w?.accessToken)
  );
}

/**
 * Persists a workspace administrator's explicitly selected WhatsApp Business Account and
 * phone number under encrypted tenant-isolated credentials, and subscribes the WABA webhook.
 */
export async function saveWhatsappWabaConnection(params: {
  organizationId: string;
  userId: string;
  actorUserId: string;
  choice: PendingWhatsappWabaChoice;
}): Promise<{
  wabaId: string;
  wabaName: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  wabaSubscribed: boolean;
}> {
  assertNoDevMetaTokenInProduction();
  const { organizationId, userId, actorUserId, choice } = params;
  const nowIso = new Date().toISOString();
  const tokenMasked = maskSecretToken(choice.accessToken);
  const displayPhone = choice.displayPhoneNumber || null;
  const accountLabel = displayPhone
    ? `${choice.wabaName} (${displayPhone})`
    : `${choice.wabaName} (${choice.phoneNumberId})`;

  const wabaSubscribed = await WhatsAppCloudProvider.subscribeWabaToApp(
    choice.wabaId,
    choice.accessToken
  );

  if (isSupabaseAdminConfigured) {
    const encryptedWa = CredentialEncryption.encrypt({
      phone_number_id: choice.phoneNumberId,
      access_token: choice.accessToken,
      waba_id: choice.wabaId,
    });

    const { error: accErr } = await supabaseAdmin.from('connected_accounts').upsert(
      {
        organization_id: organizationId,
        user_id: userId,
        provider: 'whatsapp',
        status: 'connected',
        account_identifier: choice.phoneNumberId,
        account_name: accountLabel,
        encrypted_credentials: encryptedWa,
        metadata: {
          phone_number_id: choice.phoneNumberId,
          waba_id: choice.wabaId,
          waba_name: choice.wabaName,
          display_phone_number: displayPhone,
          verified_name: choice.verifiedName || null,
          business_id: choice.businessId || null,
          business_name: choice.businessName || null,
          waba_subscribed: wabaSubscribed,
          token_masked: tokenMasked,
          has_access_token: true,
          mode: 'production',
          autonomous_ai_enabled: false,
          encryptedVault: true,
          connectedAt: nowIso,
        },
        updated_at: nowIso,
      },
      { onConflict: 'organization_id,provider' }
    );

    if (accErr) {
      throw new Error('Failed to store encrypted WhatsApp Business credentials');
    }

    if (organizationId === INTERNAL_PLATFORM_ORG_ID) {
      await supabaseAdmin.from('connected_channels').upsert(
        {
          user_id: userId,
          organization_id: organizationId,
          channel_key: 'WhatsApp',
        is_connected: true,
        credentials: {
          phone_number_id: choice.phoneNumberId,
          waba_id: choice.wabaId,
          waba_name: choice.wabaName,
          ...(displayPhone ? { display_phone_number: displayPhone } : {}),
          ...(tokenMasked ? { token_masked: tokenMasked } : {}),
          has_access_token: true,
          waba_subscribed: wabaSubscribed,
          connection_type: 'meta_cloud_api',
          mode: 'production',
          autonomous_ai_enabled: false,
        },
        last_synced: nowIso,
      },
      { onConflict: 'user_id, channel_key' }
    );
    }
  }

  await recordMetaCredentialAudit({
    organizationId,
    actorUserId,
    provider: 'whatsapp',
    action: 'meta_credential_connected',
    accountIdentifier: choice.phoneNumberId,
    tokenMask: tokenMasked,
    tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
  });

  return {
    wabaId: choice.wabaId,
    wabaName: choice.wabaName,
    phoneNumberId: choice.phoneNumberId,
    displayPhoneNumber: displayPhone,
    wabaSubscribed,
  };
}
