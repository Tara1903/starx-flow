/**
 * StarX Flow — Unified First-Party Native Authorization Brokerage (RFC 8252 + PKCE S256)
 *
 * Security invariants:
 * - Zero access tokens, refresh tokens, or OTP token hashes ever appear in browser redirect URLs.
 * - Zero service-role keys leave the server.
 * - First-party native client allowlist with strict per-client redirect URI matching (no wildcards).
 * - Mandatory PKCE S256 + high-entropy CSPRNG state + 180s single-use SHA-256 hashed auth codes.
 * - Dedicated HMAC-SHA256 consent CSRF signing key (never falls back to SUPABASE_SERVICE_ROLE_KEY).
 * - Atomic DB consumption via `consume_native_auth_code` RPC (zero in-memory fallback in production).
 */
import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { deriveSessionKeyHash } from '@/lib/security/trustedClientIp';
import { isValidUuid } from '@/lib/crm/organizationHelper';

export const NATIVE_AUTH_CODE_TTL_SECONDS = 180; // 3 minutes
export const NATIVE_CONSENT_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const NATIVE_PKCE_VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;
export const NATIVE_PKCE_CHALLENGE_RE = /^[A-Za-z0-9\-_]{43,128}$/;
export const NATIVE_STATE_RE = /^[A-Za-z0-9\-._~]{16,256}$/;

export type NativeClientId =
  | 'starx-windows'
  | 'starx-linux'
  | 'starx-macos'
  | 'starx-chromeos'
  | 'starx-android'
  | 'starx-ios';

export type NativeClientPlatform =
  | 'android_phone'
  | 'android_tablet'
  | 'android_foldable'
  | 'chromeos'
  | 'windows'
  | 'linux'
  | 'macos'
  | 'ios_phone'
  | 'ios_tablet';

export type NativeProviderHint = 'starx' | 'google';

export interface NativeClientMeta {
  clientId: NativeClientId;
  displayName: string;
  platformFamily: 'desktop' | 'android' | 'ios' | 'chromeos';
  allowedPlatforms: NativeClientPlatform[];
  allowLoopback: boolean;
  allowedFixedRedirects: string[];
}

const VERIFIED_APP_LINK_CALLBACK = 'https://starx-flow.runs-on.dev/auth/native/callback';
const CUSTOM_SCHEME_CALLBACK = 'starxflow://auth/callback';

export const NATIVE_CLIENT_REGISTRY: Record<NativeClientId, NativeClientMeta> = {
  'starx-windows': {
    clientId: 'starx-windows',
    displayName: 'StarX Flow for Windows',
    platformFamily: 'desktop',
    allowedPlatforms: ['windows'],
    allowLoopback: true,
    allowedFixedRedirects: [],
  },
  'starx-linux': {
    clientId: 'starx-linux',
    displayName: 'StarX Flow for Linux',
    platformFamily: 'desktop',
    allowedPlatforms: ['linux'],
    allowLoopback: true,
    allowedFixedRedirects: [],
  },
  'starx-macos': {
    clientId: 'starx-macos',
    displayName: 'StarX Flow for macOS',
    platformFamily: 'desktop',
    allowedPlatforms: ['macos'],
    allowLoopback: true,
    allowedFixedRedirects: [CUSTOM_SCHEME_CALLBACK],
  },
  'starx-chromeos': {
    clientId: 'starx-chromeos',
    displayName: 'StarX Flow for ChromeOS',
    platformFamily: 'chromeos',
    allowedPlatforms: ['chromeos'],
    allowLoopback: false,
    allowedFixedRedirects: [CUSTOM_SCHEME_CALLBACK, VERIFIED_APP_LINK_CALLBACK],
  },
  'starx-android': {
    clientId: 'starx-android',
    displayName: 'StarX Flow for Android',
    platformFamily: 'android',
    allowedPlatforms: ['android_phone', 'android_tablet', 'android_foldable'],
    allowLoopback: false,
    allowedFixedRedirects: [CUSTOM_SCHEME_CALLBACK, VERIFIED_APP_LINK_CALLBACK],
  },
  'starx-ios': {
    clientId: 'starx-ios',
    displayName: 'StarX Flow for iPhone & iPad',
    platformFamily: 'ios',
    allowedPlatforms: ['ios_phone', 'ios_tablet'],
    allowLoopback: false,
    allowedFixedRedirects: [CUSTOM_SCHEME_CALLBACK, VERIFIED_APP_LINK_CALLBACK],
  },
};

export class NativeAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function derivePkceChallengeS256(verifier: string): string {
  return crypto.createHash('sha256').update(verifier, 'utf8').digest('base64url');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

let cachedDevCsrfSecret: string | null = null;

function resolveNativeAuthSigningSecret(): string {
  const secret =
    process.env.NATIVE_AUTH_SIGNING_SECRET ||
    process.env.CONNECT_OAUTH_SIGNING_SECRET ||
    process.env.OTP_HMAC_SECRET ||
    process.env.ENCRYPTION_KEY ||
    '';
  if (secret.length >= 32) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new NativeAuthError(
      503,
      'NATIVE_AUTH_NOT_CONFIGURED',
      'Native authorization signing secret is not configured.'
    );
  }
  if (!cachedDevCsrfSecret) {
    cachedDevCsrfSecret = crypto.randomBytes(32).toString('base64url');
  }
  return cachedDevCsrfSecret;
}

export interface NativeConsentCsrfPayload {
  userId: string;
  clientId: NativeClientId;
  redirectUri: string;
  stateHash: string;
  codeChallenge: string;
  exp: number;
}

export function signNativeConsentToken(payload: NativeConsentCsrfPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', resolveNativeAuthSigningSecret())
    .update('starx-native-auth-consent-v1:')
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyNativeConsentToken(token: string): NativeConsentCsrfPayload {
  const parts = (token || '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new NativeAuthError(403, 'INVALID_CONSENT_TOKEN', 'Malformed authorization consent token.');
  }
  const expected = crypto
    .createHmac('sha256', resolveNativeAuthSigningSecret())
    .update('starx-native-auth-consent-v1:')
    .update(parts[0])
    .digest('base64url');
  if (!constantTimeEqual(parts[1], expected)) {
    throw new NativeAuthError(403, 'INVALID_CONSENT_TOKEN', 'Authorization consent token signature mismatch.');
  }
  let parsed: NativeConsentCsrfPayload;
  try {
    parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as NativeConsentCsrfPayload;
  } catch {
    throw new NativeAuthError(403, 'INVALID_CONSENT_TOKEN', 'Corrupted authorization consent token.');
  }
  if (!Number.isSafeInteger(parsed.exp) || parsed.exp <= Date.now()) {
    throw new NativeAuthError(403, 'CONSENT_EXPIRED', 'Authorization session expired. Please start sign-in again from the app.');
  }
  return parsed;
}

/**
 * Strictly validates a native OAuth callback URI against the registered client policy.
 * Rejects wildcards, credentials, query strings, fragments, non-loopback HTTP, and privileged ports.
 */
export function validateNativeRedirectUri(clientId: NativeClientId, rawUri: string): string {
  if (!Object.hasOwn(NATIVE_CLIENT_REGISTRY, clientId)) {
    throw new NativeAuthError(400, 'invalid_client', 'Unknown native application client.');
  }
  const client = NATIVE_CLIENT_REGISTRY[clientId];
  const trimmed = (rawUri || '').trim();
  if (!trimmed || trimmed.length > 512 || /[\r\n\t\\]/.test(trimmed)) {
    throw new NativeAuthError(400, 'invalid_redirect_uri', 'Redirect URI is malformed.');
  }
  if (trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('@')) {
    throw new NativeAuthError(400, 'invalid_redirect_uri', 'Redirect URI must not contain query, fragment, or userinfo.');
  }

  if (client.allowedFixedRedirects.includes(trimmed)) {
    return trimmed;
  }

  // Allow local HTTP App Link callback strictly outside production for isolated local tests
  if (
    process.env.NODE_ENV !== 'production' &&
    client.allowedFixedRedirects.includes(VERIFIED_APP_LINK_CALLBACK) &&
    /^http:\/\/127\.0\.0\.1:(?:102[4-9]|10[3-9]\d|1[1-9]\d{2}|[2-9]\d{3}|[1-5]\d{4}|6[0-4]\d{3}|65[0-4]\d{2}|655[0-2]\d|6553[0-5])\/auth\/native\/callback$/.test(trimmed)
  ) {
    return trimmed;
  }

  if (client.allowLoopback) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new NativeAuthError(400, 'invalid_redirect_uri', 'Redirect URI could not be parsed.');
    }
    const isLoopbackHost = parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
    const portNum = Number(parsed.port);
    const validPort = Number.isInteger(portNum) && portNum >= 1024 && portNum <= 65535;
    if (
      parsed.protocol === 'http:' &&
      isLoopbackHost &&
      validPort &&
      parsed.pathname === '/auth/callback' &&
      parsed.search === '' &&
      parsed.hash === '' &&
      parsed.username === '' &&
      parsed.password === ''
    ) {
      return `http://${parsed.hostname}:${portNum}/auth/callback`;
    }
  }

  throw new NativeAuthError(400, 'invalid_redirect_uri', 'Redirect URI is not permitted for this native client.');
}

export interface ValidatedNativeAuthRequest {
  client: NativeClientMeta;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  state: string;
  provider: NativeProviderHint;
  deviceId: string | null;
  deviceLabel: string | null;
  platform: NativeClientPlatform | null;
  appVersion: string | null;
}

export function validateNativeAuthRequest(input: {
  clientId: string;
  redirectUri: string;
  responseType: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state: string;
  provider?: string | null;
  deviceId?: string | null;
  deviceLabel?: string | null;
  platform?: string | null;
  appVersion?: string | null;
}): ValidatedNativeAuthRequest {
  const clientId = (input.clientId || '').trim() as NativeClientId;
  if (!Object.hasOwn(NATIVE_CLIENT_REGISTRY, clientId)) {
    throw new NativeAuthError(400, 'invalid_client', 'Unsupported StarX Flow native client.');
  }
  const client = NATIVE_CLIENT_REGISTRY[clientId];
  if (input.responseType !== 'code') {
    throw new NativeAuthError(400, 'unsupported_response_type', 'Only response_type=code is supported.');
  }
  if (input.codeChallengeMethod !== 'S256') {
    throw new NativeAuthError(400, 'invalid_request', 'PKCE code_challenge_method=S256 is required.');
  }
  const codeChallenge = (input.codeChallenge || '').trim();
  if (!NATIVE_PKCE_CHALLENGE_RE.test(codeChallenge)) {
    throw new NativeAuthError(400, 'invalid_request', 'Valid PKCE S256 code_challenge is required.');
  }
  const state = (input.state || '').trim();
  if (!NATIVE_STATE_RE.test(state)) {
    throw new NativeAuthError(400, 'invalid_request', 'High-entropy OAuth state parameter (16-256 URL-safe chars) is required.');
  }
  const redirectUri = validateNativeRedirectUri(clientId, input.redirectUri);

  const rawProvider = (input.provider || 'starx').trim().toLowerCase();
  const provider: NativeProviderHint = rawProvider === 'google' ? 'google' : 'starx';

  const rawDeviceId = input.deviceId?.trim() || null;
  if (rawDeviceId && (rawDeviceId.length < 8 || rawDeviceId.length > 128 || /[\r\n\t\s]/.test(rawDeviceId))) {
    throw new NativeAuthError(400, 'invalid_request', 'Invalid device_id format.');
  }

  const rawPlatform = input.platform?.trim().toLowerCase() || null;
  let platform: NativeClientPlatform | null = null;
  if (rawPlatform) {
    if (!client.allowedPlatforms.includes(rawPlatform as NativeClientPlatform)) {
      throw new NativeAuthError(400, 'invalid_request', 'Device platform does not match client_id.');
    }
    platform = rawPlatform as NativeClientPlatform;
  }

  const deviceLabel = input.deviceLabel
    ? input.deviceLabel.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) || null
    : null;
  const appVersion = input.appVersion
    ? input.appVersion.replace(/[\r\n\t]+/g, '').trim().slice(0, 40) || null
    : null;

  return {
    client,
    redirectUri,
    codeChallenge,
    codeChallengeMethod: 'S256',
    state,
    provider,
    deviceId: rawDeviceId,
    deviceLabel,
    platform,
    appVersion,
  };
}

export function buildNativeCallbackUrl(redirectUri: string, params: Record<string, string>): string {
  const qs = new URLSearchParams(params).toString();
  return `${redirectUri}?${qs}`;
}

export function resolveSupabasePublicConfig(): { url: string; anonKey: string } {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) {
    throw new NativeAuthError(503, 'AUTH_PROVIDER_UNCONFIGURED', 'Supabase public auth configuration is missing on the server.');
  }
  return { url, anonKey };
}

// Local dev / unit-test memory store ONLY when Supabase Admin is unconfigured outside production.
interface MemoryNativeAuthCode {
  codeHash: string;
  clientId: NativeClientId;
  userId: string;
  organizationId: string | null;
  redirectUri: string;
  codeChallenge: string;
  stateHash: string;
  deviceId: string | null;
  deviceLabel: string | null;
  platform: NativeClientPlatform | null;
  appVersion: string | null;
  providerUsed: NativeProviderHint;
  expiresAtMs: number;
  consumedAtMs: number | null;
}

const memNativeCodes = new Map<string, MemoryNativeAuthCode>();

export function clearMemoryNativeAuthCodesForTest(): void {
  memNativeCodes.clear();
}

export async function issueNativeAuthCode(input: {
  clientId: NativeClientId;
  userId: string;
  organizationId: string | null;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  deviceId?: string | null;
  deviceLabel?: string | null;
  platform?: NativeClientPlatform | null;
  appVersion?: string | null;
  providerUsed: NativeProviderHint;
}): Promise<{ code: string; expiresAt: string }> {
  const rawCode = `sxna_${crypto.randomBytes(32).toString('base64url')}`;
  const codeHash = sha256Hex(rawCode);
  const stateHash = sha256Hex(input.state);
  const now = Date.now();
  const expiresAtIso = new Date(now + NATIVE_AUTH_CODE_TTL_SECONDS * 1000).toISOString();

  if (isSupabaseAdminConfigured) {
    const { error } = await supabaseAdmin.from('native_auth_codes').insert({
      code_hash: codeHash,
      client_id: input.clientId,
      user_id: input.userId,
      organization_id: input.organizationId,
      redirect_uri: input.redirectUri,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
      state_hash: stateHash,
      device_id: input.deviceId ?? null,
      device_label: input.deviceLabel ?? null,
      platform: input.platform ?? null,
      app_version: input.appVersion ?? null,
      provider_used: input.providerUsed,
      expires_at: expiresAtIso,
    });
    if (error) {
      throw new NativeAuthError(503, 'CODE_PERSISTENCE_FAILED', 'Could not create authorization code. Ensure latest auth migration is applied.');
    }
    return { code: rawCode, expiresAt: expiresAtIso };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new NativeAuthError(503, 'AUTH_STORE_UNAVAILABLE', 'Authorization store is unavailable.');
  }

  memNativeCodes.set(codeHash, {
    codeHash,
    clientId: input.clientId,
    userId: input.userId,
    organizationId: input.organizationId,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    stateHash,
    deviceId: input.deviceId ?? null,
    deviceLabel: input.deviceLabel ?? null,
    platform: input.platform ?? null,
    appVersion: input.appVersion ?? null,
    providerUsed: input.providerUsed,
    expiresAtMs: now + NATIVE_AUTH_CODE_TTL_SECONDS * 1000,
    consumedAtMs: null,
  });
  return { code: rawCode, expiresAt: expiresAtIso };
}

export interface ConsumedNativeAuthCode {
  userId: string;
  organizationId: string | null;
  deviceId: string | null;
  deviceLabel: string | null;
  platform: NativeClientPlatform | null;
  appVersion: string | null;
  providerUsed: NativeProviderHint;
}

export async function consumeNativeAuthCode(input: {
  code: string;
  clientId: NativeClientId;
  redirectUri: string;
  codeVerifier: string;
}): Promise<ConsumedNativeAuthCode> {
  if (!input.code || !input.code.startsWith('sxna_') || input.code.length > 128) {
    throw new NativeAuthError(400, 'invalid_grant', 'Authorization code is malformed.');
  }
  if (!NATIVE_PKCE_VERIFIER_RE.test(input.codeVerifier || '')) {
    throw new NativeAuthError(400, 'invalid_grant', 'PKCE code_verifier is invalid.');
  }
  const codeHash = sha256Hex(input.code);
  const computedChallenge = derivePkceChallengeS256(input.codeVerifier);

  if (isSupabaseAdminConfigured) {
    const { data, error } = await supabaseAdmin.rpc('consume_native_auth_code', {
      p_code_hash: codeHash,
      p_client_id: input.clientId,
      p_redirect_uri: input.redirectUri,
      p_computed_challenge: computedChallenge,
    });
    if (error) {
      throw new NativeAuthError(503, 'AUTH_STORE_UNAVAILABLE', 'Could not verify authorization code.');
    }
    const res = (data || {}) as {
      ok?: boolean;
      reason?: string;
      userId?: string;
      organizationId?: string | null;
      deviceId?: string | null;
      deviceLabel?: string | null;
      platform?: NativeClientPlatform | null;
      appVersion?: string | null;
      providerUsed?: NativeProviderHint;
    };
    if (!res.ok || !res.userId) {
      const reasonMap: Record<string, string> = {
        already_consumed: 'Authorization code was already used (replay blocked).',
        expired: 'Authorization code expired. Please sign in again.',
        client_mismatch: 'Authorization code does not belong to this app.',
        redirect_mismatch: 'Redirect URI mismatch.',
        pkce_mismatch: 'PKCE verification failed.',
      };
      const reasonKey = res.reason || '';
      const msg = Object.hasOwn(reasonMap, reasonKey) ? reasonMap[reasonKey] : 'Invalid authorization code.';
      throw new NativeAuthError(400, 'invalid_grant', msg);
    }
    return {
      userId: res.userId,
      organizationId: res.organizationId ?? null,
      deviceId: res.deviceId ?? null,
      deviceLabel: res.deviceLabel ?? null,
      platform: res.platform ?? null,
      appVersion: res.appVersion ?? null,
      providerUsed: res.providerUsed === 'google' ? 'google' : 'starx',
    };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new NativeAuthError(503, 'AUTH_STORE_UNAVAILABLE', 'Authorization store is unavailable.');
  }

  const row = memNativeCodes.get(codeHash);
  if (!row) throw new NativeAuthError(400, 'invalid_grant', 'Invalid authorization code.');
  if (row.consumedAtMs !== null) {
    throw new NativeAuthError(400, 'invalid_grant', 'Authorization code was already used (replay blocked).');
  }
  row.consumedAtMs = Date.now();
  if (row.expiresAtMs <= row.consumedAtMs) {
    throw new NativeAuthError(400, 'invalid_grant', 'Authorization code expired. Please sign in again.');
  }
  if (row.clientId !== input.clientId || row.redirectUri !== input.redirectUri || !constantTimeEqual(row.codeChallenge, computedChallenge)) {
    throw new NativeAuthError(400, 'invalid_grant', 'Authorization code verification failed.');
  }
  return {
    userId: row.userId,
    organizationId: row.organizationId,
    deviceId: row.deviceId,
    deviceLabel: row.deviceLabel,
    platform: row.platform,
    appVersion: row.appVersion,
    providerUsed: row.providerUsed,
  };
}

export async function mintSupabaseSessionForUser(params: {
  email: string;
}): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: string;
}> {
  const { url, anonKey } = resolveSupabasePublicConfig();
  const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email: params.email,
  });
  if (linkErr || !linkData?.properties?.hashed_token) {
    throw new NativeAuthError(503, 'SESSION_MINT_FAILED', 'Could not issue native session.');
  }

  const verifyRes = await fetch(`${url}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
    },
    body: JSON.stringify({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink',
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (!verifyRes.ok) {
    throw new NativeAuthError(503, 'SESSION_EXCHANGE_FAILED', 'Could not synchronize session with authentication provider.');
  }
  const tokens = (await verifyRes.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    token_type?: string;
  } | null;
  if (!tokens?.access_token || !tokens?.refresh_token || !tokens?.expires_in) {
    throw new NativeAuthError(503, 'SESSION_INCOMPLETE', 'Authentication provider returned an incomplete session.');
  }
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresIn: Math.min(86400, Math.max(60, Number(tokens.expires_in) || 3600)),
    tokenType: 'bearer',
  };
}

export async function verifyWorkspaceMembershipAndProfile(params: {
  userId: string;
  organizationId: string | null;
}): Promise<{
  user: {
    id: string;
    email: string;
    name: string;
    businessName: string;
    businessType: string;
    role: 'owner' | 'admin' | 'agent';
    onboardingComplete: boolean;
    organizationId: string;
  };
  organizationId: string | null;
}> {
  const { data: userRes, error: userErr } = await supabaseAdmin.auth.admin.getUserById(params.userId);
  if (userErr || !userRes?.user?.email) {
    throw new NativeAuthError(401, 'USER_NOT_FOUND', 'Account is no longer available.');
  }
  const authUser = userRes.user;
  const bannedUntil = (authUser as { banned_until?: string | null }).banned_until;
  if (bannedUntil && new Date(bannedUntil).getTime() > Date.now()) {
    throw new NativeAuthError(403, 'ACCOUNT_SUSPENDED', 'This account is currently suspended.');
  }

  const { data: memberships, error: memErr } = await supabaseAdmin
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', params.userId)
    .order('created_at', { ascending: true });
  if (memErr) {
    throw new NativeAuthError(503, 'MEMBERSHIP_CHECK_FAILED', 'Could not verify workspace membership.');
  }
  const rows = memberships || [];
  let effectiveOrgUuid: string | null = null;
  let resolvedRole: 'owner' | 'admin' | 'agent' = 'owner';

  if (rows.length > 0) {
    const match = params.organizationId
      ? rows.find((r) => r.organization_id === params.organizationId)
      : rows[0];
    if (!match) {
      throw new NativeAuthError(403, 'MEMBERSHIP_REVOKED', 'Access to the selected workspace is no longer permitted.');
    }
    effectiveOrgUuid = String(match.organization_id);
    resolvedRole = match.role === 'owner' ? 'owner' : match.role === 'admin' ? 'admin' : 'agent';
  } else if (params.organizationId && params.organizationId !== params.userId) {
    throw new NativeAuthError(403, 'MEMBERSHIP_REVOKED', 'Access to the selected workspace is no longer permitted.');
  }

  const effectiveOrgId = effectiveOrgUuid ?? params.userId;
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('owner_name, business_name, business_type, onboarding_complete')
    .eq('id', params.userId)
    .maybeSingle();

  let businessName = String(profile?.business_name || '');
  if (effectiveOrgUuid) {
    const { data: org, error: orgErr } = await supabaseAdmin
      .from('organizations')
      .select('name, status')
      .eq('id', effectiveOrgUuid)
      .maybeSingle();
    if (orgErr) {
      throw new NativeAuthError(503, 'WORKSPACE_CHECK_FAILED', 'Could not verify workspace status.');
    }
    if (org?.status === 'suspended') {
      throw new NativeAuthError(403, 'WORKSPACE_SUSPENDED', 'This workspace is currently suspended.');
    }
    if (org?.name) businessName = String(org.name);
  }

  return {
    organizationId: effectiveOrgUuid,
    user: {
      id: params.userId,
      email: authUser.email || '',
      name: String(profile?.owner_name || authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'User'),
      businessName: businessName || 'Personal Workspace',
      businessType: String(profile?.business_type || 'General'),
      role: resolvedRole,
      onboardingComplete: Boolean(profile?.onboarding_complete),
      organizationId: effectiveOrgId,
    },
  };
}

/** Best-effort local GoTrue session sign-out when rejecting a minted/refreshed revoked session. */
export async function revokeSupabaseSessionLocal(accessToken: string): Promise<void> {
  if (!isSupabaseAdminConfigured || !accessToken) return;
  try {
    if (typeof supabaseAdmin.auth.admin.signOut === 'function') {
      await supabaseAdmin.auth.admin.signOut(accessToken, 'local');
    }
  } catch {
    // Best-effort revocation; caller still fails closed with HTTP 403.
  }
}

/** Pre-mint check so revoked devices never mint an orphaned GoTrue session. */
export async function assertNativeDeviceNotRevoked(params: {
  userId: string;
  deviceId: string | null;
}): Promise<void> {
  if (!isSupabaseAdminConfigured || !params.deviceId) return;
  const { data: existingRows, error: lookupErr } = await supabaseAdmin
    .from('native_device_sessions')
    .select('revoked_at')
    .eq('user_id', params.userId)
    .eq('device_id', params.deviceId);
  if (lookupErr) {
    const tableMissing = lookupErr.code === '42P01' || lookupErr.code === 'PGRST205';
    if (tableMissing && process.env.NODE_ENV !== 'production') return;
    throw new NativeAuthError(503, 'DEVICE_CHECK_FAILED', 'Could not verify device registration state.');
  }
  if ((existingRows || []).some((r) => Boolean(r.revoked_at))) {
    throw new NativeAuthError(403, 'DEVICE_REVOKED', 'This device has been remotely revoked.');
  }
}

/** Registration & session binding during code exchange (fails closed on revoked devices and prod schema gaps). */
export async function registerAndBindNativeDevice(params: {
  accessToken: string;
  userId: string;
  organizationId: string | null;
  deviceId: string | null;
  deviceLabel: string | null;
  platform: NativeClientPlatform | null;
  appVersion: string | null;
}): Promise<{ deviceRegistered: boolean; sessionBound: boolean }> {
  if (!isSupabaseAdminConfigured || !params.deviceId) {
    return { deviceRegistered: false, sessionBound: false };
  }
  const orgId = params.organizationId && isValidUuid(params.organizationId) && params.organizationId !== params.userId
    ? params.organizationId
    : null;
  const nowIso = new Date().toISOString();

  // Check revocation across ALL workspaces whenever deviceId is present (even if platform was omitted)
  const { data: existingRows, error: lookupErr } = await supabaseAdmin
    .from('native_device_sessions')
    .select('id, organization_id, revoked_at')
    .eq('user_id', params.userId)
    .eq('device_id', params.deviceId);

  if (lookupErr) {
    const tableMissing = lookupErr.code === '42P01' || lookupErr.code === 'PGRST205';
    if (tableMissing && process.env.NODE_ENV !== 'production') {
      return { deviceRegistered: false, sessionBound: false };
    }
    throw new NativeAuthError(503, 'DEVICE_CHECK_FAILED', 'Could not verify device registration state.');
  }

  if ((existingRows || []).some((r) => Boolean(r.revoked_at))) {
    throw new NativeAuthError(403, 'DEVICE_REVOKED', 'This device has been remotely revoked.');
  }

  // Only register/update metadata row if platform is supplied; still bind session if device row exists
  let deviceRegistered = false;
  const existingSameScope = (existingRows || []).find((r) =>
    orgId === null ? r.organization_id === null : r.organization_id === orgId
  );
  if (params.platform) {
    if (existingSameScope) {
      const { error: updErr } = await supabaseAdmin
        .from('native_device_sessions')
        .update({
          platform: params.platform,
          device_label: params.deviceLabel,
          app_version: params.appVersion,
          last_seen_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', existingSameScope.id);
      if (updErr) {
        throw new NativeAuthError(503, 'DEVICE_UPDATE_FAILED', 'Could not update device registration.');
      }
      deviceRegistered = true;
    } else if ((existingRows || []).length > 0) {
      // Table enforces UNIQUE (user_id, device_id) across workspaces
      throw new NativeAuthError(409, 'DEVICE_ORG_CONFLICT', 'This device ID is already registered to another workspace.');
    } else {
      const { error: insErr } = await supabaseAdmin.from('native_device_sessions').insert({
        user_id: params.userId,
        organization_id: orgId,
        device_id: params.deviceId,
        platform: params.platform,
        device_label: params.deviceLabel,
        app_version: params.appVersion,
        scope: 'full_os',
        last_seen_at: nowIso,
        updated_at: nowIso,
      });
      if (insErr?.code === '23505') {
        throw new NativeAuthError(409, 'DEVICE_ORG_CONFLICT', 'This device ID is already registered to another workspace.');
      }
      if (insErr) {
        throw new NativeAuthError(503, 'DEVICE_REGISTER_FAILED', 'Could not register device session.');
      }
      deviceRegistered = true;
    }
  } else {
    deviceRegistered = Boolean(existingSameScope);
  }

  const sessionKeyHash = deriveSessionKeyHash(params.accessToken);
  if (!sessionKeyHash) return { deviceRegistered, sessionBound: false };

  const { data: bindRes, error: bindErr } = await supabaseAdmin.rpc('bind_native_session_device', {
    p_session_key_hash: sessionKeyHash,
    p_user_id: params.userId,
    p_organization_id: orgId,
    p_device_id: params.deviceId,
  });
  const rpcMissing = bindErr?.code === '42883' || bindErr?.code === 'PGRST202';
  if (bindErr) {
    if (rpcMissing && process.env.NODE_ENV !== 'production') {
      return { deviceRegistered, sessionBound: false };
    }
    throw new NativeAuthError(503, 'SESSION_BIND_FAILED', 'Could not bind native session to device.');
  }
  if (bindRes && typeof bindRes === 'object' && !(bindRes as { ok?: boolean }).ok) {
    throw new NativeAuthError(403, 'DEVICE_REVOKED', 'Session could not be bound to this device.');
  }
  return { deviceRegistered, sessionBound: true };
}

export async function checkNativeRateLimit(
  bucket: string,
  ipHash: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  if (!isSupabaseAdminConfigured) return { allowed: true, retryAfterSeconds: 0 };
  const { data, error } = await supabaseAdmin.rpc('check_and_record_native_rate_limit', {
    p_bucket: bucket,
    p_key_hash: ipHash,
    p_max_requests: maxRequests,
    p_window_s: windowSeconds,
  });
  const rpcMissing = error?.code === '42883' || error?.code === 'PGRST202';
  if (error) {
    if (process.env.NODE_ENV === 'production') {
      throw new NativeAuthError(503, 'RATE_LIMIT_UNAVAILABLE', 'Rate limit service temporarily unavailable.');
    }
    if (rpcMissing) return { allowed: true, retryAfterSeconds: 0 };
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const parsed = (data || {}) as { allowed?: boolean; retryAfterSeconds?: number };
  return {
    allowed: Boolean(parsed.allowed ?? true),
    retryAfterSeconds: Math.max(1, Number(parsed.retryAfterSeconds ?? 60)),
  };
}
