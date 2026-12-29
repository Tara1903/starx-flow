import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import {
  checkNativeRateLimit,
  NativeAuthError,
  revokeSupabaseSessionLocal,
  sha256Hex,
} from '@/lib/auth/nativeAuth';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
};

/**
 * First-party native logout endpoint.
 * Revokes the caller's current GoTrue session locally without exposing Supabase config to the client.
 */
export async function POST(req: NextRequest) {
  try {
    const ipHash = sha256Hex(`native-logout:${resolveTrustedClientIp(req)}`);
    const rl = await checkNativeRateLimit('native_oauth_logout', ipHash, 60, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: 'Too many logout requests.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const auth = await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
    if (!auth.authenticated) {
      return NextResponse.json({ ok: true, revoked: false }, { status: 200, headers: NO_STORE_HEADERS });
    }

    const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (bearer) {
      await revokeSupabaseSessionLocal(bearer);
    }

    return NextResponse.json({ ok: true, revoked: Boolean(bearer) }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof NativeAuthError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: err.code },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json({ ok: true, revoked: false }, { status: 200, headers: NO_STORE_HEADERS });
  }
}
