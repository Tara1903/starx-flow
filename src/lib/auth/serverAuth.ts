import type { NextRequest } from 'next/server';
import { supabaseAdmin } from '../supabaseAdmin';
import { deriveSessionKeyHash } from '../security/trustedClientIp';

export interface VerifiedNativeDevice {
  deviceId: string;
  platform: string;
  scope: string;
  sessionBound: boolean;
}

export interface AuthenticatedStaffSession {
  user: {
    id: string;
    email?: string;
    emailConfirmed?: boolean;
  };
  organizationId: string;
  memberships?: Array<{ organization_id: string; role: 'owner' | 'admin' | 'member' }>;
  role: 'owner' | 'admin' | 'agent';
  authSource?: 'bearer' | 'cookie' | 'test_override';
  sessionKeyHash?: string | null;
  verifiedDevice?: VerifiedNativeDevice | null;
}

export type AuthResult =
  | { authenticated: true; session: AuthenticatedStaffSession }
  | { authenticated: false; status: 401 | 403; error: string };

// Dedicated test session mock container for hermetic testing
let testSessionOverride: AuthenticatedStaffSession | null = null;

export function setTestStaffSession(session: AuthenticatedStaffSession | null) {
  testSessionOverride = session;
}

/**
 * Validates staff authentication, verifies organization membership,
 * and enforces role-based access control.
 * Rejects anonymous callers, forged user IDs, and cross-tenant access.
 */
export async function authenticateStaffRequest(
  req: Request | NextRequest,
  options?: {
    requiredRole?: 'owner' | 'admin' | 'agent';
    targetOrganizationId?: string | null;
    ignoreWorkspaceSelection?: boolean;
  }
): Promise<AuthResult> {
  const cookieHeader = req.headers.get('cookie');
  const workspaceCookie = cookieHeader?.match(/(?:^|;\s*)starx-workspace=([^;]+)/)?.[1];
  const [workspaceUser, selectedWorkspace] = workspaceCookie?.split('.') ?? [];
  const explicitTarget = options?.targetOrganizationId ??
    (options?.ignoreWorkspaceSelection ? null : req.headers.get('x-organization-id')?.trim() ?? null);
  const targetForUser = (id: string) => explicitTarget ??
    (!options?.ignoreWorkspaceSelection && workspaceUser === id ? selectedWorkspace ?? null : null);

  if (process.env.NODE_ENV !== 'production' && testSessionOverride) {
    const targetOrganizationId = targetForUser(testSessionOverride.user.id);
    if (targetOrganizationId !== null && targetOrganizationId !== testSessionOverride.organizationId) {
      return {
        authenticated: false,
        status: 403,
        error: 'Forbidden: Cross-organization access denied',
      };
    }
    if (options?.requiredRole === 'admin' && testSessionOverride.role !== 'admin' && testSessionOverride.role !== 'owner') {
      return {
        authenticated: false,
        status: 403,
        error: 'Forbidden: Admin or owner role required',
      };
    }
    if (options?.requiredRole === 'owner' && testSessionOverride.role !== 'owner') {
      return {
        authenticated: false,
        status: 403,
        error: 'Forbidden: Owner role required',
      };
    }
    return {
      authenticated: true,
      session: {
        authSource: 'test_override',
        sessionKeyHash: testSessionOverride.sessionKeyHash ?? null,
        verifiedDevice: testSessionOverride.verifiedDevice ?? null,
        ...testSessionOverride,
      },
    };
  }

  // 1. Extract Bearer token (case-insensitive) or cookie
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  let token: string | null = null;
  let authSource: 'bearer' | 'cookie' = 'bearer';

  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    token = authHeader.replace(/^Bearer\s+/i, '').trim();
    authSource = 'bearer';
  }

  if (!token) {
    // Check cookies if in NextRequest context
    if (cookieHeader) {
      const match = cookieHeader.match(/sb-access-token=([^;]+)/) || cookieHeader.match(/sb-[^;]+-auth-token=([^;]+)/);
      if (match) {
        authSource = 'cookie';
        let raw: string;
        try {
          raw = decodeURIComponent(match[1].trim());
        } catch {
          return { authenticated: false, status: 401, error: 'Unauthorized: Invalid authentication token' };
        }
        if (raw.startsWith('base64-')) {
          try {
            const decoded = Buffer.from(raw.slice(7), 'base64').toString('utf-8');
            const parsed = JSON.parse(decoded);
            token = parsed.access_token || parsed[0] || raw;
          } catch {
            token = raw;
          }
        } else if (raw.startsWith('{') || raw.startsWith('[')) {
          try {
            const parsed = JSON.parse(raw);
            token = parsed.access_token || parsed[0] || raw;
          } catch {
            token = raw;
          }
        } else {
          token = raw;
        }
      }
    }
  }

  if (!token) {
    return {
      authenticated: false,
      status: 401,
      error: 'Unauthorized: Missing authentication token. Please sign in.',
    };
  }

  // 2. Verify token via Supabase Auth
  try {
    const { data: { user }, error: authErr } = await supabaseAdmin.auth.getUser(token);

    if (authErr || !user) {
      return {
        authenticated: false,
        status: 401,
        error: 'Unauthorized: Invalid or expired authentication token',
      };
    }

    // 3. Resolve Organization Membership from Database
    const { data: memberships, error: membershipError } = await supabaseAdmin
      .from('organization_members')
      .select('organization_id, role')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .order('organization_id', { ascending: true });

    if (membershipError || !memberships) {
      return { authenticated: false, status: 403, error: 'Forbidden: Could not verify workspace membership' };
    }

    const targetOrganizationId = targetForUser(user.id);
    const membership = targetOrganizationId === null
      ? memberships[0]
      : memberships.find(row => row.organization_id === targetOrganizationId);
    const isPersonalWorkspace =
      memberships.length === 0 && (targetOrganizationId === null || targetOrganizationId === user.id);

    if (!membership && !isPersonalWorkspace) {
      return {
        authenticated: false,
        status: 403,
        error: 'Forbidden: You do not have permission to access resources in this organization',
      };
    }

    const targetOrg = membership?.organization_id ?? user.id;
    const resolvedRole = isPersonalWorkspace || membership?.role === 'owner'
      ? 'owner'
      : membership?.role === 'admin' ? 'admin' : 'agent';

    // 4. Server-enforced session <-> device revocation gate (cannot be bypassed by omitting/spoofing x-device-id)
    const rawClaimedDeviceId = req.headers.get('x-device-id');
    const claimedDeviceId = rawClaimedDeviceId?.trim() || null;
    if (claimedDeviceId !== null && (claimedDeviceId.length < 8 || claimedDeviceId.length > 128 || /[\r\n\t]/.test(claimedDeviceId))) {
      return {
        authenticated: false,
        status: 403,
        error: 'Forbidden: Malformed X-Device-ID header.',
      };
    }
    const validClaimed = claimedDeviceId;
    const sessionKeyHash = deriveSessionKeyHash(token);
    const deviceOrgId = isPersonalWorkspace ? null : targetOrg;
    let verifiedDevice: VerifiedNativeDevice | null = null;
    if (sessionKeyHash || validClaimed) {
      const { data: bindCheck, error: bindErr } = await supabaseAdmin.rpc('check_native_session_device_status', {
        p_session_key_hash: sessionKeyHash,
        p_user_id: user.id,
        p_organization_id: deviceOrgId,
        p_claimed_device_id: validClaimed,
      });
      const rpcMissing = bindErr?.code === '42883' || bindErr?.code === 'PGRST202';
      if (!bindErr && bindCheck && typeof bindCheck === 'object') {
        const parsedBind = bindCheck as { ok?: boolean; deviceId?: string | null };
        if (!parsedBind.ok) {
          return {
            authenticated: false,
            status: 403,
            error: 'Forbidden: This device session has been remotely revoked or mismatched.',
          };
        }
        const resolvedDevId = typeof parsedBind.deviceId === 'string' && parsedBind.deviceId.length >= 8
          ? parsedBind.deviceId
          : validClaimed;
        if (resolvedDevId) {
          const { data: devRow, error: devLookupErr } = await supabaseAdmin
            .from('native_device_sessions')
            .select('device_id, platform, scope, revoked_at')
            .eq('user_id', user.id)
            .eq('device_id', resolvedDevId)
            .is('revoked_at', null)
            .maybeSingle();
          if (devLookupErr) {
            return {
              authenticated: false,
              status: 403,
              error: 'Forbidden: Could not verify registered device profile.',
            };
          }
          if (devRow) {
            verifiedDevice = {
              deviceId: String(devRow.device_id),
              platform: String(devRow.platform),
              scope: String(devRow.scope),
              sessionBound: Boolean(typeof parsedBind.deviceId === 'string' && parsedBind.deviceId === devRow.device_id),
            };
          }
        }
      } else if (!rpcMissing && bindErr) {
        return {
          authenticated: false,
          status: 403,
          error: 'Forbidden: Could not verify device session status.',
        };
      } else if (rpcMissing && validClaimed) {
        // Check across ALL orgs for revocation so switching x-organization-id cannot bypass revocation
        const { data: revokedRows, error: revErr } = await supabaseAdmin
          .from('native_device_sessions')
          .select('device_id, platform, scope, revoked_at')
          .eq('user_id', user.id)
          .eq('device_id', validClaimed);
        if (revErr || (revokedRows || []).some((r) => Boolean(r.revoked_at))) {
          return {
            authenticated: false,
            status: 403,
            error: 'Forbidden: This device session has been remotely revoked.',
          };
        }
        const activeRow = (revokedRows || []).find((r) => !r.revoked_at);
        if (activeRow) {
          verifiedDevice = {
            deviceId: String(activeRow.device_id),
            platform: String(activeRow.platform),
            scope: String(activeRow.scope),
            sessionBound: false,
          };
        }
      }
    }

    // 5. Role and Permission Enforcement
    if (options?.requiredRole) {
      if (options.requiredRole === 'owner' && resolvedRole !== 'owner') {
        return {
          authenticated: false,
          status: 403,
          error: 'Forbidden: Owner role required for this sensitive action',
        };
      }
      if (options.requiredRole === 'admin' && resolvedRole === 'agent') {
        return {
          authenticated: false,
          status: 403,
          error: 'Forbidden: Admin or owner role required for this action',
        };
      }
    }

    return {
      authenticated: true,
      session: {
        user: {
          id: user.id,
          email: user.email,
          emailConfirmed: Boolean(user.email_confirmed_at),
        },
        organizationId: targetOrg,
        memberships,
        role: resolvedRole,
        authSource,
        sessionKeyHash,
        verifiedDevice,
      },
    };
  } catch {
    return {
      authenticated: false,
      status: 401,
      error: 'Unauthorized: Could not verify authentication',
    };
  }
}
