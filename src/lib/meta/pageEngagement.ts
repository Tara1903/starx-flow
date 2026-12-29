import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { getWhatsAppGraphVersion, maskSecretToken } from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import {
  INTERNAL_PLATFORM_ORG_ID,
  recordMetaCredentialAudit,
  subscribeMetaPageToApp,
} from '@/lib/meta/credentialLifecycle';
import { FacebookMessengerAdapter } from '@/lib/ingestion/adapters/facebookMessengerAdapter';

export interface MetaPageEngagementPost {
  id: string;
  message: string;
  createdTime: string | null;
  permalinkUrl: string | null;
}

export interface MetaPageEngagementSummary {
  pageId: string;
  pageName: string | null;
  category: string | null;
  fanCount: number | null;
  followersCount: number | null;
  about: string | null;
  link: string | null;
  engagementReadable: boolean;
  recentPosts: MetaPageEngagementPost[];
  fetchedAt: string;
}

function isSimulatedPageToken(token: string): boolean {
  const lower = token.toLowerCase();
  return (
    lower.startsWith('fb_simulated') ||
    lower.startsWith('eaa_test') ||
    lower.startsWith('mock_') ||
    lower.includes('placeholder')
  );
}

/**
 * Fetches read-only Page profile metadata and recent Page posts (requires `pages_read_engagement` + `pages_show_list`).
 * Fails open with partial metadata if only basic Page tokens are available so Page connection itself never breaks.
 */
export async function fetchMetaPageEngagementSummary(
  pageId: string,
  pageAccessToken: string
): Promise<MetaPageEngagementSummary | null> {
  if (!pageId || !pageAccessToken || isSimulatedPageToken(pageAccessToken)) {
    return null;
  }

  const graphVer = getWhatsAppGraphVersion();
  const headers = { Authorization: `Bearer ${pageAccessToken}` };
  const nowIso = new Date().toISOString();

  try {
    const infoRes = await fetch(
      `https://graph.facebook.com/${graphVer}/${encodeURIComponent(pageId)}?fields=id,name,category,fan_count,followers_count,about,link`,
      { headers }
    );
    const infoData = await infoRes.json().catch(() => null);
    if (!infoRes.ok || !infoData || infoData.error) {
      return null;
    }

    let engagementReadable = typeof infoData.fan_count === 'number' || typeof infoData.followers_count === 'number';
    let recentPosts: MetaPageEngagementPost[] = [];

    const postsRes = await fetch(
      `https://graph.facebook.com/${graphVer}/${encodeURIComponent(pageId)}/posts?fields=id,message,created_time,permalink_url&limit=5`,
      { headers }
    ).catch(() => null);

    if (postsRes?.ok) {
      const postsData = await postsRes.json().catch(() => null);
      if (Array.isArray(postsData?.data)) {
        engagementReadable = true;
        recentPosts = postsData.data
          .filter((p: any) => p?.id)
          .slice(0, 5)
          .map((p: any) => ({
            id: String(p.id),
            message: typeof p.message === 'string' ? p.message.slice(0, 220) : '',
            createdTime: p.created_time || null,
            permalinkUrl: p.permalink_url || null,
          }));
      }
    }

    return {
      pageId: String(infoData.id || pageId),
      pageName: infoData.name || null,
      category: infoData.category || null,
      fanCount: typeof infoData.fan_count === 'number' ? infoData.fan_count : null,
      followersCount: typeof infoData.followers_count === 'number' ? infoData.followers_count : null,
      about: typeof infoData.about === 'string' ? infoData.about.slice(0, 300) : null,
      link: typeof infoData.link === 'string' ? infoData.link : null,
      engagementReadable,
      recentPosts,
      fetchedAt: nowIso,
    };
  } catch {
    return null;
  }
}

export async function saveMessengerPageConnection(params: {
  organizationId: string;
  userId: string;
  actorUserId: string;
  pageId: string;
  pageName?: string | null;
  pageAccessToken: string;
}): Promise<{
  pageId: string;
  pageName: string;
  pageSubscribed: boolean;
  subscriptionWarning: string | null;
  tokenMasked: string;
  pageEngagement: MetaPageEngagementSummary | null;
}> {
  const { organizationId, userId, actorUserId, pageId, pageAccessToken } = params;
  const pageEngagement = await fetchMetaPageEngagementSummary(pageId, pageAccessToken);
  const resolvedPageName = (params.pageName || pageEngagement?.pageName || `Facebook Page ${pageId}`).trim();
  const tokenMasked = maskSecretToken(pageAccessToken) || '****';
  const nowIso = new Date().toISOString();

  const encrypted = CredentialEncryption.encrypt({
    pageAccessToken,
    pageId,
  });

  if (isSupabaseAdminConfigured) {
    const { error: accErr } = await supabaseAdmin.from('connected_accounts').upsert(
      {
        organization_id: organizationId,
        user_id: userId,
        provider: 'messenger',
        status: 'connected',
        account_identifier: pageId,
        account_name: resolvedPageName,
        encrypted_credentials: encrypted,
        metadata: {
          pageId,
          pageName: resolvedPageName,
          token_masked: tokenMasked,
          has_access_token: true,
          connectedAt: nowIso,
          ...(pageEngagement ? { pageEngagement } : {}),
        },
        updated_at: nowIso,
      },
      { onConflict: 'organization_id,provider' }
    );

    if (accErr) {
      throw new Error('Failed to store encrypted Facebook Messenger credentials');
    }

    if (organizationId === INTERNAL_PLATFORM_ORG_ID) {
      await supabaseAdmin.from('connected_channels').upsert(
        {
          user_id: userId,
          organization_id: organizationId,
          channel_key: 'Messenger',
        is_connected: true,
        credentials: {
          pageId,
          pageName: resolvedPageName,
          token_masked: tokenMasked,
          has_access_token: true,
          ...(pageEngagement ? { pageEngagement } : {}),
        },
        last_synced: nowIso,
      },
      { onConflict: 'user_id, channel_key' }
    );
    }
  }

  const pageSub = await subscribeMetaPageToApp({
    pageId,
    pageAccessToken,
  });

  await recordMetaCredentialAudit({
    organizationId,
    actorUserId,
    provider: 'messenger',
    action: 'meta_credential_connected',
    accountIdentifier: pageId,
    tokenMask: tokenMasked,
    tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
  });

  FacebookMessengerAdapter.registerConnectedPage({
    organizationId,
    userId,
    pageId,
    pageAccessToken,
  });

  return {
    pageId,
    pageName: resolvedPageName,
    pageSubscribed: pageSub.subscribed,
    subscriptionWarning: pageSub.subscribed ? null : pageSub.error || 'Page webhook subscription pending review approval.',
    tokenMasked,
    pageEngagement,
  };
}
