import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { FacebookMessengerAdapter } from '@/lib/ingestion/adapters/facebookMessengerAdapter';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { maskSecretToken } from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import {
  INTERNAL_PLATFORM_ORG_ID,
  recordMetaCredentialAudit,
  subscribeMetaPageToApp,
} from '@/lib/meta/credentialLifecycle';

/**
 * Returns active Facebook Messenger Page connection status for the authenticated organization.
 */
export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId, user } = auth.session;
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ connected: false });
  }

  const { data: account } = await supabaseAdmin
    .from('connected_accounts')
    .select('account_identifier, account_name, metadata, status')
    .eq('organization_id', organizationId)
    .eq('provider', 'messenger')
    .eq('status', 'connected')
    .maybeSingle();

  if (account) {
    const pageId = (account.metadata?.pageId as string | undefined) || account.account_identifier;
    return NextResponse.json({
      connected: true,
      pageId,
      pageName: account.account_name || `Page ${pageId}`,
      accountName: account.account_name,
      ...(account.metadata?.pageEngagement ? { pageEngagement: account.metadata.pageEngagement } : {}),
    });
  }

  if (isValidUuid(user.id)) {
    const { data: channel } = await supabaseAdmin
      .from('connected_channels')
      .select('is_connected, credentials')
      .eq('user_id', user.id)
      .eq('channel_key', 'Messenger')
      .eq('is_connected', true)
      .maybeSingle();

    if (channel?.is_connected) {
      const creds = (channel.credentials || {}) as Record<string, any>;
      const pageId = creds.page_id || creds.pageId || 'connected';
      return NextResponse.json({
        connected: true,
        pageId,
        pageName: creds.page_name || creds.pageName || 'Facebook Messenger',
        accountName: creds.page_name || creds.pageName || 'Facebook Messenger',
        ...(creds.pageEngagement ? { pageEngagement: creds.pageEngagement } : {}),
      });
    }
  }

  return NextResponse.json({ connected: false });
}

/**
 * Connects a Facebook Page for Messenger automation in the authenticated workspace.
 * Encrypts the Page Access Token with AES-256-GCM and subscribes the Page to StarX Flow webhooks.
 */
export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const userId = auth.session.user.id;
  const entCheck = await enforceEntitlement({
    organizationId,
    userId,
    channel: 'messenger',
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entCheck.allowed) return entCheck.response;
  const body = await req.json().catch(() => ({}));
  const pageId = String(body?.pageId || '').trim();
  const pageAccessToken = String(body?.pageAccessToken || '').trim();
  const pageName = typeof body?.pageName === 'string' ? body.pageName.trim() : '';

  if (!pageId || !pageAccessToken) {
    return NextResponse.json(
      { error: 'pageId and pageAccessToken are required' },
      { status: 400 }
    );
  }

  const resolvedName = pageName || `Facebook Page ${pageId}`;
  const tokenMasked = maskSecretToken(pageAccessToken);

  if (isSupabaseAdminConfigured) {
    const encrypted = CredentialEncryption.encrypt({
      pageAccessToken,
      pageId,
    });

    const { error: accountErr } = await supabaseAdmin.from('connected_accounts').upsert(
      {
        organization_id: organizationId,
        user_id: isValidUuid(userId) ? userId : organizationId,
        provider: 'messenger',
        status: 'connected',
        account_identifier: pageId,
        account_name: resolvedName,
        encrypted_credentials: encrypted,
        scopes: ['pages_messaging', 'pages_manage_metadata', 'pages_show_list'],
        metadata: {
          pageId,
          token_masked: tokenMasked,
          has_access_token: true,
          connectedAt: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,provider' }
    );

    if (accountErr) {
      console.error('[MessengerConnect] connected_accounts persist failed:', accountErr);
      return NextResponse.json({ error: 'Failed to persist Messenger account credentials' }, { status: 500 });
    }

    if (isValidUuid(userId)) {
      const { error: channelErr } = await supabaseAdmin.from('connected_channels').upsert(
        {
          user_id: userId,
          channel_key: 'Messenger',
          is_connected: true,
          credentials: {
            page_id: pageId,
            page_name: resolvedName,
            configured: true,
          },
          last_synced: new Date().toISOString(),
        },
        { onConflict: 'user_id, channel_key' }
      );
      if (channelErr) {
        console.error('[MessengerConnect] connected_channels persist failed:', channelErr);
        return NextResponse.json({ error: 'Failed to persist Messenger channel state' }, { status: 500 });
      }
    }
  }

  FacebookMessengerAdapter.registerConnectedPage({
    organizationId,
    userId,
    pageId,
    pageAccessToken,
  });

  const pageSub = await subscribeMetaPageToApp({
    pageId,
    pageAccessToken,
  });

  await recordMetaCredentialAudit({
    organizationId,
    actorUserId: userId,
    provider: 'messenger',
    action: 'meta_credential_connected',
    accountIdentifier: pageId,
    tokenMask: tokenMasked,
    tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
    details: { pageId, pageSubscribed: pageSub.subscribed },
  });

  return NextResponse.json({
    success: true,
    pageId,
    pageName: resolvedName,
    pageSubscribed: pageSub.subscribed,
    status: 'connected',
  });
}
