import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import {
  legacyRoleToPlatformRole,
  resolvePermissionsForRoles,
  STEP_UP_REQUIRED_PERMISSIONS,
  type CommandPermissionKey,
  type PlatformRoleKey,
} from './permissions';
import { hashSessionId, parseCommandContextFromHeader, type SignedCommandContext } from './context';
import { consumeCommandRateLimit } from './rateLimit';
import { recordCommandAudit } from './audit';

export interface CommandActor {
  userId: string;
  email: string | null;
  sessionHash: string;
  roles: PlatformRoleKey[];
  permissions: Set<CommandPermissionKey>;
  context: SignedCommandContext | null;
  authMethod: 'bearer' | 'cookie';
  correlationId: string;
  ip: string | null;
  userAgent: string | null;
}

export type CommandFreshness = 'realtime' | 'cached_30s' | 'aggregated_hourly' | 'unavailable';

export function resolveCommandCorrelationId(req: Request | NextRequest): string {
  const existing = req.headers.get('x-correlation-id')?.trim();
  if (existing && /^[0-9a-f-]{8,64}$/i.test(existing)) return existing;
  return crypto.randomUUID();
}

export function commandOk<T>(
  data: T,
  options: {
    correlationId: string;
    freshness?: CommandFreshness;
    status?: number;
    pagination?: { cursor?: string | null; limit: number; hasMore: boolean };
  }
) {
  return NextResponse.json(
    {
      ok: true,
      data,
      meta: {
        correlationId: options.correlationId,
        freshness: options.freshness ?? 'realtime',
        asOf: new Date().toISOString(),
        ...(options.pagination ? { pagination: options.pagination } : {}),
      },
    },
    { status: options.status ?? 200, headers: { 'x-correlation-id': options.correlationId, 'Cache-Control': 'no-store' } }
  );
}

export function commandError(
  status: number,
  code: string,
  message: string,
  correlationId: string,
  extra?: Record<string, unknown>
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message: sanitizeClientError(message, message),
        retryable: status === 429 || status >= 500,
        ...(extra ?? {}),
      },
      correlationId,
    },
    { status, headers: { 'x-correlation-id': correlationId, 'Cache-Control': 'no-store' } }
  );
}

function extractToken(req: Request | NextRequest): { token: string | null; method: 'bearer' | 'cookie' } {
  const authHeader = req.headers.get('authorization');
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const t = authHeader.replace(/^Bearer\s+/i, '').trim();
    return { token: t || null, method: 'bearer' };
  }
  const cookieHeader = req.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)sb-access-token=([^;]+)/) || cookieHeader.match(/(?:^|;\s*)sb-[^;]+-auth-token=([^;]+)/);
  if (match) {
    try {
      let raw = decodeURIComponent(match[1].trim());
      if (raw.startsWith('base64-')) {
        raw = Buffer.from(raw.slice(7), 'base64').toString('utf8');
      }
      if (raw.startsWith('{') || raw.startsWith('[')) {
        const parsed = JSON.parse(raw) as { access_token?: string } | [string];
        const extracted = Array.isArray(parsed) ? parsed[0] : parsed?.access_token;
        return { token: extracted || null, method: 'cookie' };
      }
      return { token: raw || null, method: 'cookie' };
    } catch {
      return { token: null, method: 'cookie' };
    }
  }
  return { token: null, method: 'cookie' };
}

export function verifyCommandSameOrigin(req: Request | NextRequest, authMethod: 'bearer' | 'cookie'): boolean {
  const m = req.method.toUpperCase();
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return true;
  if (authMethod === 'bearer') return true;
  const originHeader = req.headers.get('origin') || req.headers.get('referer');
  if (!originHeader) return false;
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const reqHost = (req.headers.get('host') || '').toLowerCase();
    const configured = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || '').trim();
    const configuredHost = configured ? new URL(configured).host.toLowerCase() : '';
    return (Boolean(reqHost) && originHost === reqHost) || (Boolean(configuredHost) && originHost === configuredHost);
  } catch {
    return false;
  }
}

export async function loadOperatorRolesAndPermissions(userId: string): Promise<{
  roles: PlatformRoleKey[];
  permissions: Set<CommandPermissionKey>;
}> {
  const roles = new Set<PlatformRoleKey>();

  if (isSupabaseAdminConfigured) {
    const { data: rows, error } = await supabaseAdmin
      .from('platform_user_roles')
      .select('role_key, expires_at, revoked_at')
      .eq('user_id', userId)
      .is('revoked_at', null);

    if (!error && Array.isArray(rows)) {
      const now = Date.now();
      for (const row of rows) {
        if (!row.expires_at || Date.parse(row.expires_at) > now) {
          roles.add(row.role_key as PlatformRoleKey);
        }
      }
    }

    // Legacy compatibility fallback only when normalized table has no row yet (or not yet pushed to hosted DB)
    if (roles.size === 0) {
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle();
      const mapped = legacyRoleToPlatformRole(profile?.role as string | undefined);
      if (mapped) roles.add(mapped);
    }
  }

  const roleList = Array.from(roles);
  return { roles: roleList, permissions: resolvePermissionsForRoles(roleList) };
}

export async function verifyCommandPermission(
  req: Request | NextRequest,
  requiredPermission: CommandPermissionKey | null,
  options?: {
    requireStepUp?: boolean;
    stepUpScope?: string;
    rateLimitBucket?: { key: string; capacity: number; refillPerSecond: number };
    auditDenied?: boolean;
  }
): Promise<{ ok: true; actor: CommandActor } | { ok: false; res: NextResponse }> {
  const correlationId = resolveCommandCorrelationId(req);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || null;
  const userAgent = req.headers.get('user-agent') || null;

  // 1. Pre-validation auth (401 before DB availability / schema errors)
  const { token, method } = extractToken(req);
  if (!token) {
    return { ok: false, res: commandError(401, 'UNAUTHORIZED', 'Command sign-in required.', correlationId) };
  }

  // 2. Fail-closed CSRF on cookie-authenticated mutations
  if (!verifyCommandSameOrigin(req, method)) {
    return { ok: false, res: commandError(403, 'CSRF_ORIGIN_REQUIRED', 'Cross-origin mutation denied.', correlationId) };
  }

  if (!isSupabaseAdminConfigured) {
    return { ok: false, res: commandError(503, 'DATABASE_UNAVAILABLE', 'Command backend is temporarily unavailable.', correlationId) };
  }

  const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
  if (authErr || !authData?.user) {
    return { ok: false, res: commandError(401, 'UNAUTHORIZED', 'Invalid or expired session.', correlationId) };
  }

  const user = authData.user;
  const sessionHash = hashSessionId(token);

  // 3. Distributed rate limiting
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
  const bucket = options?.rateLimitBucket ?? {
    key: `${user.id}:${isMutation ? 'mut' : 'read'}`,
    capacity: isMutation ? 30 : 120,
    refillPerSecond: isMutation ? 0.5 : 2,
  };
  const limit = await consumeCommandRateLimit({
    bucketKey: bucket.key,
    capacity: bucket.capacity,
    refillPerSecond: bucket.refillPerSecond,
  });
  if (!limit.allowed) {
    const res = commandError(429, 'RATE_LIMITED', 'Too many Command requests. Please wait.', correlationId, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
    res.headers.set('Retry-After', String(limit.retryAfterSeconds));
    return { ok: false, res };
  }

  // 4. Resolve platform roles & permissions (never derived from client or workspace role!)
  const { roles, permissions } = await loadOperatorRolesAndPermissions(user.id);
  if (roles.length === 0) {
    if (options?.auditDenied !== false) {
      await recordCommandAudit({
        actorUserId: user.id,
        contextMode: 'platform',
        action: 'command.access.denied',
        targetType: 'command_route',
        targetId: new URL(req.url).pathname,
        outcome: 'denied',
        correlationId,
        reason: 'NO_PLATFORM_ROLE',
        ip,
        userAgent,
      });
    }
    return { ok: false, res: commandError(403, 'PLATFORM_ROLE_REQUIRED', 'Platform role required.', correlationId) };
  }

  if (requiredPermission && !permissions.has(requiredPermission)) {
    if (options?.auditDenied !== false) {
      await recordCommandAudit({
        actorUserId: user.id,
        actorRoles: roles,
        contextMode: 'platform',
        action: 'command.permission.denied',
        targetType: 'permission',
        targetId: requiredPermission,
        outcome: 'denied',
        correlationId,
        ip,
        userAgent,
      });
    }
    return {
      ok: false,
      res: commandError(403, 'FORBIDDEN_PERMISSION', `Missing required permission: ${requiredPermission}`, correlationId, {
        requiredPermission,
      }),
    };
  }

  // 5. Step-up verification for high-impact operations (428 STEP_UP_REQUIRED)
  const needsStepUp =
    options?.requireStepUp ??
    Boolean(requiredPermission && isMutation && STEP_UP_REQUIRED_PERMISSIONS.has(requiredPermission));

  if (needsStepUp) {
    const scope = options?.stepUpScope ?? requiredPermission ?? 'sensitive';
    const { data: grant, error: grantErr } = await supabaseAdmin
      .from('command_step_up_grants')
      .select('id, permission_scope, expires_at')
      .eq('user_id', user.id)
      .eq('session_id_hash', sessionHash)
      .is('consumed_at', null)
      .gt('expires_at', new Date().toISOString())
      .in('permission_scope', [scope, '*'])
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (grantErr || !grant) {
      return {
        ok: false,
        res: commandError(428, 'STEP_UP_REQUIRED', 'Recent reauthentication required for this sensitive operation.', correlationId, {
          requiredScope: scope,
          acceptedMethods: ['passkey', 'mfa_aal2', 'password_reauth'],
        }),
      };
    }
  }

  const context = parseCommandContextFromHeader(req.headers.get('cookie'));
  return {
    ok: true,
    actor: {
      userId: user.id,
      email: user.email ?? null,
      sessionHash,
      roles,
      permissions,
      context: context && context.userId === user.id ? context : null,
      authMethod: method,
      correlationId,
      ip,
      userAgent,
    },
  };
}
