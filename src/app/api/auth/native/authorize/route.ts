import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import {
  buildNativeCallbackUrl,
  checkNativeRateLimit,
  constantTimeEqual,
  issueNativeAuthCode,
  NativeAuthError,
  sha256Hex,
  validateNativeAuthRequest,
  verifyNativeConsentToken,
} from '@/lib/auth/nativeAuth';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
};

const AuthorizeDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'deny']),
    consent_token: z.string().min(20).max(2048),
    organization_id: z.string().uuid(),
    client_id: z.string().min(6).max(64),
    redirect_uri: z.string().min(10).max(512),
    code_challenge: z.string().min(43).max(128),
    code_challenge_method: z.literal('S256'),
    state: z.string().min(16).max(256),
    provider: z.enum(['starx', 'google']).optional().default('starx'),
    device_id: z.string().min(8).max(128).optional().nullable(),
    device_label: z.string().max(120).optional().nullable(),
    platform: z.string().max(40).optional().nullable(),
    app_version: z.string().max(40).optional().nullable(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const ipHash = sha256Hex(`native-authz:${resolveTrustedClientIp(req)}`);
    const rl = await checkNativeRateLimit('native_oauth_authz', ipHash, 30, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: 'Too many authorization attempts. Please wait briefly.', code: 'RATE_LIMITED' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const auth = await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
    if (!auth.authenticated) {
      return NextResponse.json(
        { ok: false, error: 'Sign in to StarX Flow before authorizing this device.', code: 'UNAUTHORIZED' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = AuthorizeDecisionSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || 'Invalid authorization request.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    const input = parsed.data;

    const validated = validateNativeAuthRequest({
      clientId: input.client_id,
      redirectUri: input.redirect_uri,
      responseType: 'code',
      codeChallenge: input.code_challenge,
      codeChallengeMethod: input.code_challenge_method,
      state: input.state,
      provider: input.provider,
      deviceId: input.device_id,
      deviceLabel: input.device_label,
      platform: input.platform,
      appVersion: input.app_version,
    });

    // HMAC-signed consent CSRF check binds authenticated user + exact PKCE parameters
    const csrf = verifyNativeConsentToken(input.consent_token);
    if (
      csrf.userId !== auth.session.user.id ||
      csrf.clientId !== validated.client.clientId ||
      csrf.redirectUri !== validated.redirectUri ||
      csrf.codeChallenge !== validated.codeChallenge ||
      !constantTimeEqual(csrf.stateHash, sha256Hex(validated.state))
    ) {
      return NextResponse.json(
        { ok: false, error: 'Authorization session did not match the initiated request.', code: 'CSRF_MISMATCH' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (input.decision === 'deny') {
      const redirectUrl = buildNativeCallbackUrl(validated.redirectUri, {
        error: 'access_denied',
        state: validated.state,
      });
      return NextResponse.json({ ok: true, redirectUrl }, { status: 200, headers: NO_STORE_HEADERS });
    }

    // Enforce workspace membership and active (non-suspended) status strictly server-side
    let effectiveOrgId: string | null = null;
    if (isSupabaseAdminConfigured) {
      const { data: memberships, error: memErr } = await supabaseAdmin
        .from('organization_members')
        .select('organization_id, organizations:organization_id (id, status)')
        .eq('user_id', auth.session.user.id);
      if (memErr) {
        throw new NativeAuthError(503, 'MEMBERSHIP_CHECK_FAILED', 'Could not verify workspace membership.');
      }
      const rows = (memberships || []) as Array<{
        organization_id?: string;
        organizations?: { id?: string; status?: string } | null;
      }>;
      if (rows.length > 0) {
        const match = rows.find((r) => r.organization_id === input.organization_id);
        if (!match) {
          throw new NativeAuthError(403, 'FORBIDDEN_WORKSPACE', 'You do not have access to the selected workspace.');
        }
        if (match.organizations?.status === 'suspended') {
          throw new NativeAuthError(403, 'WORKSPACE_SUSPENDED', 'This workspace is currently suspended.');
        }
        effectiveOrgId = String(match.organization_id);
      } else if (input.organization_id === auth.session.user.id) {
        effectiveOrgId = null; // Personal workspace
      } else {
        throw new NativeAuthError(403, 'FORBIDDEN_WORKSPACE', 'You do not have access to the selected workspace.');
      }
    } else if (input.organization_id !== auth.session.organizationId && input.organization_id !== auth.session.user.id) {
      throw new NativeAuthError(403, 'FORBIDDEN_WORKSPACE', 'You do not have access to the selected workspace.');
    }

    const { code } = await issueNativeAuthCode({
      clientId: validated.client.clientId,
      userId: auth.session.user.id,
      organizationId: effectiveOrgId,
      redirectUri: validated.redirectUri,
      codeChallenge: validated.codeChallenge,
      state: validated.state,
      deviceId: validated.deviceId,
      deviceLabel: validated.deviceLabel,
      platform: validated.platform,
      appVersion: validated.appVersion,
      providerUsed: validated.provider,
    });

    // Browser redirect carries ONLY short-lived single-use `code` and `state` — NEVER tokens!
    const redirectUrl = buildNativeCallbackUrl(validated.redirectUri, {
      code,
      state: validated.state,
    });

    return NextResponse.json({ ok: true, redirectUrl }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof NativeAuthError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: err.code },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { ok: false, error: 'Could not complete authorization.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
