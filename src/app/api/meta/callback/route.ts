import { NextRequest, NextResponse } from 'next/server';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid, resolveValidOrganizationId } from '@/lib/crm/organizationHelper';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { OAuthStateManager } from '@/lib/security/oauthState';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  getWhatsAppGraphVersion,
  maskSecretToken,
  WhatsAppCloudProvider,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import {
  assertNoDevMetaTokenInProduction,
  INTERNAL_PLATFORM_ORG_ID,
  recordMetaCredentialAudit,
  subscribeMetaPageToApp,
} from '@/lib/meta/credentialLifecycle';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import {
  encryptMessengerPageSelection,
  MESSENGER_PAGE_SELECTION_COOKIE,
  type PendingMessengerPageChoice,
} from '@/lib/meta/messengerPageSelection';
import {
  encryptWhatsappWabaSelection,
  WHATSAPP_WABA_SELECTION_COOKIE,
  type PendingWhatsappWabaChoice,
} from '@/lib/meta/whatsappWabaSelection';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const rawState = searchParams.get('state') || '';

  const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const redirectUri = `${appUrl}/api/meta/callback`;
  const cookieName = rawState ? OAuthStateManager.getCookieName('meta', rawState) : '';

  const clearCookieAndRedirect = (destUrl: string) => {
    const res = NextResponse.redirect(destUrl);
    if (cookieName) {
      res.cookies.delete(cookieName);
    }
    return res;
  };

  if (error) {
    console.error('Meta OAuth error:', searchParams.get('error_description'));
    return clearCookieAndRedirect(`${appUrl}/dashboard?error=meta_auth_failed`);
  }

  if (!code || !rawState) {
    return clearCookieAndRedirect(`${appUrl}/dashboard?error=invalid_request`);
  }

  // 1. Authenticate active staff session
  const auth = await authenticateStaffRequest(request);
  if (!auth.authenticated) {
    return clearCookieAndRedirect(`${appUrl}/login?error=oauth_session_required`);
  }

  // 2. Cryptographically verify HMAC signature, session binding cookie, and single-use DB consumption
  const sessionBindingSecret = cookieName ? request.cookies.get(cookieName)?.value : undefined;
  let verifiedState;
  try {
    verifiedState = await OAuthStateManager.verifyAndConsumeState({
      stateParam: rawState,
      expectedProvider: 'meta',
      sessionBindingSecret,
      expectedRedirectUri: redirectUri,
    });
  } catch (stateErr: any) {
    console.error('[Meta OAuth State Violation]:', stateErr?.message);
    return clearCookieAndRedirect(`${appUrl}/dashboard?error=oauth_security_violation`);
  }

  const returnTo = verifiedState.metadata?.returnTo;
  const metaChannel = String(verifiedState.metadata?.channel || '').toLowerCase();
  const returnPath: '/admin' | '/setup/whatsapp' | '/setup/instagram' | '/dashboard' =
    returnTo === 'admin'
      ? '/admin'
      : returnTo === 'setup'
        ? metaChannel === 'whatsapp'
          ? '/setup/whatsapp'
          : '/setup/instagram'
        : '/dashboard';

  // 3. Verify authenticated caller owns the state (or is platform admin for admin support flow)
  const initiatedBy = verifiedState.metadata?.initiatedByUserId || verifiedState.userId;
  if (returnTo === 'admin') {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', auth.session.user.id)
      .maybeSingle();

    if (!profile || (profile.role !== 'admin' && profile.role !== 'super_admin')) {
      return clearCookieAndRedirect(`${appUrl}/dashboard?error=forbidden`);
    }
  } else if (initiatedBy !== auth.session.user.id) {
    return clearCookieAndRedirect(`${appUrl}/dashboard?error=oauth_user_mismatch`);
  }

  const userId = verifiedState.userId;
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;

  if (!appId || !appSecret) {
    console.error('Meta App credentials not configured.');
    return clearCookieAndRedirect(`${appUrl}${returnPath}?error=config_missing`);
  }

  try {
    assertNoDevMetaTokenInProduction();
    const graphVer = getWhatsAppGraphVersion();

    // 4. Exchange code for short-lived access token
    const tokenRes = await fetch(
      `https://graph.facebook.com/${graphVer}/oauth/access_token?client_id=${encodeURIComponent(appId)}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${encodeURIComponent(appSecret)}&code=${encodeURIComponent(code)}`
    );
    const tokenData = await tokenRes.json();

    if (tokenData.error) {
      throw new Error(tokenData.error.message);
    }

    const shortLivedToken = tokenData.access_token;

    // 5. Exchange for long-lived access token
    const longLivedRes = await fetch(
      `https://graph.facebook.com/${graphVer}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(shortLivedToken)}`
    );
    const longLivedData = await longLivedRes.json();

    const accessToken = longLivedData.access_token || shortLivedToken;
    const requestedChannel = String(verifiedState.metadata?.channel || '').toLowerCase();
    const settingsReturn = returnPath === '/dashboard' ? '/dashboard?section=settings' : returnPath;
    const settingsJoin = settingsReturn.includes('?') ? '&' : '?';

    if (requestedChannel === 'catalog') {
      const resolvedOrgId =
        verifiedState.organizationId ||
        (isValidUuid(userId) ? (await resolveValidOrganizationId(userId)) || userId : userId);
      const tokenExpiresAt = longLivedData?.expires_in
        ? new Date(Date.now() + Number(longLivedData.expires_in) * 1000).toISOString()
        : null;
      await MetaCatalogService.connectWithToken({
        organizationId: resolvedOrgId,
        actorUserId: auth.session.user.id,
        accessToken,
        tokenExpiresAt,
      });
      return clearCookieAndRedirect(`${appUrl}${settingsReturn}${settingsJoin}connected=catalog`);
    }

    // 6. Fetch user's pages and connected Instagram Business / WhatsApp accounts using Bearer auth
    const pagesRes = await fetch(
      `https://graph.facebook.com/${graphVer}/me/accounts?fields=id,name,category,access_token,tasks,instagram_business_account{id,username}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const pagesData = await pagesRes.json();

    let igAccountId: string | null = null;
    let igPageId: string | null = null;
    let igPageName: string | null = null;
    let igUsername: string | null = null;
    let igPageToken: string = accessToken;
    let waPhoneNumberId: string | null = null;
    let waWabaId: string | null = null;
    let waDisplayPhone: string | null = null;

    const candidateMessengerPages: PendingMessengerPageChoice[] = Array.isArray(pagesData?.data)
      ? pagesData.data
          .filter((p: any) => p?.id && p?.access_token)
          .map((p: any) => ({
            pageId: String(p.id),
            pageName: String(p.name || `Page ${p.id}`),
            category: typeof p.category === 'string' ? p.category : null,
            hasInstagram: Boolean(p.instagram_business_account?.id),
            tasks: Array.isArray(p.tasks) ? p.tasks.map((t: unknown) => String(t)) : [],
            pageAccessToken: String(p.access_token),
          }))
      : [];

    const redirectWithMessengerSelection = (resolvedOrgId: string) => {
      const destSuffix = candidateMessengerPages.length === 0 ? '&messengerPages=0' : '';
      const res = clearCookieAndRedirect(
        `${appUrl}${settingsReturn}${settingsJoin}selectMessengerPage=1${destSuffix}`
      );
      if (candidateMessengerPages.length > 0) {
        const encryptedChoices = encryptMessengerPageSelection({
          userId: auth.session.user.id,
          organizationId: resolvedOrgId,
          pages: candidateMessengerPages,
        });
        res.cookies.set(MESSENGER_PAGE_SELECTION_COOKIE, encryptedChoices, {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/api/integrations/messenger',
          maxAge: 600,
        });
      }
      return res;
    };

    if (requestedChannel === 'messenger') {
      const resolvedOrgId =
        verifiedState.organizationId ||
        (isValidUuid(userId) ? (await resolveValidOrganizationId(userId)) || userId : userId);
      return redirectWithMessengerSelection(resolvedOrgId);
    }

    if (pagesData.data && pagesData.data.length > 0) {
      const igPage = pagesData.data.find((p: any) => p.instagram_business_account);
      if (igPage) {
        igAccountId = igPage.instagram_business_account.id;
        igUsername = igPage.instagram_business_account.username || null;
        igPageId = igPage.id || null;
        igPageName = igPage.name || null;
        igPageToken = igPage.access_token || accessToken;
      }
    }

    // Fetch businesses for WhatsApp (and Unified Login Instagram assets if no Facebook Page was returned)
    const businessesRes = await fetch(
      `https://graph.facebook.com/${graphVer}/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{display_phone_number,id,verified_name}},owned_instagram_accounts{id,username}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const businessesData = await businessesRes.json();

    const candidateWabaChoices: PendingWhatsappWabaChoice[] = [];
    if (businessesData.data) {
      for (const business of businessesData.data) {
        const wabas = Array.isArray(business.owned_whatsapp_business_accounts?.data)
          ? business.owned_whatsapp_business_accounts.data
          : [];
        for (const waba of wabas) {
          const phones = Array.isArray(waba?.phone_numbers?.data) ? waba.phone_numbers.data : [];
          for (const phone of phones) {
            if (waba?.id && phone?.id) {
              candidateWabaChoices.push({
                wabaId: String(waba.id),
                wabaName: String(waba.name || `WABA ${waba.id}`),
                phoneNumberId: String(phone.id),
                displayPhoneNumber: phone.display_phone_number ? String(phone.display_phone_number) : null,
                verifiedName: phone.verified_name ? String(phone.verified_name) : null,
                businessId: business?.id ? String(business.id) : null,
                businessName: business?.name ? String(business.name) : null,
                accessToken,
              });
            }
          }
        }
        if (!igAccountId && business.owned_instagram_accounts?.data?.[0]) {
          igAccountId = business.owned_instagram_accounts.data[0].id;
          igUsername = business.owned_instagram_accounts.data[0].username || null;
        }
      }
    }

    // Least-privilege WhatsApp tokens omit `business_management`, so `/me/businesses` is empty.
    // Discover the specific WABAs authorized on the token via `debug_token` `granular_scopes`.
    if (candidateWabaChoices.length === 0 && (requestedChannel === 'whatsapp' || returnTo === 'setup')) {
      try {
        const debugRes = await fetch(
          `https://graph.facebook.com/${graphVer}/debug_token?input_token=${encodeURIComponent(accessToken)}`,
          { headers: { Authorization: `Bearer ${appId}|${appSecret}` } }
        );
        const debugData = await debugRes.json();
        const scopes = Array.isArray(debugData?.data?.granular_scopes)
          ? debugData.data.granular_scopes
          : [];
        const waTargetIds = Array.from(
          new Set<string>(
            scopes
              .filter(
                (s: any) =>
                  (s?.scope === 'whatsapp_business_management' || s?.scope === 'whatsapp_business_messaging') &&
                  Array.isArray(s.target_ids)
              )
              .flatMap((s: any) => s.target_ids.map((id: unknown) => String(id).trim()))
              .filter((id: string) => /^\d{5,32}$/.test(id))
          )
        ).slice(0, 8);

        for (const targetWabaId of waTargetIds) {
          const wabaRes = await fetch(
            `https://graph.facebook.com/${graphVer}/${encodeURIComponent(targetWabaId)}?fields=id,name,phone_numbers{display_phone_number,id,verified_name}`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (!wabaRes.ok) continue;
          const wabaJson = await wabaRes.json();
          const phones = Array.isArray(wabaJson?.phone_numbers?.data) ? wabaJson.phone_numbers.data : [];
          for (const phone of phones) {
            if (wabaJson?.id && phone?.id) {
              candidateWabaChoices.push({
                wabaId: String(wabaJson.id),
                wabaName: String(wabaJson.name || `WABA ${wabaJson.id}`),
                phoneNumberId: String(phone.id),
                displayPhoneNumber: phone.display_phone_number ? String(phone.display_phone_number) : null,
                verifiedName: phone.verified_name ? String(phone.verified_name) : null,
                businessId: null,
                businessName: null,
                accessToken,
              });
            }
          }
        }
      } catch (waDbgErr) {
        console.warn('[MetaCallback] WhatsApp granular_scopes WABA discovery warning:', waDbgErr);
      }
    }

    if (
      requestedChannel === 'whatsapp' ||
      (candidateWabaChoices.length > 1 && requestedChannel !== 'instagram' && requestedChannel !== 'catalog')
    ) {
      const resolvedOrgId =
        verifiedState.organizationId ||
        (isValidUuid(userId) ? (await resolveValidOrganizationId(userId)) || userId : userId);
      const destBase =
        returnPath === '/admin'
          ? '/admin'
          : returnTo === 'setup'
            ? '/setup/whatsapp'
            : '/setup/whatsapp';
      const destJoin = destBase.includes('?') ? '&' : '?';
      const emptySuffix = candidateWabaChoices.length === 0 ? '&wabaChoices=0' : '';
      const res = clearCookieAndRedirect(
        `${appUrl}${destBase}${destJoin}selectWhatsApp=1${emptySuffix}`
      );
      if (candidateWabaChoices.length > 0) {
        const encryptedChoices = encryptWhatsappWabaSelection({
          userId: auth.session.user.id,
          organizationId: resolvedOrgId,
          wabas: candidateWabaChoices,
        });
        res.cookies.set(WHATSAPP_WABA_SELECTION_COOKIE, encryptedChoices, {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/api/integrations/whatsapp',
          maxAge: 600,
        });
      }
      return res;
    }

    if (candidateWabaChoices.length === 1 && requestedChannel !== 'instagram' && requestedChannel !== 'catalog') {
      waWabaId = candidateWabaChoices[0].wabaId;
      waPhoneNumberId = candidateWabaChoices[0].phoneNumberId;
      waDisplayPhone = candidateWabaChoices[0].displayPhoneNumber || null;
    }

    // Unified Login SUAT discovery: first inspect `/me/assigned_instagram_accounts`, then fallback to `debug_token`
    if (!igAccountId) {
      try {
        const assignedIgRes = await fetch(
          `https://graph.facebook.com/${graphVer}/me/assigned_instagram_accounts?fields=id,username,name`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (assignedIgRes.ok) {
          const assignedIgData = await assignedIgRes.json();
          const firstAssigned = Array.isArray(assignedIgData?.data) ? assignedIgData.data[0] : null;
          if (firstAssigned?.id) {
            igAccountId = String(firstAssigned.id);
            igUsername = firstAssigned.username ? String(firstAssigned.username) : igUsername;
          }
        }
      } catch (assignedErr) {
        console.warn('[MetaCallback] Unified assigned_instagram_accounts discovery warning:', assignedErr);
      }
    }

    // Unified Login SUAT discovery via debug_token granular_scopes when no Page was returned
    if (!igAccountId) {
      try {
        const debugRes = await fetch(
          `https://graph.facebook.com/${graphVer}/debug_token?input_token=${encodeURIComponent(accessToken)}`,
          { headers: { Authorization: `Bearer ${appId}|${appSecret}` } }
        );
        const debugData = await debugRes.json();
        const scopes = Array.isArray(debugData?.data?.granular_scopes)
          ? debugData.data.granular_scopes
          : [];
        const igScope = scopes.find(
          (s: any) =>
            typeof s?.scope === 'string' &&
            s.scope.startsWith('instagram_') &&
            Array.isArray(s.target_ids) &&
            s.target_ids.length > 0
        );
        const candidateId = igScope?.target_ids?.[0];
        if (candidateId) {
          igAccountId = String(candidateId);
          try {
            const profileRes = await fetch(
              `https://graph.facebook.com/${graphVer}/${encodeURIComponent(igAccountId)}?fields=id,username,name,instagram_business_account{id,username}`,
              { headers: { Authorization: `Bearer ${accessToken}` } }
            );
            const profileJson = await profileRes.json();
            if (profileJson?.instagram_business_account?.id) {
              igPageId = igAccountId;
              igAccountId = String(profileJson.instagram_business_account.id);
              igUsername = profileJson.instagram_business_account.username || igUsername;
            } else if (profileJson?.username) {
              igUsername = String(profileJson.username);
            }
          } catch {
            // Keep candidateId as igAccountId
          }
        }
      } catch (dbgErr) {
        console.warn('[MetaCallback] Unified debug_token discovery warning:', dbgErr);
      }
    }

    // 7. Save to database (connected_accounts; legacy connected_channels strictly for internal platform support)
    if (igAccountId) {
      const resolvedOrgId =
        verifiedState.organizationId ||
        (isValidUuid(userId) ? (await resolveValidOrganizationId(userId)) || userId : userId);

      const igTokenMasked = maskSecretToken(igPageToken);
      if (resolvedOrgId === INTERNAL_PLATFORM_ORG_ID) {
        await supabaseAdmin.from('connected_channels').upsert(
          {
            user_id: userId,
            organization_id: resolvedOrgId,
            channel_key: 'Instagram',
            is_connected: true,
            credentials: {
              ...(igTokenMasked ? { token_masked: igTokenMasked } : {}),
              has_access_token: true,
              encrypted_vault: true,
              ig_account_id: igAccountId,
              page_id: igPageId,
              page_name: igPageName,
              username: igUsername,
              updated_at: new Date().toISOString(),
            },
            last_synced: new Date().toISOString(),
          },
          { onConflict: 'user_id, channel_key' }
        );
      }

      try {
        const encrypted = CredentialEncryption.encrypt({
          pageAccessToken: igPageToken,
          pageId: igPageId,
          igAccountId,
        });
        await supabaseAdmin.from('connected_accounts').upsert(
          {
            organization_id: resolvedOrgId,
            user_id: userId,
            provider: 'instagram',
            status: 'connected',
            account_identifier: igAccountId,
            account_name: igUsername ? `@${igUsername}` : igPageName || `Instagram @${igAccountId}`,
            encrypted_credentials: encrypted,
            metadata: {
              pageId: igPageId,
              igAccountId,
              username: igUsername,
              connectedAt: new Date().toISOString(),
            },
          },
          { onConflict: 'organization_id,provider' }
        );
        await recordMetaCredentialAudit({
          organizationId: resolvedOrgId,
          actorUserId: auth.session.user.id,
          provider: 'instagram',
          action: 'meta_credential_connected',
          accountIdentifier: igAccountId,
          tokenMask: igTokenMasked,
          tier: resolvedOrgId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
        });
        if (igPageId && (igPageToken || accessToken)) {
          const igPageSub = await subscribeMetaPageToApp({
            pageId: igPageId,
            pageAccessToken: igPageToken || accessToken,
          });
          if (!igPageSub.subscribed) {
            console.warn('[MetaCallback] Instagram page webhook subscription warning:', igPageSub.error);
          }
        }
      } catch (accErr) {
        console.warn('[MetaCallback] connected_accounts sync warning:', accErr);
      }
    }

    if (waPhoneNumberId) {
      if (waWabaId) {
        await WhatsAppCloudProvider.subscribeWabaToApp(waWabaId, accessToken);
      }
      const resolvedOrgId =
        verifiedState.organizationId ||
        (isValidUuid(userId) ? (await resolveValidOrganizationId(userId)) || userId : userId);
      const tokenMasked = maskSecretToken(accessToken);

      try {
        const encryptedWa = CredentialEncryption.encrypt({
          phone_number_id: waPhoneNumberId,
          access_token: accessToken,
          ...(waWabaId ? { waba_id: waWabaId } : {}),
        });
        await supabaseAdmin.from('connected_accounts').upsert(
          {
            organization_id: resolvedOrgId,
            user_id: userId,
            provider: 'whatsapp',
            status: 'connected',
            account_identifier: waPhoneNumberId,
            account_name: waDisplayPhone ? `WhatsApp ${waDisplayPhone}` : `WhatsApp (${waPhoneNumberId})`,
            encrypted_credentials: encryptedWa,
            metadata: {
              phone_number_id: waPhoneNumberId,
              ...(waWabaId ? { waba_id: waWabaId } : {}),
              display_phone_number: waDisplayPhone,
              token_masked: tokenMasked,
              has_access_token: true,
              mode: 'production',
              autonomous_ai_enabled: false,
              encryptedVault: true,
              connectedAt: new Date().toISOString(),
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id,provider' }
        );
      } catch (waAccErr) {
        console.warn('[MetaCallback] WhatsApp connected_accounts sync warning:', waAccErr);
      }

      if (resolvedOrgId === INTERNAL_PLATFORM_ORG_ID) {
        await supabaseAdmin.from('connected_channels').upsert(
          {
            user_id: userId,
            organization_id: resolvedOrgId,
            channel_key: 'WhatsApp',
            is_connected: true,
            credentials: {
              phone_number_id: waPhoneNumberId,
              ...(waWabaId ? { waba_id: waWabaId } : {}),
              ...(waDisplayPhone ? { display_phone_number: waDisplayPhone } : {}),
              ...(tokenMasked ? { token_masked: tokenMasked } : {}),
              has_access_token: true,
              connection_type: 'meta_cloud_api',
              mode: 'production',
              autonomous_ai_enabled: false,
            },
            last_synced: new Date().toISOString(),
          },
          { onConflict: 'user_id, channel_key' }
        );
      }
    }

    if (candidateMessengerPages.length > 0 && requestedChannel !== 'instagram' && requestedChannel !== 'whatsapp') {
      const resolvedOrgId =
        verifiedState.organizationId ||
        (isValidUuid(userId) ? (await resolveValidOrganizationId(userId)) || userId : userId);
      return redirectWithMessengerSelection(resolvedOrgId);
    }

    return clearCookieAndRedirect(`${appUrl}${settingsReturn}${settingsJoin}connected=meta`);
  } catch (err: any) {
    console.error('Meta callback error:', err);
    const errReturn = returnPath === '/dashboard' ? '/dashboard?section=settings&error=meta_callback_failed' : `${returnPath}?error=meta_callback_failed`;
    return clearCookieAndRedirect(`${appUrl}${errReturn}`);
  }
}
