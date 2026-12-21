/**
 * StarX Agentic Workforce V1 — OAuth 2.1 + PKCE (S256) Initiator (D-03 / F-08)
 * Fails closed honestly with `503 requires_provider_app_setup` when developer app
 * credentials are not configured — NEVER fabricates simulated OAuth URLs.
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { PROVIDER_ADAPTER_CATALOG, resolveProviderReadinessState } from '@/lib/workforce/adapters/catalog';
import { generatePkcePair, OAuthStateManager } from '@/lib/security/oauthState';
import { encryptCustomerCredentialV2 } from '@/lib/workforce/credentialBroker';

const StartOAuthSchema = z
  .object({
    providerKey: z.string().trim().min(2).max(48),
    redirectUri: z.string().url().optional(),
    requestedScopes: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
    connectionInstanceId: z.string().uuid().optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = StartOAuthSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || 'Invalid OAuth start payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const spec = PROVIDER_ADAPTER_CATALOG.find((p) => p.providerKey === parsed.data.providerKey);
  if (!spec || !spec.authorizeUrl || (spec.authKind !== 'oauth2' && spec.authKind !== 'oauth2_pkce')) {
    return NextResponse.json(
      { ok: false, code: 'PROVIDER_NOT_OAUTH', error: 'Selected provider does not support OAuth 2.1 authorization.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const readiness = resolveProviderReadinessState(spec);
  const clientId = spec.envClientId ? process.env[spec.envClientId]?.trim() : undefined;
  if (!clientId || readiness.state === 'requires_provider_app_setup') {
    return NextResponse.json(
      {
        ok: false,
        code: readiness.state,
        providerKey: spec.providerKey,
        reason: readiness.note,
        setupChecklist: spec.setupChecklist,
        externalReviewNote: spec.externalReviewNote ?? null,
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Enforce same-origin redirect URI to prevent open redirects or authorization code interception
  const requestOrigin = req.nextUrl.origin;
  const canonicalOrigin = process.env.APP_URL?.trim().replace(/\/+$/, '') || requestOrigin;
  const defaultRedirect = `${canonicalOrigin}/api/workforce/connections/oauth/callback`;
  const targetRedirect = parsed.data.redirectUri || defaultRedirect;
  try {
    const rUrl = new URL(targetRedirect);
    if (rUrl.origin !== requestOrigin && rUrl.origin !== canonicalOrigin) {
      return NextResponse.json(
        { ok: false, code: 'INVALID_REDIRECT_URI', error: 'OAuth redirectUri must match the StarX Flow application origin.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  } catch {
    return NextResponse.json(
      { ok: false, code: 'INVALID_REDIRECT_URI', error: 'Malformed redirectUri.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Strictly intersect requested scopes against catalog least-privilege allowlist
  const allowedSet = new Set(spec.leastPrivilegeScopes);
  const requested = parsed.data.requestedScopes?.length
    ? parsed.data.requestedScopes.filter((s) => allowedSet.has(s))
    : [...spec.leastPrivilegeScopes];
  if (requested.length === 0) {
    return NextResponse.json(
      { ok: false, code: 'INVALID_SCOPES', error: 'Requested scopes are not in the least-privilege allowlist for this provider.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const pkce = generatePkcePair();
  const encryptedVerifier = encryptCustomerCredentialV2(
    { codeVerifier: pkce.codeVerifier, providerKey: spec.providerKey },
    {
      domainScope: 'workspace',
      organizationId: auth.session.organizationId,
      connectionId: parsed.data.connectionInstanceId || spec.providerKey,
      purpose: 'oauth_pkce',
    }
  ).ciphertext;

  const binding = await OAuthStateManager.generateStateWithBinding({
    organizationId: auth.session.organizationId,
    userId: auth.session.user.id,
    provider: spec.providerKey,
    redirectUri: targetRedirect,
    codeChallenge: pkce.codeChallenge,
    codeChallengeMethod: pkce.codeChallengeMethod,
    encryptedCodeVerifier: encryptedVerifier,
    requestedScopes: requested,
    connectionInstanceId: parsed.data.connectionInstanceId,
  });

  const authUrl = new URL(spec.authorizeUrl);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', targetRedirect);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', requested.join(' '));
  authUrl.searchParams.set('state', binding.state);
  authUrl.searchParams.set('code_challenge', pkce.codeChallenge);
  authUrl.searchParams.set('code_challenge_method', pkce.codeChallengeMethod);

  const res = NextResponse.json(
    {
      ok: true,
      data: {
        providerKey: spec.providerKey,
        authorizeUrl: authUrl.toString(),
        requestedScopes: requested,
        codeChallengeMethod: pkce.codeChallengeMethod,
        stateCookieName: binding.cookieName,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );

  res.cookies.set(binding.cookieName, binding.sessionBindingSecret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  });

  return res;
}
