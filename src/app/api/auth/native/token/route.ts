import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import {
  assertNativeDeviceNotRevoked,
  checkNativeRateLimit,
  consumeNativeAuthCode,
  mintSupabaseSessionForUser,
  NativeAuthError,
  registerAndBindNativeDevice,
  revokeSupabaseSessionLocal,
  sha256Hex,
  validateNativeRedirectUri,
  verifyWorkspaceMembershipAndProfile,
  type NativeClientId,
} from '@/lib/auth/nativeAuth';
import { isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
};

const TokenExchangeSchema = z
  .object({
    grant_type: z.literal('authorization_code'),
    code: z.string().min(16).max(128),
    client_id: z.string().min(6).max(64),
    redirect_uri: z.string().min(10).max(512),
    code_verifier: z.string().min(43).max(128),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const ipHash = sha256Hex(`native-token:${resolveTrustedClientIp(req)}`);
    const rl = await checkNativeRateLimit('native_oauth_token', ipHash, 40, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'rate_limited', error_description: 'Too many token exchange attempts.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = TokenExchangeSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: parsed.error.issues[0]?.message || 'Invalid token request.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const clientId = parsed.data.client_id as NativeClientId;
    const redirectUri = validateNativeRedirectUri(clientId, parsed.data.redirect_uri);

    const consumed = await consumeNativeAuthCode({
      code: parsed.data.code,
      clientId,
      redirectUri,
      codeVerifier: parsed.data.code_verifier,
    });

    if (!isSupabaseAdminConfigured) {
      return NextResponse.json(
        { error: 'server_error', error_description: 'Supabase Admin is not configured in this environment.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    // Re-verify user existence, active status & workspace membership before minting (blocks revoked members/orgs)
    const identity = await verifyWorkspaceMembershipAndProfile({
      userId: consumed.userId,
      organizationId: consumed.organizationId,
    });

    // Reject revoked devices BEFORE minting so no orphaned GoTrue session is created
    await assertNativeDeviceNotRevoked({
      userId: identity.user.id,
      deviceId: consumed.deviceId,
    });

    // Mint real Supabase session server-side — service-role key never leaves the server
    const tokens = await mintSupabaseSessionForUser({ email: identity.user.email });

    // Register & bind native device; revoke the newly minted session if binding/conflict fails
    let deviceState: { deviceRegistered: boolean; sessionBound: boolean };
    try {
      deviceState = await registerAndBindNativeDevice({
        accessToken: tokens.accessToken,
        userId: identity.user.id,
        organizationId: identity.organizationId,
        deviceId: consumed.deviceId,
        deviceLabel: consumed.deviceLabel,
        platform: consumed.platform,
        appVersion: consumed.appVersion,
      });
    } catch (bindErr) {
      await revokeSupabaseSessionLocal(tokens.accessToken);
      throw bindErr;
    }

    return NextResponse.json(
      {
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        token_type: tokens.tokenType,
        expires_in: tokens.expiresIn,
        user: identity.user,
        organization_id: identity.user.organizationId,
        provider_used: consumed.providerUsed,
        device_registered: deviceState.deviceRegistered,
        session_bound: deviceState.sessionBound,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof NativeAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: 'server_error', error_description: 'Could not complete token exchange.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
