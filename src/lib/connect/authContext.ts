/**
 * StarX Connect V1 — 12-Way Effective Authorization Resolver
 *
 * Authenticates inbound Bearer tokens (OAuth access token `sxc_at_*` OR
 * workspace-scoped developer key `sxf_dev_*`) and enforces the restrictive
 * intersection of client, grant, user membership, role, entitlements, and revocation.
 */
import type { NextRequest } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  loadOrganizationEntitlements,
  resolveEntitlementsFromSnapshot,
  type EntitlementsSnapshotPayload,
} from '@/lib/entitlements/enforceEntitlement';
import {
  ConnectError,
  expectedConnectMcpResource,
  getCanonicalOrigin,
  hasQueryStringToken,
  hashClientIp,
  normalizeScopes,
  sha256Hex,
  type ConnectScope,
} from './contracts';
import { lookupAccessTokenRecord } from './oauthServer';
import { verifyWorkspaceApiKey } from './developerKeys';
import { admitConnectRateLimit, enforceRateLimitOrThrow, type RateLimitResult } from './rateLimit';
import { getConnectGateState } from './flags';

export interface ConnectPrincipal {
  authKind: 'oauth' | 'api_key';
  actorType: 'external_oauth_client' | 'developer_api_key';
  userId: string;
  organizationId: string;
  role: string;
  clientId: string;
  grantId: string | null;
  apiKeyId: string | null;
  scopes: Set<ConnectScope>;
  planId: string;
  isReadOnly: boolean;
  rateLimitRpm: number;
  ipHash: string;
}

const ROLE_SCOPE_CEILINGS: Record<string, 'all' | 'write_no_admin' | 'read_only'> = {
  owner: 'all',
  admin: 'all',
  manager: 'write_no_admin',
  staff: 'write_no_admin',
  member: 'write_no_admin',
  viewer: 'read_only',
};

function intersectWithRole(scopes: ConnectScope[], role: string): Set<ConnectScope> {
  const mode = ROLE_SCOPE_CEILINGS[role.toLowerCase()] ?? 'read_only';
  const out = new Set<ConnectScope>();
  for (const s of scopes) {
    if (mode === 'all') {
      out.add(s);
    } else if (mode === 'write_no_admin') {
      if (s !== 'workspace:configure' && s !== 'integrations:configure') out.add(s);
    } else {
      if (s.endsWith(':read')) out.add(s);
    }
  }
  return out;
}

const PRE_AUTH_FAIL_WINDOW_MS = 60_000;
const PRE_AUTH_FAIL_LIMIT = 30;
const PRE_AUTH_BUCKET_CAP = 4096;
const preAuthFailuresByIp = new Map<string, { count: number; resetAt: number }>();

// Bounded per-isolate pre-auth failure throttle (zero DB cost; blocks invalid-token read floods per IP
// without penalizing legitimate clients sharing a NAT IP. Distributed floods require edge/WAF rules.)
export function checkPreAuthIpThrottle(ipHash: string): void {
  const now = Date.now();
  const entry = preAuthFailuresByIp.get(ipHash);
  if (!entry) return;
  if (entry.resetAt <= now) {
    preAuthFailuresByIp.delete(ipHash);
    return;
  }
  if (entry.count >= PRE_AUTH_FAIL_LIMIT) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    throw new ConnectError(429, 'RATE_LIMITED', `Too many invalid authentication attempts. Retry after ${retryAfter}s.`, {
      retryable: true,
      details: { limit: PRE_AUTH_FAIL_LIMIT, retryAfterSeconds: retryAfter },
    });
  }
}

function recordPreAuthIpFailure(ipHash: string): void {
  const now = Date.now();
  if (preAuthFailuresByIp.size >= PRE_AUTH_BUCKET_CAP) {
    for (const [k, v] of preAuthFailuresByIp.entries()) {
      if (v.resetAt <= now) preAuthFailuresByIp.delete(k);
    }
    if (preAuthFailuresByIp.size >= PRE_AUTH_BUCKET_CAP) return;
  }
  const existing = preAuthFailuresByIp.get(ipHash);
  if (!existing || existing.resetAt <= now) {
    preAuthFailuresByIp.set(ipHash, { count: 1, resetAt: now + PRE_AUTH_FAIL_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function clearPreAuthIpThrottleForTest(): void {
  preAuthFailuresByIp.clear();
}

export async function authenticateConnectRequest(
  req: Request | NextRequest,
  options?: { transport?: 'mcp' | 'rest'; requireScope?: ConnectScope }
): Promise<ConnectPrincipal> {
  if (hasQueryStringToken(req)) {
    throw new ConnectError(400, 'INVALID_TOKEN_TRANSPORT', 'Tokens in URL query strings are forbidden; use Authorization: Bearer header.');
  }

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new ConnectError(401, 'MISSING_BEARER_TOKEN', 'Authorization: Bearer token is required.');
  }
  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (!rawToken || rawToken.length > 512) {
    throw new ConnectError(401, 'INVALID_TOKEN', 'Bearer token is malformed.');
  }

  const ipHash = hashClientIp(req);
  const origin = getCanonicalOrigin(req);
  const expectedRes = expectedConnectMcpResource(origin);
  const transport = options?.transport ?? 'mcp';

  // Enforce env kill switch uniformly BEFORE token prefix branching (prevents 401 leak when disabled!)
  if (isSupabaseAdminConfigured) {
    const envGlobal = process.env.CONNECT_ENABLED === 'true';
    const envKind = transport === 'rest'
      ? process.env.CONNECT_DEV_API_ENABLED === 'true'
      : process.env.CONNECT_MCP_ENABLED === 'true';
    if (!envGlobal || !envKind) {
      throw new ConnectError(
        503,
        transport === 'rest' ? 'CONNECT_DEV_API_DISABLED' : 'CONNECT_MCP_DISABLED',
        'StarX Connect endpoint is disabled pending confirmation.'
      );
    }
  }

  // Zero-DB per-isolate guard against repeated invalid-token probes from the same IP hash
  checkPreAuthIpThrottle(ipHash);

  // Fast single-round-trip atomic gate + auth + entitlements + rate-limit RPC
  // (Collapses 5–7 sequential cross-region HTTP round trips into 1!)
  if (isSupabaseAdminConfigured && (rawToken.startsWith('sxc_at_') || rawToken.startsWith('sxf_dev_'))) {
    const authKind = rawToken.startsWith('sxc_at_') ? 'oauth' : 'api_key';
    const tokenHash = sha256Hex(rawToken);
    const { data, error } = await supabaseAdmin.rpc('authenticate_and_admit_connect_request', {
      p_auth_kind: authKind,
      p_token_hash: tokenHash,
      p_expected_resource: expectedRes,
      p_ip_hash: ipHash,
      p_transport: transport,
      p_default_rpm: 120,
      p_window_seconds: 60,
    });

    const rpcMissing = error && (error.code === 'PGRST202' || error.code === '42883');
    if (!rpcMissing) {
      if (error || !data || typeof data !== 'object' || typeof (data as Record<string, unknown>).ok !== 'boolean') {
        throw new ConnectError(503, 'AUTH_SERVICE_UNAVAILABLE', 'Authorization service unavailable; failing closed.', { retryable: true });
      }
      const d = data as Record<string, unknown>;
      if (d.ok !== true) {
        const status = Number(d.status ?? 401);
        const code = String(d.code ?? 'UNAUTHORIZED');
        const message = String(d.message ?? 'Authentication failed.');
        if (status === 401) recordPreAuthIpFailure(ipHash);
        throw new ConnectError(status, code, message);
      }

      const rlRaw = d.rateLimit as Record<string, unknown> | undefined;
      if (!rlRaw || typeof rlRaw.allowed !== 'boolean') {
        throw new ConnectError(503, 'RATE_LIMITER_UNAVAILABLE', 'Rate limiter unavailable; failing closed.', { retryable: true });
      }
      const rl: RateLimitResult = {
        allowed: Boolean(rlRaw.allowed),
        count: Number(rlRaw.count ?? 0),
        limit: Number(rlRaw.limit ?? 120),
        remaining: Number(rlRaw.remaining ?? 0),
        resetAt: Number(rlRaw.resetAt ?? Math.floor(Date.now() / 1000) + 60),
      };
      enforceRateLimitOrThrow(rl);

      const organizationId = String(d.organizationId);
      const role = String(d.role || 'viewer');
      const scopes = intersectWithRole(normalizeScopes(Array.isArray(d.scopes) ? (d.scopes as string[]) : []), role);
      const entSnap = (d.entitlementsSnapshot || {}) as EntitlementsSnapshotPayload;
      const ent = resolveEntitlementsFromSnapshot(organizationId, entSnap);

      if (options?.requireScope && !scopes.has(options.requireScope)) {
        throw new ConnectError(403, 'INSUFFICIENT_SCOPE', `Required scope "${options.requireScope}" is not granted.`);
      }

      return {
        authKind: d.authKind === 'api_key' ? 'api_key' : 'oauth',
        actorType: d.authKind === 'api_key' ? 'developer_api_key' : 'external_oauth_client',
        userId: String(d.userId || ''),
        organizationId,
        role,
        clientId: String(d.clientId || ''),
        grantId: typeof d.grantId === 'string' ? d.grantId : null,
        apiKeyId: typeof d.apiKeyId === 'string' ? d.apiKeyId : null,
        scopes,
        planId: String(ent.planId || entSnap.orgPlan || 'trial'),
        isReadOnly: Boolean(ent.isReadOnly),
        rateLimitRpm: Number(d.rateLimitRpm ?? 120),
        ipHash,
      };
    }

    // HIGH-1 fix: Rolling pre-migration fallback MUST verify DB feature_flags kill switch!
    const gate = await getConnectGateState();
    const enabled = transport === 'rest' ? gate.devApiEnabled : gate.mcpEnabled;
    if (!enabled) {
      throw new ConnectError(
        503,
        transport === 'rest' ? 'CONNECT_DEV_API_DISABLED' : 'CONNECT_MCP_DISABLED',
        'StarX Connect endpoint is disabled pending confirmation.'
      );
    }
  }

  let principal: ConnectPrincipal | null = null;

  if (rawToken.startsWith('sxc_at_')) {
    const rec = await lookupAccessTokenRecord(rawToken);
    if (!rec) {
      throw new ConnectError(401, 'INVALID_TOKEN', 'OAuth access token not recognized.');
    }
    if (rec.revoked || rec.grantRevoked) {
      throw new ConnectError(401, 'TOKEN_REVOKED', 'OAuth access token or user consent grant has been revoked.');
    }
    if (!rec.clientActive) {
      throw new ConnectError(401, 'CLIENT_INACTIVE', 'OAuth client is suspended or revoked.');
    }
    if (rec.expiresAtMs <= Date.now()) {
      throw new ConnectError(401, 'TOKEN_EXPIRED', 'OAuth access token has expired; refresh required.');
    }
    // RFC 8707 audience binding
    if (rec.resourceUri !== expectedRes) {
      throw new ConnectError(401, 'INVALID_AUDIENCE', 'Token audience does not match this StarX Connect server.');
    }

    let role = 'owner';
    if (isSupabaseAdminConfigured) {
      const { data: member } = await supabaseAdmin
        .from('organization_members')
        .select('role')
        .eq('organization_id', rec.organizationId)
        .eq('user_id', rec.userId)
        .maybeSingle();

      if (!member) {
        throw new ConnectError(403, 'MEMBERSHIP_REVOKED', 'User is no longer a member of the authorized workspace.');
      }
      role = String(member.role || 'viewer');
    }

    const effectiveScopes = intersectWithRole(rec.scopes, role);
    principal = {
      authKind: 'oauth',
      actorType: 'external_oauth_client',
      userId: rec.userId,
      organizationId: rec.organizationId,
      role,
      clientId: rec.clientId,
      grantId: rec.grantId,
      apiKeyId: null,
      scopes: effectiveScopes,
      planId: 'trial',
      isReadOnly: false,
      rateLimitRpm: options?.transport === 'mcp' ? 120 : 120,
      ipHash,
    };
  } else if (rawToken.startsWith('sxf_dev_')) {
    const key = await verifyWorkspaceApiKey(rawToken, ipHash);
    if (!key) {
      throw new ConnectError(401, 'INVALID_API_KEY', 'Workspace developer API key is invalid, expired, revoked, or platform-scoped.');
    }

    // MEDIUM-2 fix: Fail closed if creator is missing/deleted (never escalate to admin!)
    let role = 'viewer';
    if (isSupabaseAdminConfigured) {
      if (!key.createdBy) {
        throw new ConnectError(403, 'KEY_OWNER_REMOVED', 'API key creator is no longer associated with the workspace.');
      }
      const { data: member } = await supabaseAdmin
        .from('organization_members')
        .select('role')
        .eq('organization_id', key.organizationId)
        .eq('user_id', key.createdBy)
        .maybeSingle();
      if (!member) {
        throw new ConnectError(403, 'KEY_OWNER_REMOVED', 'API key creator is no longer a member of the workspace.');
      }
      role = String(member.role || 'viewer');
    } else {
      role = 'admin';
    }

    principal = {
      authKind: 'api_key',
      actorType: 'developer_api_key',
      userId: key.createdBy || 'api-key',
      organizationId: key.organizationId,
      role,
      clientId: `api_key:${key.id}`,
      grantId: null,
      apiKeyId: key.id,
      scopes: intersectWithRole(key.scopes, role),
      planId: 'trial',
      isReadOnly: false,
      rateLimitRpm: key.rateLimitRpm,
      ipHash,
    };
  } else {
    throw new ConnectError(401, 'INVALID_TOKEN', 'Unsupported bearer token format for StarX Connect.');
  }

  // Enforce current workspace status & entitlements live
  if (isSupabaseAdminConfigured) {
    const [{ data: org }, ent] = await Promise.all([
      supabaseAdmin.from('organizations').select('status, plan').eq('id', principal.organizationId).maybeSingle(),
      loadOrganizationEntitlements(principal.organizationId),
    ]);
    if (!org || org.status === 'suspended') {
      throw new ConnectError(403, 'WORKSPACE_SUSPENDED', 'Authorized workspace is suspended or unavailable.');
    }
    principal.planId = String(ent.planId || org.plan || 'trial');
    principal.isReadOnly = Boolean(ent.isReadOnly);
  }

  // DB-backed atomic rate limit keyed by org + authKind (prevents multi-client bypass of org limit!)
  const rl = await admitConnectRateLimit(`connect:org:${principal.organizationId}`, principal.rateLimitRpm, 60);
  enforceRateLimitOrThrow(rl);

  if (options?.requireScope && !principal.scopes.has(options.requireScope)) {
    throw new ConnectError(403, 'INSUFFICIENT_SCOPE', `Required scope "${options.requireScope}" is not granted.`);
  }

  return principal;
}
