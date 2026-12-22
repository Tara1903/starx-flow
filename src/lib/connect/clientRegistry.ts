/**
 * StarX Connect V1 — OAuth 2.1 Client Registry, CIMD (SSRF-guarded) & Strict DCR
 *
 * Security invariants (D-C02):
 *  - Zero wildcard redirect URIs (unlike legacy Sales oauthServer).
 *  - Exact redirect URI string matching only.
 *  - RFC 8252 loopback (http://127.0.0.1:<port>/... or http://localhost:<port>/...) allowed for CLI/IDE hosts.
 *  - All HTTPS CIMD fetches execute strictly through workforce/egressGuard.ts
 *    (DNS pinning, IPv4/IPv6 private/metadata CIDR block, max 3 hops, 16 KiB cap, 5s timeout).
 *  - Registered client display names are NEVER trusted to claim verified partner status!
 */
import crypto from 'node:crypto';
import { z } from 'zod';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { safeEgressFetch, type EgressOptions } from '@/lib/workforce/egressGuard';
import {
  CONNECT_SCOPES,
  ConnectError,
  normalizeScopes,
  randomToken,
  sha256Hex,
  type ConnectScope,
} from './contracts';

export interface ConnectOAuthClient {
  clientId: string;
  clientKind: 'preregistered' | 'cimd' | 'dcr';
  clientName: string;
  verifiedOrigin: string | null;
  logoUrl: string | null;
  redirectUris: string[];
  allowedScopes: ConnectScope[];
  tokenEndpointAuthMethod: 'none' | 'client_secret_post';
  clientSecretHash: string | null;
  status: 'active' | 'suspended' | 'revoked';
  trustTier: 'verified_partner' | 'cimd_verified' | 'unverified_dcr';
  metadataFetchedAt: string | null;
}

const CimdMetadataSchema = z.object({
  client_id: z.string().url().max(512),
  client_name: z.string().trim().min(2).max(120),
  redirect_uris: z.array(z.string().url().max(512)).min(1).max(5),
  logo_uri: z.string().url().max(512).optional(),
  scope: z.string().max(1024).optional(),
  token_endpoint_auth_method: z.enum(['none', 'client_secret_post']).optional().default('none'),
  grant_types: z.array(z.string()).optional(),
});

const DcrRequestSchema = z
  .object({
    client_name: z.string().trim().min(2).max(120),
    redirect_uris: z.array(z.string().url().max(512)).min(1).max(5),
    scope: z.string().max(1024).optional(),
    logo_uri: z.string().url().max(512).optional(),
    token_endpoint_auth_method: z.enum(['none', 'client_secret_post']).optional().default('none'),
    grant_types: z.array(z.string()).optional(),
    response_types: z.array(z.string()).optional(),
  })
  .strict();

const memClients = new Map<string, ConnectOAuthClient>();

/** Strict RFC-compliant redirect URI validation — ZERO wildcards! */
export function validateRedirectUri(rawUri: string): string {
  if (!rawUri || rawUri.length > 512) {
    throw new ConnectError(400, 'invalid_redirect_uri', 'Redirect URI length invalid.');
  }
  if (rawUri.includes('*')) {
    throw new ConnectError(400, 'invalid_redirect_uri', 'Wildcard redirect URIs are strictly forbidden.');
  }
  let u: URL;
  try {
    u = new URL(rawUri);
  } catch {
    throw new ConnectError(400, 'invalid_redirect_uri', 'Malformed redirect URI.');
  }
  if (u.hash) {
    throw new ConnectError(400, 'invalid_redirect_uri', 'Redirect URI must not contain a fragment (#).');
  }
  if (u.username || u.password) {
    throw new ConnectError(400, 'invalid_redirect_uri', 'Redirect URI must not contain embedded credentials.');
  }
  const lowerProto = u.protocol.toLowerCase();
  if (lowerProto === 'http:') {
    // RFC 8252 Section 7.3 — loopback only for native/CLI/IDE hosts!
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost' && u.hostname !== '[::1]') {
      throw new ConnectError(400, 'invalid_redirect_uri', 'Plain HTTP redirect URIs are permitted only on loopback (127.0.0.1, localhost, [::1]).');
    }
    return rawUri;
  }
  if (lowerProto !== 'https:') {
    throw new ConnectError(400, 'invalid_redirect_uri', `Unsupported redirect URI scheme: ${u.protocol}`);
  }
  if (!u.hostname || u.hostname.endsWith('.local') || u.hostname.endsWith('.internal')) {
    throw new ConnectError(400, 'invalid_redirect_uri', 'Redirect URI hostname is not permitted.');
  }
  return rawUri;
}

export function isCimdClientId(clientId: string): boolean {
  if (!clientId.startsWith('https://')) return false;
  try {
    const u = new URL(clientId);
    return u.protocol === 'https:' && !u.hash && !u.username && !u.password && u.pathname.length > 1;
  } catch {
    return false;
  }
}

export async function registerDcrClient(
  rawBody: unknown,
  ipHash: string
): Promise<{ client: ConnectOAuthClient; clientSecret?: string }> {
  const parsed = DcrRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new ConnectError(400, 'invalid_client_metadata', parsed.error.issues[0]?.message || 'Invalid OAuth client metadata.');
  }
  const data = parsed.data;
  if (data.grant_types?.some((g) => g !== 'authorization_code' && g !== 'refresh_token')) {
    throw new ConnectError(400, 'unsupported_grant_type', 'Only authorization_code and refresh_token grants are supported.');
  }
  if (data.response_types?.some((r) => r !== 'code')) {
    throw new ConnectError(400, 'unsupported_response_type', 'Only code response_type is supported.');
  }

  const redirectUris = Array.from(new Set(data.redirect_uris.map(validateRedirectUri)));
  const logoUrl = data.logo_uri && data.logo_uri.startsWith('https://') ? data.logo_uri : null;
  const requestedScopes = data.scope ? normalizeScopes(data.scope) : [...CONNECT_SCOPES];
  if (data.scope && requestedScopes.length === 0) {
    throw new ConnectError(400, 'invalid_scope', 'No valid Connect scopes requested.');
  }

  const clientId = randomToken('sxc_cli_', 16);
  const rawSecret = data.token_endpoint_auth_method === 'client_secret_post' ? randomToken('sxc_sec_', 24) : undefined;
  const secretHash = rawSecret ? sha256Hex(rawSecret) : null;

  const client: ConnectOAuthClient = {
    clientId,
    clientKind: 'dcr',
    clientName: data.client_name,
    verifiedOrigin: null,
    logoUrl,
    redirectUris,
    allowedScopes: requestedScopes,
    tokenEndpointAuthMethod: data.token_endpoint_auth_method,
    clientSecretHash: secretHash,
    status: 'active',
    trustTier: 'unverified_dcr', // NEVER auto-trusted by display name!
    metadataFetchedAt: null,
  };

  if (isSupabaseAdminConfigured) {
    const { error } = await supabaseAdmin.from('connect_oauth_clients').insert({
      client_id: client.clientId,
      client_kind: client.clientKind,
      client_name: client.clientName,
      verified_origin: null,
      logo_url: client.logoUrl,
      redirect_uris: client.redirectUris,
      allowed_scopes: client.allowedScopes,
      token_endpoint_auth_method: client.tokenEndpointAuthMethod,
      client_secret_hash: client.clientSecretHash,
      status: 'active',
      trust_tier: 'unverified_dcr',
      created_by_ip_hash: ipHash,
    });
    if (error) {
      throw new ConnectError(500, 'CLIENT_REGISTRATION_FAILED', 'Failed to persist OAuth client.');
    }
  } else {
    memClients.set(client.clientId, client);
  }

  return { client, clientSecret: rawSecret };
}

export async function fetchAndCacheCimdClient(
  clientIdUrl: string,
  egressOpts?: Pick<EgressOptions, 'dnsResolver' | 'allowTestLoopback'>
): Promise<ConnectOAuthClient> {
  if (!isCimdClientId(clientIdUrl)) {
    throw new ConnectError(400, 'invalid_client', 'Invalid CIMD client_id URL.');
  }

  const expectedOrigin = new URL(clientIdUrl).origin;
  let resp;
  try {
    resp = await safeEgressFetch(clientIdUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      timeoutMs: 5000,
      maxResponseBytes: 16 * 1024, // 16 KiB cap prevents payload bombs!
      maxRedirects: 2,
      dnsResolver: egressOpts?.dnsResolver,
      allowTestLoopback: egressOpts?.allowTestLoopback,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'CIMD metadata retrieval blocked.';
    throw new ConnectError(400, 'invalid_client_metadata', `CIMD fetch rejected: ${msg}`);
  }

  // Ensure redirect did not leave the original origin (prevents cross-origin metadata spoofing)
  if (new URL(resp.finalUrl).origin !== expectedOrigin) {
    throw new ConnectError(400, 'invalid_client_metadata', 'CIMD document redirected across origins; rejected.');
  }
  if (resp.status !== 200) {
    throw new ConnectError(400, 'invalid_client_metadata', `CIMD metadata returned HTTP ${resp.status}.`);
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(resp.bodyText);
  } catch {
    throw new ConnectError(400, 'invalid_client_metadata', 'CIMD metadata is not valid JSON.');
  }

  const parsed = CimdMetadataSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new ConnectError(400, 'invalid_client_metadata', parsed.error.issues[0]?.message || 'Invalid CIMD schema.');
  }
  if (parsed.data.client_id !== clientIdUrl) {
    throw new ConnectError(400, 'invalid_client_metadata', 'CIMD client_id field must match the document URL exactly.');
  }

  const redirectUris = Array.from(new Set(parsed.data.redirect_uris.map(validateRedirectUri)));
  const scopes = parsed.data.scope ? normalizeScopes(parsed.data.scope) : [...CONNECT_SCOPES];
  const nowIso = new Date().toISOString();

  const client: ConnectOAuthClient = {
    clientId: clientIdUrl,
    clientKind: 'cimd',
    clientName: parsed.data.client_name,
    verifiedOrigin: expectedOrigin,
    logoUrl: parsed.data.logo_uri && parsed.data.logo_uri.startsWith('https://') ? parsed.data.logo_uri : null,
    redirectUris,
    allowedScopes: scopes,
    tokenEndpointAuthMethod: 'none', // CIMD public clients use PKCE S256
    clientSecretHash: null,
    status: 'active',
    trustTier: 'cimd_verified',
    metadataFetchedAt: nowIso,
  };

  if (isSupabaseAdminConfigured) {
    await supabaseAdmin.from('connect_oauth_clients').upsert(
      {
        client_id: client.clientId,
        client_kind: 'cimd',
        client_name: client.clientName,
        verified_origin: client.verifiedOrigin,
        logo_url: client.logoUrl,
        redirect_uris: client.redirectUris,
        allowed_scopes: client.allowedScopes,
        token_endpoint_auth_method: 'none',
        status: 'active',
        trust_tier: 'cimd_verified',
        metadata_fetched_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'client_id' }
    );
  } else {
    memClients.set(client.clientId, client);
  }

  return client;
}

function mapClientRow(row: Record<string, unknown>): ConnectOAuthClient {
  return {
    clientId: String(row.client_id),
    clientKind: row.client_kind as ConnectOAuthClient['clientKind'],
    clientName: String(row.client_name),
    verifiedOrigin: row.verified_origin ? String(row.verified_origin) : null,
    logoUrl: row.logo_url ? String(row.logo_url) : null,
    redirectUris: Array.isArray(row.redirect_uris) ? row.redirect_uris.map(String) : [],
    allowedScopes: normalizeScopes(Array.isArray(row.allowed_scopes) ? row.allowed_scopes.map(String) : []),
    tokenEndpointAuthMethod: (row.token_endpoint_auth_method === 'client_secret_post' ? 'client_secret_post' : 'none'),
    clientSecretHash: row.client_secret_hash ? String(row.client_secret_hash) : null,
    status: (row.status as ConnectOAuthClient['status']) || 'active',
    trustTier: (row.trust_tier as ConnectOAuthClient['trustTier']) || 'unverified_dcr',
    metadataFetchedAt: row.metadata_fetched_at ? String(row.metadata_fetched_at) : null,
  };
}

export async function resolveOAuthClient(
  clientId: string,
  egressOpts?: Pick<EgressOptions, 'dnsResolver' | 'allowTestLoopback'>
): Promise<ConnectOAuthClient | null> {
  if (!clientId || clientId.length > 512) return null;

  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('connect_oauth_clients')
      .select('*')
      .eq('client_id', clientId)
      .maybeSingle();

    if (data) {
      const rec = mapClientRow(data as Record<string, unknown>);
      // Revalidate CIMD cache after 1 hour
      if (rec.clientKind === 'cimd' && rec.status === 'active') {
        const fetchedMs = rec.metadataFetchedAt ? Date.parse(rec.metadataFetchedAt) : 0;
        if (Date.now() - fetchedMs > 3600_000) {
          return fetchAndCacheCimdClient(clientId, egressOpts);
        }
      }
      return rec;
    }
  } else {
    const mem = memClients.get(clientId);
    if (mem) return mem;
  }

  if (isCimdClientId(clientId)) {
    return fetchAndCacheCimdClient(clientId, egressOpts);
  }
  return null;
}

export function verifyClientSecret(client: ConnectOAuthClient, presentedSecret: string | undefined): boolean {
  if (client.tokenEndpointAuthMethod === 'none') return true;
  if (!presentedSecret || !client.clientSecretHash) return false;
  const computed = sha256Hex(presentedSecret);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(client.clientSecretHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function seedTestOAuthClient(client: ConnectOAuthClient): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seedTestOAuthClient is prohibited in production.');
  }
  memClients.set(client.clientId, client);
}

export function clearMemoryClientsForTest(): void {
  memClients.clear();
}
