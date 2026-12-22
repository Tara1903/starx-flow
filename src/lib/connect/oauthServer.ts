/**
 * StarX Connect V1 — Dedicated OAuth 2.1 Authorization Server
 *
 * Strictly obeys D-C02:
 *  - Dedicated CONNECT_OAUTH_SIGNING_SECRET (fail-closed 503 in prod; NEVER falls back to SUPABASE_SERVICE_ROLE_KEY!)
 *  - Mandatory PKCE S256 (plain rejected 400)
 *  - RFC 8707 resource/audience binding
 *  - 5-minute single-use SHA-256 hashed auth codes (atomic DB consume — zero in-memory fallback in prod!)
 *  - 15-minute access tokens (sxc_at_) & rotating 30-day refresh tokens (sxc_rt_) with family reuse detection
 *  - RFC 7009 token revocation (revokes entire token family immediately)
 *  - Append-only connect_security_events logging
 */
import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  ConnectError,
  constantTimeEqualStr,
  expectedConnectMcpResource,
  normalizeScopes,
  randomToken,
  sha256Hex,
  type ConnectScope,
} from './contracts';
import { resolveOAuthClient, validateRedirectUri, verifyClientSecret, type ConnectOAuthClient } from './clientRegistry';

export const ACCESS_TOKEN_TTL_SECONDS = 900; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const AUTH_CODE_TTL_SECONDS = 300; // 5 minutes
export const PKCE_VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;

let cachedDevSecret: string | null = null;

/** Non-throwing check for discovery/metadata routes so disabled/unconfigured AS never falsely advertises availability. */
export function hasConnectOAuthSigningSecret(): boolean {
  const configured = process.env.CONNECT_OAUTH_SIGNING_SECRET;
  if (configured && configured.length >= 32) return true;
  return process.env.NODE_ENV !== 'production';
}

/** Dedicated signing secret — ZERO coupling to SUPABASE_SERVICE_ROLE_KEY or JWT secrets! */
export function getConnectOAuthSigningSecret(): string {
  const configured = process.env.CONNECT_OAUTH_SIGNING_SECRET;
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new ConnectError(
      503,
      'OAUTH_NOT_CONFIGURED',
      'CONNECT_OAUTH_SIGNING_SECRET is missing or shorter than 32 characters.'
    );
  }
  if (!cachedDevSecret) {
    cachedDevSecret = crypto.randomBytes(32).toString('base64url');
  }
  return cachedDevSecret;
}

export function signConsentCsrfToken(payload: {
  userId: string;
  clientId: string;
  redirectUri: string;
  state: string;
  exp: number;
}): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getConnectOAuthSigningSecret())
    .update('connect-consent-csrf-v1:')
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyConsentCsrfToken(token: string): {
  userId: string;
  clientId: string;
  redirectUri: string;
  state: string;
  exp: number;
} {
  const [body, sig, extra] = (token || '').split('.');
  if (!body || !sig || extra) {
    throw new ConnectError(403, 'INVALID_CONSENT_TOKEN', 'Malformed consent CSRF token.');
  }
  const expected = crypto
    .createHmac('sha256', getConnectOAuthSigningSecret())
    .update('connect-consent-csrf-v1:')
    .update(body)
    .digest('base64url');
  if (!constantTimeEqualStr(sig, expected)) {
    throw new ConnectError(403, 'INVALID_CONSENT_TOKEN', 'Consent CSRF signature mismatch.');
  }
  const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
    userId: string;
    clientId: string;
    redirectUri: string;
    state: string;
    exp: number;
  };
  if (!Number.isSafeInteger(parsed.exp) || parsed.exp <= Date.now()) {
    throw new ConnectError(403, 'CONSENT_EXPIRED', 'Consent session expired; restart authorization.');
  }
  return parsed;
}

export async function recordConnectSecurityEvent(input: {
  eventType: string;
  severity?: 'info' | 'warning' | 'high' | 'critical';
  clientId?: string | null;
  grantId?: string | null;
  userId?: string | null;
  organizationId?: string | null;
  requestId?: string | null;
  ipHash?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  if (!isSupabaseAdminConfigured) return;
  try {
    await supabaseAdmin.from('connect_security_events').insert({
      event_type: input.eventType,
      severity: input.severity ?? 'info',
      client_id: input.clientId ?? null,
      grant_id: input.grantId ?? null,
      user_id: input.userId ?? null,
      organization_id: input.organizationId ?? null,
      request_id: input.requestId ?? null,
      ip_hash: input.ipHash ?? null,
      details_redacted_json: input.details ?? {},
    });
  } catch {
    // Non-blocking best-effort only after security decision is already enforced
  }
}

export interface MemoryGrant {
  id: string;
  clientId: string;
  userId: string;
  organizationId: string;
  approvedScopes: ConnectScope[];
  resourceUri: string;
  revokedAt: string | null;
}

export interface MemoryAuthCode {
  codeHash: string;
  grantId: string;
  clientId: string;
  userId: string;
  organizationId: string;
  redirectUri: string;
  resourceUri: string;
  approvedScopes: ConnectScope[];
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  stateHash: string | null;
  expiresAtMs: number;
  consumedAt: number | null;
}

export interface MemoryToken {
  id: string;
  familyId: string;
  tokenKind: 'access' | 'refresh';
  tokenHash: string;
  grantId: string;
  clientId: string;
  userId: string;
  organizationId: string;
  resourceUri: string;
  scopes: ConnectScope[];
  expiresAtMs: number;
  rotatedAt: number | null;
  revokedAt: number | null;
  reuseDetectedAt: number | null;
}

// Offline/unit-test store ONLY (never used when Supabase Admin is configured!)
const memGrants = new Map<string, MemoryGrant>();
const memCodes = new Map<string, MemoryAuthCode>();
const memTokens = new Map<string, MemoryToken>();

export function clearMemoryOAuthForTest(): void {
  memGrants.clear();
  memCodes.clear();
  memTokens.clear();
}

export function getMemoryGrantForTest(grantId: string): MemoryGrant | undefined {
  return memGrants.get(grantId);
}

export function getMemoryTokensByFamilyForTest(familyId: string): MemoryToken[] {
  return Array.from(memTokens.values()).filter((t) => t.familyId === familyId);
}

export async function validateAuthorizationRequest(input: {
  origin: string;
  clientId: string;
  redirectUri: string;
  responseType: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope?: string;
  resource?: string;
  state?: string;
}): Promise<{
  client: ConnectOAuthClient;
  redirectUri: string;
  resourceUri: string;
  requestedScopes: ConnectScope[];
}> {
  if (input.responseType !== 'code') {
    throw new ConnectError(400, 'unsupported_response_type', 'Only response_type=code is supported.');
  }
  if (input.codeChallengeMethod !== 'S256') {
    throw new ConnectError(400, 'invalid_request', 'PKCE code_challenge_method=S256 is mandatory; plain is rejected.');
  }
  if (!input.codeChallenge || input.codeChallenge.length < 43 || input.codeChallenge.length > 128) {
    throw new ConnectError(400, 'invalid_request', 'Valid PKCE code_challenge (43-128 chars) is required.');
  }
  if (!input.state || input.state.length < 8 || input.state.length > 256) {
    throw new ConnectError(400, 'invalid_request', 'Opaque state parameter (8-256 chars) is required for CSRF protection.');
  }

  const client = await resolveOAuthClient(input.clientId);
  if (!client || client.status !== 'active') {
    throw new ConnectError(400, 'invalid_client', 'OAuth client is unknown or inactive.');
  }

  const cleanRedirect = validateRedirectUri(input.redirectUri);
  if (!client.redirectUris.includes(cleanRedirect)) {
    throw new ConnectError(400, 'invalid_redirect_uri', 'redirect_uri does not exactly match registered client metadata.');
  }

  const expectedRes = expectedConnectMcpResource(input.origin);
  const resourceUri = (input.resource || expectedRes).replace(/\/$/, '');
  if (resourceUri !== expectedRes) {
    throw new ConnectError(400, 'invalid_target', `resource parameter must match ${expectedRes}.`);
  }

  const normalized = input.scope ? normalizeScopes(input.scope) : client.allowedScopes;
  const requestedScopes = normalized.filter((s) => client.allowedScopes.includes(s));
  if (requestedScopes.length === 0) {
    throw new ConnectError(400, 'invalid_scope', 'Requested scopes are invalid or not permitted for this client.');
  }

  return { client, redirectUri: cleanRedirect, resourceUri, requestedScopes };
}

export async function issueConsentAndAuthCode(input: {
  origin: string;
  clientId: string;
  userId: string;
  organizationId: string;
  redirectUri: string;
  resourceUri: string;
  approvedScopes: ConnectScope[];
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  state: string;
  requestId?: string;
  ipHash?: string;
}): Promise<{ code: string; grantId: string; redirectUrl: string }> {
  const client = await resolveOAuthClient(input.clientId);
  if (!client || client.status !== 'active' || !client.redirectUris.includes(input.redirectUri)) {
    throw new ConnectError(400, 'invalid_client', 'Client is inactive or redirect URI mismatch.');
  }
  const safeScopes = normalizeScopes(input.approvedScopes).filter((s) => client.allowedScopes.includes(s));
  if (safeScopes.length === 0) {
    throw new ConnectError(400, 'invalid_scope', 'At least one valid scope must be approved.');
  }
  const expectedRes = expectedConnectMcpResource(input.origin);
  if (input.resourceUri !== expectedRes) {
    throw new ConnectError(400, 'invalid_target', 'Resource URI mismatch.');
  }

  const rawCode = randomToken('sxc_ac_', 32);
  const codeHash = sha256Hex(rawCode);
  const stateHash = sha256Hex(input.state);
  const expiresAtMs = Date.now() + AUTH_CODE_TTL_SECONDS * 1000;
  const expiresIso = new Date(expiresAtMs).toISOString();

  let grantId: string;
  if (isSupabaseAdminConfigured) {
    // Upsert active consent grant (revoke previous active grant for clean re-consent)
    await supabaseAdmin
      .from('connect_oauth_grants')
      .update({ revoked_at: new Date().toISOString(), revoke_reason: 'superseded_by_reconsent' })
      .eq('client_id', client.clientId)
      .eq('user_id', input.userId)
      .eq('organization_id', input.organizationId)
      .is('revoked_at', null);

    const { data: gRow, error: gErr } = await supabaseAdmin
      .from('connect_oauth_grants')
      .insert({
        client_id: client.clientId,
        user_id: input.userId,
        organization_id: input.organizationId,
        approved_scopes: safeScopes,
        resource_uri: input.resourceUri,
        consent_version: 'v1',
      })
      .select('id')
      .single();

    if (gErr || !gRow) {
      throw new ConnectError(500, 'GRANT_CREATE_FAILED', 'Failed to persist consent grant.');
    }
    grantId = String(gRow.id);

    const { error: cErr } = await supabaseAdmin.from('connect_oauth_auth_codes').insert({
      code_hash: codeHash,
      client_id: client.clientId,
      grant_id: grantId,
      user_id: input.userId,
      organization_id: input.organizationId,
      redirect_uri: input.redirectUri,
      resource_uri: input.resourceUri,
      approved_scopes: safeScopes,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
      state_hash: stateHash,
      expires_at: expiresIso,
    });
    if (cErr) {
      throw new ConnectError(500, 'AUTH_CODE_CREATE_FAILED', 'Failed to persist authorization code.');
    }
  } else {
    // Revoke prior active grant for same (client,user,org)
    for (const g of memGrants.values()) {
      if (g.clientId === client.clientId && g.userId === input.userId && g.organizationId === input.organizationId && !g.revokedAt) {
        g.revokedAt = new Date().toISOString();
      }
    }
    grantId = crypto.randomUUID();
    memGrants.set(grantId, {
      id: grantId,
      clientId: client.clientId,
      userId: input.userId,
      organizationId: input.organizationId,
      approvedScopes: safeScopes,
      resourceUri: input.resourceUri,
      revokedAt: null,
    });
    memCodes.set(codeHash, {
      codeHash,
      grantId,
      clientId: client.clientId,
      userId: input.userId,
      organizationId: input.organizationId,
      redirectUri: input.redirectUri,
      resourceUri: input.resourceUri,
      approvedScopes: safeScopes,
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: 'S256',
      stateHash,
      expiresAtMs,
      consumedAt: null,
    });
  }

  await recordConnectSecurityEvent({
    eventType: 'consent_granted',
    severity: 'info',
    clientId: client.clientId,
    grantId,
    userId: input.userId,
    organizationId: input.organizationId,
    requestId: input.requestId,
    ipHash: input.ipHash,
    details: { scopes: safeScopes, trustTier: client.trustTier },
  });

  const redirect = new URL(input.redirectUri);
  redirect.searchParams.set('code', rawCode);
  redirect.searchParams.set('state', input.state);
  redirect.searchParams.set('iss', input.origin); // RFC 9207 OAuth mix-up protection!
  return { code: rawCode, grantId, redirectUrl: redirect.toString() };
}

export interface TokenResponsePayload {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
  scope: string;
  resource: string;
}

export async function exchangeTokenRequest(
  origin: string,
  params: Record<string, string>,
  requestId?: string,
  ipHash?: string
): Promise<TokenResponsePayload> {
  const grantType = params.grant_type || '';
  const clientId = params.client_id || '';
  if (!clientId) throw new ConnectError(400, 'invalid_client', 'client_id is required.');

  const client = await resolveOAuthClient(clientId);
  if (!client || client.status !== 'active') {
    throw new ConnectError(401, 'invalid_client', 'Client is unknown or inactive.');
  }
  if (!verifyClientSecret(client, params.client_secret)) {
    await recordConnectSecurityEvent({ eventType: 'client_auth_failed', severity: 'warning', clientId, requestId, ipHash });
    throw new ConnectError(401, 'invalid_client', 'Client authentication failed.');
  }

  const expectedRes = expectedConnectMcpResource(origin);

  if (grantType === 'authorization_code') {
    const code = params.code || '';
    const redirectUri = params.redirect_uri || '';
    const verifier = params.code_verifier || '';
    const requestedRes = (params.resource || expectedRes).replace(/\/$/, '');

    if (!code || !redirectUri) {
      throw new ConnectError(400, 'invalid_request', 'code and redirect_uri are required.');
    }
    if (!PKCE_VERIFIER_RE.test(verifier)) {
      throw new ConnectError(400, 'invalid_grant', 'Valid PKCE code_verifier (43-128 RFC 7636 chars) is required.');
    }
    if (requestedRes !== expectedRes) {
      throw new ConnectError(400, 'invalid_target', `resource must match ${expectedRes}.`);
    }

    const codeHash = sha256Hex(code);
    let consumed: {
      grantId: string;
      userId: string;
      organizationId: string;
      resourceUri: string;
      approvedScopes: ConnectScope[];
      codeChallenge: string;
    } | null = null;

    if (isSupabaseAdminConfigured) {
      const { data, error } = await supabaseAdmin.rpc('consume_connect_auth_code', {
        p_code_hash: codeHash,
        p_client_id: client.clientId,
        p_redirect_uri: redirectUri,
      });
      const row = Array.isArray(data) ? data[0] : data;
      if (error || !row) {
        throw new ConnectError(400, 'invalid_grant', 'Authorization code is invalid, expired, or already used.');
      }
      consumed = {
        grantId: String(row.grant_id),
        userId: String(row.user_id),
        organizationId: String(row.organization_id),
        resourceUri: String(row.resource_uri),
        approvedScopes: normalizeScopes(row.approved_scopes as string[]),
        codeChallenge: String(row.code_challenge),
      };
    } else {
      const rec = memCodes.get(codeHash);
      if (!rec || rec.consumedAt !== null || rec.expiresAtMs <= Date.now() || rec.clientId !== client.clientId || rec.redirectUri !== redirectUri) {
        throw new ConnectError(400, 'invalid_grant', 'Authorization code is invalid, expired, or already used.');
      }
      rec.consumedAt = Date.now();
      consumed = {
        grantId: rec.grantId,
        userId: rec.userId,
        organizationId: rec.organizationId,
        resourceUri: rec.resourceUri,
        approvedScopes: rec.approvedScopes,
        codeChallenge: rec.codeChallenge,
      };
    }

    const computedChallenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    if (!constantTimeEqualStr(computedChallenge, consumed.codeChallenge)) {
      await recordConnectSecurityEvent({
        eventType: 'pkce_mismatch',
        severity: 'high',
        clientId: client.clientId,
        grantId: consumed.grantId,
        userId: consumed.userId,
        organizationId: consumed.organizationId,
        requestId,
        ipHash,
      });
      throw new ConnectError(400, 'invalid_grant', 'PKCE S256 verification failed.');
    }
    if (consumed.resourceUri !== expectedRes) {
      throw new ConnectError(400, 'invalid_target', 'Authorization code resource mismatch.');
    }

    const accessToken = randomToken('sxc_at_', 32);
    const refreshToken = randomToken('sxc_rt_', 32);
    const accessHash = sha256Hex(accessToken);
    const refreshHash = sha256Hex(refreshToken);
    const nowMs = Date.now();
    const accessExpMs = nowMs + ACCESS_TOKEN_TTL_SECONDS * 1000;
    const refreshExpMs = nowMs + REFRESH_TOKEN_TTL_SECONDS * 1000;
    const familyId = crypto.randomUUID();

    if (isSupabaseAdminConfigured) {
      const { error: tErr } = await supabaseAdmin.from('connect_oauth_tokens').insert([
        {
          family_id: familyId,
          token_kind: 'access',
          token_hash: accessHash,
          grant_id: consumed.grantId,
          client_id: client.clientId,
          user_id: consumed.userId,
          organization_id: consumed.organizationId,
          resource_uri: consumed.resourceUri,
          scopes: consumed.approvedScopes,
          expires_at: new Date(accessExpMs).toISOString(),
        },
        {
          family_id: familyId,
          token_kind: 'refresh',
          token_hash: refreshHash,
          grant_id: consumed.grantId,
          client_id: client.clientId,
          user_id: consumed.userId,
          organization_id: consumed.organizationId,
          resource_uri: consumed.resourceUri,
          scopes: consumed.approvedScopes,
          expires_at: new Date(refreshExpMs).toISOString(),
        },
      ]);
      if (tErr) throw new ConnectError(500, 'TOKEN_PERSIST_FAILED', 'Failed to issue tokens.');
    } else {
      memTokens.set(accessHash, {
        id: crypto.randomUUID(),
        familyId,
        tokenKind: 'access',
        tokenHash: accessHash,
        grantId: consumed.grantId,
        clientId: client.clientId,
        userId: consumed.userId,
        organizationId: consumed.organizationId,
        resourceUri: consumed.resourceUri,
        scopes: consumed.approvedScopes,
        expiresAtMs: accessExpMs,
        rotatedAt: null,
        revokedAt: null,
        reuseDetectedAt: null,
      });
      memTokens.set(refreshHash, {
        id: crypto.randomUUID(),
        familyId,
        tokenKind: 'refresh',
        tokenHash: refreshHash,
        grantId: consumed.grantId,
        clientId: client.clientId,
        userId: consumed.userId,
        organizationId: consumed.organizationId,
        resourceUri: consumed.resourceUri,
        scopes: consumed.approvedScopes,
        expiresAtMs: refreshExpMs,
        rotatedAt: null,
        revokedAt: null,
        reuseDetectedAt: null,
      });
    }

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      scope: consumed.approvedScopes.join(' '),
      resource: consumed.resourceUri,
    };
  }

  if (grantType === 'refresh_token') {
    const presentedRt = params.refresh_token || '';
    if (!presentedRt) throw new ConnectError(400, 'invalid_request', 'refresh_token is required.');
    const requestedRes = (params.resource || expectedRes).replace(/\/$/, '');
    if (requestedRes !== expectedRes) {
      throw new ConnectError(400, 'invalid_target', `resource must match ${expectedRes}.`);
    }

    const rtHash = sha256Hex(presentedRt);
    const newAccess = randomToken('sxc_at_', 32);
    const newRefresh = randomToken('sxc_rt_', 32);
    const newAtHash = sha256Hex(newAccess);
    const newRtHash = sha256Hex(newRefresh);
    const nowMs = Date.now();
    const accessExpMs = nowMs + ACCESS_TOKEN_TTL_SECONDS * 1000;
    const refreshExpMs = nowMs + REFRESH_TOKEN_TTL_SECONDS * 1000;

    if (isSupabaseAdminConfigured) {
      const { data, error } = await supabaseAdmin.rpc('rotate_connect_refresh_token', {
        p_refresh_hash: rtHash,
        p_client_id: client.clientId,
        p_expected_resource: expectedRes,
        p_new_access_hash: newAtHash,
        p_new_refresh_hash: newRtHash,
        p_access_expires_at: new Date(accessExpMs).toISOString(),
        p_refresh_expires_at: new Date(refreshExpMs).toISOString(),
      });
      const res = (data || {}) as Record<string, unknown>;
      if (error || res.ok !== true) {
        throw new ConnectError(400, String(res.code || 'invalid_grant'), 'Refresh token rejected or rotated family compromised.');
      }
      return {
        access_token: newAccess,
        refresh_token: newRefresh,
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_TTL_SECONDS,
        scope: Array.isArray(res.scopes) ? res.scopes.join(' ') : '',
        resource: String(res.resourceUri || expectedRes),
      };
    }

    const tok = memTokens.get(rtHash);
    if (!tok || tok.tokenKind !== 'refresh') {
      throw new ConnectError(400, 'invalid_grant', 'Invalid refresh token.');
    }
    if (tok.clientId !== client.clientId) {
      throw new ConnectError(400, 'invalid_grant', 'CLIENT_MISMATCH');
    }
    if (tok.resourceUri !== expectedRes) {
      throw new ConnectError(400, 'invalid_target', 'RESOURCE_MISMATCH');
    }
    if (tok.rotatedAt !== null) {
      // Reuse detection — revoke ENTIRE family!
      for (const t of memTokens.values()) {
        if (t.familyId === tok.familyId) {
          t.revokedAt = t.revokedAt ?? nowMs;
          t.reuseDetectedAt = t.reuseDetectedAt ?? nowMs;
        }
      }
      throw new ConnectError(400, 'REFRESH_TOKEN_REUSE_DETECTED', 'Refresh token reuse detected; token family revoked.');
    }
    if (tok.revokedAt !== null || tok.expiresAtMs <= nowMs) {
      throw new ConnectError(400, 'invalid_grant', 'Refresh token expired or revoked.');
    }
    const grant = memGrants.get(tok.grantId);
    if (!grant || grant.revokedAt) {
      throw new ConnectError(400, 'GRANT_REVOKED', 'Grant has been revoked.');
    }

    tok.rotatedAt = nowMs;
    memTokens.set(newAtHash, {
      id: crypto.randomUUID(),
      familyId: tok.familyId,
      tokenKind: 'access',
      tokenHash: newAtHash,
      grantId: tok.grantId,
      clientId: tok.clientId,
      userId: tok.userId,
      organizationId: tok.organizationId,
      resourceUri: tok.resourceUri,
      scopes: tok.scopes,
      expiresAtMs: accessExpMs,
      rotatedAt: null,
      revokedAt: null,
      reuseDetectedAt: null,
    });
    memTokens.set(newRtHash, {
      id: crypto.randomUUID(),
      familyId: tok.familyId,
      tokenKind: 'refresh',
      tokenHash: newRtHash,
      grantId: tok.grantId,
      clientId: tok.clientId,
      userId: tok.userId,
      organizationId: tok.organizationId,
      resourceUri: tok.resourceUri,
      scopes: tok.scopes,
      expiresAtMs: refreshExpMs,
      rotatedAt: null,
      revokedAt: null,
      reuseDetectedAt: null,
    });
    return {
      access_token: newAccess,
      refresh_token: newRefresh,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      scope: tok.scopes.join(' '),
      resource: tok.resourceUri,
    };
  }

  throw new ConnectError(400, 'unsupported_grant_type', `Unsupported grant_type: ${grantType}`);
}

export async function revokeConnectToken(
  token: string,
  clientId?: string,
  requestId?: string,
  ipHash?: string
): Promise<{ revoked: boolean }> {
  if (!token) return { revoked: false };
  const tokenHash = sha256Hex(token);
  const nowIso = new Date().toISOString();

  if (isSupabaseAdminConfigured) {
    const { data: tok } = await supabaseAdmin
      .from('connect_oauth_tokens')
      .select('id, family_id, client_id, grant_id, user_id, organization_id')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (!tok) return { revoked: true }; // RFC 7009: return 200 even if unknown
    if (clientId && tok.client_id !== clientId) {
      throw new ConnectError(403, 'CLIENT_MISMATCH', 'Token does not belong to presenting client.');
    }

    await supabaseAdmin
      .from('connect_oauth_tokens')
      .update({ revoked_at: nowIso })
      .eq('family_id', tok.family_id);

    await recordConnectSecurityEvent({
      eventType: 'token_revoked',
      severity: 'info',
      clientId: String(tok.client_id),
      grantId: String(tok.grant_id),
      userId: String(tok.user_id),
      organizationId: String(tok.organization_id),
      requestId,
      ipHash,
      details: { family_id: tok.family_id },
    });
    return { revoked: true };
  }

  const tok = memTokens.get(tokenHash);
  if (!tok) return { revoked: true };
  if (clientId && tok.clientId !== clientId) {
    throw new ConnectError(403, 'CLIENT_MISMATCH', 'Token does not belong to presenting client.');
  }
  const nowMs = Date.now();
  for (const t of memTokens.values()) {
    if (t.familyId === tok.familyId) t.revokedAt = t.revokedAt ?? nowMs;
  }
  return { revoked: true };
}

export async function revokeConnectGrant(input: {
  grantId: string;
  organizationId: string;
  actorUserId: string;
  reason?: string;
}): Promise<boolean> {
  const nowIso = new Date().toISOString();
  if (isSupabaseAdminConfigured) {
    const { data: g } = await supabaseAdmin
      .from('connect_oauth_grants')
      .update({ revoked_at: nowIso, revoked_by: input.actorUserId, revoke_reason: input.reason || 'user_revoked', updated_at: nowIso })
      .eq('id', input.grantId)
      .eq('organization_id', input.organizationId)
      .is('revoked_at', null)
      .select('id, client_id')
      .maybeSingle();

    if (!g) return false;

    await supabaseAdmin
      .from('connect_oauth_tokens')
      .update({ revoked_at: nowIso })
      .eq('grant_id', input.grantId);

    await recordConnectSecurityEvent({
      eventType: 'grant_revoked',
      severity: 'info',
      clientId: String(g.client_id),
      grantId: input.grantId,
      userId: input.actorUserId,
      organizationId: input.organizationId,
      details: { reason: input.reason || 'user_revoked' },
    });
    return true;
  }

  const g = memGrants.get(input.grantId);
  if (!g || g.organizationId !== input.organizationId) return false;
  g.revokedAt = nowIso;
  const nowMs = Date.now();
  for (const t of memTokens.values()) {
    if (t.grantId === input.grantId) t.revokedAt = t.revokedAt ?? nowMs;
  }
  return true;
}

export async function lookupAccessTokenRecord(rawToken: string): Promise<{
  grantId: string;
  clientId: string;
  userId: string;
  organizationId: string;
  resourceUri: string;
  scopes: ConnectScope[];
  expiresAtMs: number;
  revoked: boolean;
  grantRevoked: boolean;
  clientActive: boolean;
} | null> {
  if (!rawToken.startsWith('sxc_at_')) return null;
  const tokenHash = sha256Hex(rawToken);

  if (isSupabaseAdminConfigured) {
    const { data: tok } = await supabaseAdmin
      .from('connect_oauth_tokens')
      .select('grant_id, client_id, user_id, organization_id, resource_uri, scopes, expires_at, revoked_at, token_kind')
      .eq('token_hash', tokenHash)
      .eq('token_kind', 'access')
      .maybeSingle();

    if (!tok) return null;

    const [{ data: grant }, { data: client }] = await Promise.all([
      supabaseAdmin.from('connect_oauth_grants').select('revoked_at, approved_scopes').eq('id', tok.grant_id).maybeSingle(),
      supabaseAdmin.from('connect_oauth_clients').select('status, allowed_scopes').eq('client_id', tok.client_id).maybeSingle(),
    ]);

    const tokScopes = normalizeScopes(tok.scopes as string[]);
    const grantScopes = grant ? normalizeScopes(grant.approved_scopes as string[]) : [];
    const clientScopes = client ? normalizeScopes(client.allowed_scopes as string[]) : [];
    const effective = tokScopes.filter((s) => grantScopes.includes(s) && clientScopes.includes(s));

    return {
      grantId: String(tok.grant_id),
      clientId: String(tok.client_id),
      userId: String(tok.user_id),
      organizationId: String(tok.organization_id),
      resourceUri: String(tok.resource_uri),
      scopes: effective,
      expiresAtMs: Date.parse(String(tok.expires_at)),
      revoked: tok.revoked_at !== null,
      grantRevoked: !grant || grant.revoked_at !== null,
      clientActive: Boolean(client && client.status === 'active'),
    };
  }

  const tok = memTokens.get(tokenHash);
  if (!tok || tok.tokenKind !== 'access') return null;
  const grant = memGrants.get(tok.grantId);
  const client = await resolveOAuthClient(tok.clientId);
  const effective = tok.scopes.filter((s) => grant?.approvedScopes.includes(s) && client?.allowedScopes.includes(s));
  return {
    grantId: tok.grantId,
    clientId: tok.clientId,
    userId: tok.userId,
    organizationId: tok.organizationId,
    resourceUri: tok.resourceUri,
    scopes: effective,
    expiresAtMs: tok.expiresAtMs,
    revoked: tok.revokedAt !== null,
    grantRevoked: !grant || grant.revokedAt !== null,
    clientActive: Boolean(client && client.status === 'active'),
  };
}
