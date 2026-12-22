/**
 * StarX Connect V1 — 12-Way Effective Authorization Resolver
 *
 * Authenticates inbound Bearer tokens (OAuth access token `sxc_at_*` OR
 * workspace-scoped developer key `sxf_dev_*`) and enforces the restrictive
 * intersection of client, grant, user membership, role, entitlements, and revocation.
 */
import type { NextRequest } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import {
  ConnectError,
  expectedConnectMcpResource,
  getCanonicalOrigin,
  hasQueryStringToken,
  hashClientIp,
  type ConnectScope,
} from './contracts';
import { lookupAccessTokenRecord } from './oauthServer';
import { verifyWorkspaceApiKey } from './developerKeys';
import { admitConnectRateLimit, enforceRateLimitOrThrow } from './rateLimit';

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

    let role = 'admin';
    if (isSupabaseAdminConfigured && key.createdBy) {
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
