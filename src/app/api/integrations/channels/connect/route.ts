import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid, resolveValidOrganizationId } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const ChannelConnectSchema = z
  .object({
    channelKey: z.enum(['WhatsApp', 'SMS', 'Reviews', 'Web']),
    credentials: z.record(z.string(), z.string().max(1000)),
    disconnect: z.boolean().optional().default(false),
  })
  .strict();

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
    const userId = auth.session.user.id;
    const orgId =
      (await resolveValidOrganizationId(userId, auth.session.organizationId)) ||
      auth.session.organizationId ||
      userId;

    if (channelKey === 'WhatsApp' && !disconnect) {
      if (!credentials.phone_number_id?.trim() || !credentials.access_token?.trim()) {
        return apiErrorResponse(422, 'MISSING_WHATSAPP_CREDS', 'Both WhatsApp Phone Number ID and Permanent Access Token are required.');
      }
      if (credentials.phone_number_id.includes('embedded_flow')) {
        return apiErrorResponse(422, 'INVALID_PHONE_ID', 'Please enter a valid Meta Phone Number ID.');
      }
    }

    const providerKey = channelKey.toLowerCase();
    const safeMetadata: Record<string, string> = {};
    if (credentials.phone_number_id) safeMetadata.phone_number_id = credentials.phone_number_id.trim();
    if (credentials.twilio_phone) safeMetadata.twilio_phone = credentials.twilio_phone.trim();
    if (credentials.waba_id) safeMetadata.waba_id = credentials.waba_id.trim();
    if (credentials.domain) safeMetadata.domain = credentials.domain.trim();

    if (isSupabaseAdminConfigured && isValidUuid(orgId)) {
      if (disconnect) {
        await supabaseAdmin
          .from('connected_accounts')
          .update({ status: 'disconnected', updated_at: new Date().toISOString() })
          .eq('organization_id', orgId)
          .eq('provider', providerKey);

        if (isValidUuid(userId)) {
          await supabaseAdmin
            .from('connected_channels')
            .upsert(
              {
                user_id: userId,
                channel_key: channelKey,
                is_connected: false,
                credentials: {},
                last_synced: new Date().toISOString(),
              },
              { onConflict: 'user_id, channel_key' }
            );
        }

        return NextResponse.json({ success: true, connected: false, channelKey });
      }

      const encrypted = CredentialEncryption.encrypt(credentials);
      await supabaseAdmin.from('connected_accounts').upsert(
        {
          organization_id: orgId,
          user_id: isValidUuid(userId) ? userId : orgId,
          provider: providerKey,
          status: 'connected',
          account_identifier:
            credentials.phone_number_id?.trim() ||
            credentials.twilio_phone?.trim() ||
            credentials.domain?.trim() ||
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

      if (isValidUuid(userId)) {
        await supabaseAdmin.from('connected_channels').upsert(
          {
            user_id: userId,
            channel_key: channelKey,
            is_connected: true,
            credentials: {
              ...safeMetadata,
              ...(credentials.access_token ? { access_token: credentials.access_token.trim() } : {}),
              updated_at: new Date().toISOString(),
            },
            last_synced: new Date().toISOString(),
          },
          { onConflict: 'user_id, channel_key' }
        );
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
