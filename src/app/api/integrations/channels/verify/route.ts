import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';
import {
  WhatsAppCloudProvider,
  getWhatsAppGraphVersion,
  maskSecretToken,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { IntegrationHealthService } from '@/lib/integrations/healthService';

const ChannelQuerySchema = z.enum(['WhatsApp', 'Instagram', 'Messenger', 'Web', 'SMS', 'Email', 'Reviews']);

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { searchParams } = new URL(req.url);
    const parsedChannel = ChannelQuerySchema.safeParse((searchParams.get('channel') || 'WhatsApp').trim());
    if (!parsedChannel.success) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', 'Unsupported channel parameter');
    }
    const channel = parsedChannel.data;
    const userId = auth.session.user.id;
    const orgId =
      (await lookupExistingOrganizationId(userId, auth.session.organizationId)) ||
      auth.session.organizationId ||
      userId;

    const probe = searchParams.get('probe') === 'true';
    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
    const webhookUrl =
      channel === 'WhatsApp'
        ? `${appUrl}/api/whatsapp/webhook`
        : channel === 'Instagram'
          ? `${appUrl}/api/integrations/instagram/webhook`
          : channel === 'Messenger'
            ? `${appUrl}/api/integrations/facebook/webhook`
            : channel === 'Email'
              ? null
              : `${appUrl}/api/chat`;

    const webhookSecretConfigured =
      channel === 'WhatsApp'
        ? Boolean(process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET)
        : channel === 'Instagram' || channel === 'Messenger'
          ? Boolean(process.env.META_APP_SECRET)
          : channel === 'Email'
            ? Boolean(process.env.RESEND_WEBHOOK_SECRET)
            : true;

    if (channel === 'WhatsApp') {
      const envCreds = WhatsAppCloudProvider.getEnvCredentials();
      const snapshot = await WhatsAppCloudProvider.inspectHealth({
        organizationId: isValidUuid(orgId) ? orgId : null,
        userId: isValidUuid(userId) ? userId : null,
      });

      let vaultEncrypted = false;
      if (isSupabaseAdminConfigured && isValidUuid(orgId)) {
        const { data: acc } = await supabaseAdmin
          .from('connected_accounts')
          .select('encrypted_credentials')
          .eq('organization_id', orgId)
          .eq('provider', 'whatsapp')
          .maybeSingle();
        vaultEncrypted = Boolean(
          typeof acc?.encrypted_credentials === 'string' &&
            acc.encrypted_credentials.startsWith('enc:v1:')
        );
      }

      const verifyTokenConfigured = Boolean(envCreds.verifyToken);
      const healthy = Boolean(
        snapshot.connected &&
          webhookSecretConfigured &&
          verifyTokenConfigured &&
          snapshot.graphReachable !== false &&
          snapshot.tokenValid !== false
      );

      return NextResponse.json({
        success: true,
        channel,
        connected: snapshot.connected,
        vaultEncrypted,
        webhookSecretConfigured,
        verifyTokenConfigured,
        webhookUrl,
        identifier: snapshot.phoneNumberId,
        graphReachable: snapshot.graphReachable,
        healthy,
        whatsapp: {
          ...snapshot,
          testRecipientMasked: envCreds.testRecipient ? maskSecretToken(envCreds.testRecipient) : null,
          testRecipientConfigured: Boolean(envCreds.testRecipient),
        },
      });
    }

    if (channel === 'Email') {
      const report = await IntegrationHealthService.getWorkspaceHealth({
        organizationId: isValidUuid(orgId) ? orgId : null,
        userId: isValidUuid(userId) ? userId : null,
        probe,
      });
      const emailItem = report.integrations.find((item) => item.key === 'business_email');
      return NextResponse.json({
        success: true,
        channel,
        connected: emailItem ? emailItem.dimensions.accountConnection !== 'not_connected' : false,
        status: emailItem?.status || 'unavailable',
        detail: emailItem?.detail || 'Business email status unavailable',
        dimensions: emailItem?.dimensions || null,
        webhookSecretConfigured,
        healthy: emailItem?.status === 'verified' || emailItem?.status === 'configured_unverified',
      });
    }

    let vaultEncrypted = false;
    let connected = false;
    let identifier: string | null = null;
    let graphReachable: boolean | null = null;

    if (isSupabaseAdminConfigured && isValidUuid(orgId)) {
      const { data: acc } = await supabaseAdmin
        .from('connected_accounts')
        .select('status, account_identifier, encrypted_credentials')
        .eq('organization_id', orgId)
        .eq('provider', channel.toLowerCase())
        .maybeSingle();

      if (acc && acc.status === 'connected') {
        connected = true;
        identifier = acc.account_identifier || null;
        if (typeof acc.encrypted_credentials === 'string' && acc.encrypted_credentials.startsWith('enc:v1:')) {
          try {
            const decrypted = CredentialEncryption.decrypt<Record<string, any>>(acc.encrypted_credentials);
            vaultEncrypted = Boolean(decrypted);
            const metaToken = decrypted?.pageAccessToken || decrypted?.accessToken;
            if (probe && (channel === 'Instagram' || channel === 'Messenger') && typeof metaToken === 'string' && metaToken) {
              const version = getWhatsAppGraphVersion();
              const graphRes = await fetch(
                `https://graph.facebook.com/${version}/me?fields=id`,
                {
                  headers: { Authorization: `Bearer ${metaToken}` },
                  signal: AbortSignal.timeout(4000),
                }
              ).catch(() => null);
              graphReachable = Boolean(graphRes?.ok);
            }
          } catch {
            vaultEncrypted = false;
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      channel,
      connected,
      vaultEncrypted,
      webhookSecretConfigured,
      webhookUrl,
      identifier,
      graphReachable,
      healthy: connected && webhookSecretConfigured && graphReachable !== false,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to verify channel health');
  }
}
