import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { deriveSessionKeyHash, resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  checkNativeRateLimit,
  NativeAuthError,
  resolveSupabasePublicConfig,
  revokeSupabaseSessionLocal,
  sha256Hex,
  verifyWorkspaceMembershipAndProfile,
} from '@/lib/auth/nativeAuth';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
};

const RefreshSchema = z
  .object({
    refresh_token: z.string().min(8).max(4096),
    organization_id: z.string().uuid().optional().nullable(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const ipHash = sha256Hex(`native-refresh:${resolveTrustedClientIp(req)}`);
    const rl = await checkNativeRateLimit('native_oauth_refresh', ipHash, 60, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'rate_limited', error_description: 'Too many token refresh attempts.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = RefreshSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: parsed.error.issues[0]?.message || 'Invalid refresh request.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const rawDeviceId = req.headers.get('x-device-id');
    const claimedDeviceId = rawDeviceId ? rawDeviceId.trim() : null;
    if (claimedDeviceId && (claimedDeviceId.length < 8 || claimedDeviceId.length > 128 || /[\x00-\x1f\x7f\s]/.test(claimedDeviceId))) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Invalid X-Device-ID header.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { url, anonKey } = resolveSupabasePublicConfig();
    const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
      },
      body: JSON.stringify({ refresh_token: parsed.data.refresh_token }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: 'invalid_grant', error_description: 'Session refresh expired or revoked. Please sign in again.' },
        { status: res.status === 429 ? 429 : 401, headers: NO_STORE_HEADERS }
      );
    }

    const tokens = (await res.json().catch(() => null)) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      token_type?: string;
      user?: { id?: string };
    } | null;

    if (!tokens?.access_token || !tokens?.refresh_token || !tokens?.expires_in) {
      return NextResponse.json(
        { error: 'server_error', error_description: 'Authentication provider returned an incomplete session.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    let userPayload: Awaited<ReturnType<typeof verifyWorkspaceMembershipAndProfile>>['user'] | undefined;
    if (isSupabaseAdminConfigured) {
      const userId = tokens.user?.id;
      if (!userId) {
        await revokeSupabaseSessionLocal(tokens.access_token);
        return NextResponse.json(
          { error: 'server_error', error_description: 'Authentication provider did not return user identity.' },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }

      // 1. Unconditional server-side session <-> device revocation check (blocks omitted/spoofed X-Device-ID)
      const sessionKeyHash = deriveSessionKeyHash(tokens.access_token);
      const deviceOrgId =
        parsed.data.organization_id && parsed.data.organization_id !== userId
          ? parsed.data.organization_id
          : null;
      const { data: statusRes, error: statusErr } = await supabaseAdmin.rpc('check_native_session_device_status', {
        p_session_key_hash: sessionKeyHash,
        p_user_id: userId,
        p_organization_id: deviceOrgId,
        p_claimed_device_id: claimedDeviceId,
      });
      const rpcMissing = statusErr?.code === '42883' || statusErr?.code === 'PGRST202';
      if (statusErr && (!rpcMissing || process.env.NODE_ENV === 'production')) {
        await revokeSupabaseSessionLocal(tokens.access_token);
        throw new NativeAuthError(503, 'DEVICE_CHECK_FAILED', 'Could not verify session revocation state.');
      }
      if (!statusErr && statusRes && typeof statusRes === 'object' && !(statusRes as { ok?: boolean }).ok) {
        await revokeSupabaseSessionLocal(tokens.access_token);
        const reason = String((statusRes as { reason?: string }).reason || 'device_revoked');
        return NextResponse.json(
          { error: reason, error_description: 'This device or session has been remotely revoked.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      // 2. Fallback direct table check when claimedDeviceId supplied (fail closed in production on missing table)
      if (claimedDeviceId) {
        const { data: rows, error: devErr } = await supabaseAdmin
          .from('native_device_sessions')
          .select('revoked_at')
          .eq('user_id', userId)
          .eq('device_id', claimedDeviceId);
        const tableMissing = devErr?.code === '42P01' || devErr?.code === 'PGRST205';
        if (devErr && (!tableMissing || process.env.NODE_ENV === 'production')) {
          await revokeSupabaseSessionLocal(tokens.access_token);
          throw new NativeAuthError(503, 'DEVICE_CHECK_FAILED', 'Could not verify device revocation state.');
        }
        if (!tableMissing && (rows || []).some((r) => Boolean(r.revoked_at))) {
          await revokeSupabaseSessionLocal(tokens.access_token);
          return NextResponse.json(
            { error: 'device_revoked', error_description: 'This device has been remotely revoked.' },
            { status: 403, headers: NO_STORE_HEADERS }
          );
        }
      }

      // 3. Verify active user, workspace membership, and non-suspended organization
      try {
        const identity = await verifyWorkspaceMembershipAndProfile({
          userId,
          organizationId: parsed.data.organization_id ?? null,
        });
        userPayload = identity.user;
      } catch (err) {
        if (err instanceof NativeAuthError && (err.status === 401 || err.status === 403)) {
          await revokeSupabaseSessionLocal(tokens.access_token);
        }
        throw err;
      }
    }

    return NextResponse.json(
      {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        token_type: 'bearer',
        expires_in: Math.min(86400, Math.max(60, Number(tokens.expires_in) || 3600)),
        user: userPayload,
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
      { error: 'server_error', error_description: 'Could not refresh native session.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
