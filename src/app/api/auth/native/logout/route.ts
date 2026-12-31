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

function isSameOriginCookieRequest(req: NextRequest): boolean {
  const secFetchSite = (req.headers.get('sec-fetch-site') || '').trim().toLowerCase();
  if (secFetchSite === 'same-origin') return true;
  const origin = req.headers.get('origin')?.trim();
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').trim();
  if (origin && host) {
    try {
      return new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

function extractCookieAccessToken(req: NextRequest): string | null {
  const cookieHeader = req.headers.get('cookie');
  if (!cookieHeader) return null;
  const match =
    cookieHeader.match(/(?:^|;\s*)sb-access-token=([^;]+)/) ||
    cookieHeader.match(/(?:^|;\s*)sb-[^;=]+-auth-token=([^;]+)/);
  if (!match?.[1]) return null;
  try {
    const decoded = decodeURIComponent(match[1]);
    if (decoded.startsWith('{')) {
      const parsed = JSON.parse(decoded) as { access_token?: string };
      return typeof parsed.access_token === 'string' ? parsed.access_token : null;
    }
    if (decoded.startsWith('[')) {
      const parsed = JSON.parse(decoded) as unknown[];
      return typeof parsed[0] === 'string' ? parsed[0] : null;
    }
    return decoded;
  } catch {
    return null;
  }
}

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
    if (!bearer && auth.session.authSource === 'cookie' && !isSameOriginCookieRequest(req)) {
      return NextResponse.json({ ok: false, error: 'Cross-origin logout rejected.' }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const tokenToRevoke = bearer || (auth.session.authSource === 'cookie' ? extractCookieAccessToken(req) : null);
    if (tokenToRevoke) {
      await revokeSupabaseSessionLocal(tokenToRevoke);
    }

    return NextResponse.json({ ok: true, revoked: Boolean(tokenToRevoke) }, { status: 200, headers: NO_STORE_HEADERS });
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
