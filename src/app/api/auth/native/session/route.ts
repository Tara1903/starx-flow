import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import {
  checkNativeRateLimit,
  NativeAuthError,
  sha256Hex,
  signNativeConsentToken,
  validateNativeAuthRequest,
  NATIVE_CONSENT_TTL_MS,
} from '@/lib/auth/nativeAuth';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
};

export async function GET(req: NextRequest) {
  try {
    const ipHash = sha256Hex(`native-session:${resolveTrustedClientIp(req)}`);
    const rl = await checkNativeRateLimit('native_oauth_session', ipHash, 60, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: 'Too many authorization checks. Please wait briefly.', code: 'RATE_LIMITED' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const sp = req.nextUrl.searchParams;
    const validated = validateNativeAuthRequest({
      clientId: sp.get('client_id') || '',
      redirectUri: sp.get('redirect_uri') || '',
      responseType: sp.get('response_type') || 'code',
      codeChallenge: sp.get('code_challenge') || '',
      codeChallengeMethod: sp.get('code_challenge_method') || '',
      state: sp.get('state') || '',
      provider: sp.get('provider'),
      deviceId: sp.get('device_id'),
      deviceLabel: sp.get('device_label'),
      platform: sp.get('platform'),
      appVersion: sp.get('app_version'),
    });

    const auth = await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
    if (!auth.authenticated) {
      return NextResponse.json(
        {
          ok: false,
          authenticated: false,
          client: {
            clientId: validated.client.clientId,
            displayName: validated.client.displayName,
            platformFamily: validated.client.platformFamily,
          },
          provider: validated.provider,
          error: 'Sign in to StarX Flow to authorize this device.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    let workspaces: Array<{ id: string; name: string; role: string; plan: string }> = [];
    if (isSupabaseAdminConfigured) {
      const { data: rows } = await supabaseAdmin
        .from('organization_members')
        .select('role, organizations:organization_id (id, name, plan, status)')
        .eq('user_id', auth.session.user.id);

      for (const r of (rows || []) as Array<Record<string, unknown>>) {
        const org = r.organizations as { id?: string; name?: string; plan?: string; status?: string } | null;
        if (org?.id && org.status !== 'suspended') {
          workspaces.push({
            id: org.id,
            name: org.name || 'Workspace',
            role: String(r.role || 'member'),
            plan: String(org.plan || 'trial'),
          });
        }
      }

      if (workspaces.length === 0) {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('business_name')
          .eq('id', auth.session.user.id)
          .maybeSingle();
        workspaces = [
          {
            id: auth.session.user.id,
            name: String(profile?.business_name || 'Personal Workspace'),
            role: 'owner',
            plan: 'trial',
          },
        ];
      }
    } else {
      workspaces = [
        {
          id: auth.session.organizationId || auth.session.user.id,
          name: 'Personal Workspace',
          role: auth.session.role,
          plan: 'starter',
        },
      ];
    }

    const consentToken = signNativeConsentToken({
      userId: auth.session.user.id,
      clientId: validated.client.clientId,
      redirectUri: validated.redirectUri,
      stateHash: sha256Hex(validated.state),
      codeChallenge: validated.codeChallenge,
      exp: Date.now() + NATIVE_CONSENT_TTL_MS,
    });

    return NextResponse.json(
      {
        ok: true,
        authenticated: true,
        consentToken,
        user: {
          id: auth.session.user.id,
          email: auth.session.user.email || '',
        },
        client: {
          clientId: validated.client.clientId,
          displayName: validated.client.displayName,
          platformFamily: validated.client.platformFamily,
          redirectUri: validated.redirectUri,
        },
        device: validated.deviceId
          ? {
              deviceLabel: validated.deviceLabel || validated.client.displayName,
              platform: validated.platform,
              appVersion: validated.appVersion,
            }
          : null,
        provider: validated.provider,
        workspaces,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof NativeAuthError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: err.code },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { ok: false, error: 'Could not verify authorization request.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
