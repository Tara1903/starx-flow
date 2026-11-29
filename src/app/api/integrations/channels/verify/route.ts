import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

const ChannelQuerySchema = z.enum(['WhatsApp', 'Instagram', 'Messenger', 'Web', 'SMS', 'Email', 'Reviews']);
const GraphPingSchema = z
  .object({
    id: z.string().min(1),
    verified_name: z.string().optional(),
  })
  .passthrough();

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

    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
    const webhookUrl =
      channel === 'WhatsApp'
        ? `${appUrl}/api/whatsapp/webhook`
        : channel === 'Instagram'
          ? `${appUrl}/api/integrations/instagram/webhook`
          : `${appUrl}/api/chat`;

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
            const token = decrypted?.access_token || decrypted?.pageAccessToken;
            if (channel === 'WhatsApp' && identifier && token && !String(token).includes('simulated')) {
              const ping = await fetch(
                `https://graph.facebook.com/v19.0/${encodeURIComponent(identifier)}?fields=id,verified_name&access_token=${encodeURIComponent(token)}`,
                { signal: AbortSignal.timeout(3000) }
              ).catch(() => null);
              if (ping && ping.ok) {
                const json = await ping.json().catch(() => null);
                const parsedPing = GraphPingSchema.safeParse(json);
                graphReachable = parsedPing.success;
              } else {
                graphReachable = false;
              }
            }
          } catch {
            vaultEncrypted = false;
          }
        }
      }
    }

    const webhookSecretConfigured =
      channel === 'WhatsApp'
        ? Boolean(process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET)
        : channel === 'Instagram'
          ? Boolean(process.env.META_APP_SECRET)
          : true;

    return NextResponse.json({
      success: true,
      channel,
      connected,
      vaultEncrypted,
      webhookSecretConfigured,
      webhookUrl,
      identifier,
      graphReachable,
      healthy: connected && webhookSecretConfigured,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to verify channel health');
  }
}
