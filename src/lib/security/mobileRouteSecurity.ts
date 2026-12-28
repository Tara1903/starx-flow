/**
 * StarX Flow — Server-Validated Platform-Aware Mobile API Security Policy
 *
 * Security closure invariants (Stage 2.6 Final Security Closure):
 * - A client-supplied `X-StarX-Client-Platform` header can NEVER independently authorize
 *   an App Check exemption. It is used strictly to detect header-vs-enrollment mismatch.
 * - Attestation exemptions require EITHER:
 *   (a) a server-verified session-bound `native_device_sessions` record whose enrolled
 *       platform cannot supply Play Integrity (`windows`, `linux`, `macos`, `chromeos`,
 *       `wear_os`, `watchos`, `android_tv`, `tvos`), OR
 *   (b) a verified same-origin browser cookie session (HttpOnly cookie, NO Bearer header,
 *       same-origin Fetch/Origin check), OR
 *   (c) an intentionally public bootstrap / paired-token route (`contracts`, `releases/latest`,
 *       `pairing:public`, `pairing/verify`).
 * - Whenever `X-Firebase-AppCheck` IS supplied, it is ALWAYS cryptographically verified
 *   regardless of platform or route.
 * - Routes declaring `deviceBindingMode: 'required_registered'` fail closed on missing,
 *   unregistered, revoked (across ALL orgs), mismatched, or unavailable DB checks.
 */

import type { NextRequest } from 'next/server';
import type { AuthenticatedStaffSession } from '@/lib/auth/serverAuth';
import { verifyAppCheckRequest, type AppCheckVerificationResult } from '@/lib/firebase/appCheckVerifier';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export type ClientPlatformClass =
  | 'android_phone'
  | 'android_tablet'
  | 'android_foldable'
  | 'ios_phone'
  | 'ios_tablet'
  | 'chromeos'
  | 'windows'
  | 'linux'
  | 'macos'
  | 'wear_os'
  | 'watchos'
  | 'android_tv'
  | 'tvos'
  | 'web'
  | 'unknown';

export const ATTESTATION_CAPABLE_PLATFORMS = new Set<ClientPlatformClass>([
  'android_phone',
  'android_tablet',
  'android_foldable',
  'ios_phone',
  'ios_tablet',
]);

export const ATTESTATION_EXEMPT_NATIVE_PLATFORMS = new Set<ClientPlatformClass>([
  'windows',
  'linux',
  'macos',
  'chromeos',
  'wear_os',
  'watchos',
  'android_tv',
  'tvos',
]);

export const ATTESTATION_EXEMPT_PLATFORMS = new Set<ClientPlatformClass>([
  ...ATTESTATION_EXEMPT_NATIVE_PLATFORMS,
  'web',
]);

export type DeviceBindingMode =
  | 'none'
  | 'paired_token'
  | 'enrollment_body'
  | 'if_bound_or_supplied'
  | 'required_registered';

export interface MobileRouteSecurityRule {
  route: string;
  accessClass:
    | 'public_bootstrap'
    | 'public_device_flow'
    | 'staff_consent'
    | 'paired_token'
    | 'authenticated_workspace'
    | 'high_sensitivity_companion';
  requiresSession: boolean;
  requiresDeviceBinding: boolean;
  deviceBindingMode: DeviceBindingMode;
  requiredDeviceScope?: 'full_os' | 'watch_companion' | 'tv_display_readonly';
  supportsAppCheck: boolean;
  rateLimitPolicy: string;
}

export const MOBILE_ROUTE_SECURITY_MATRIX: Record<string, MobileRouteSecurityRule> = {
  '/api/mobile/v1/contracts': {
    route: '/api/mobile/v1/contracts',
    accessClass: 'public_bootstrap',
    requiresSession: false,
    requiresDeviceBinding: false,
    deviceBindingMode: 'none',
    supportsAppCheck: false,
    rateLimitPolicy: 'cdn_cache_300s',
  },
  '/api/mobile/v1/releases/latest': {
    route: '/api/mobile/v1/releases/latest',
    accessClass: 'public_bootstrap',
    requiresSession: false,
    requiresDeviceBinding: false,
    deviceBindingMode: 'none',
    supportsAppCheck: false,
    rateLimitPolicy: 'cdn_cache_30s',
  },
  '/api/mobile/v1/pairing:public': {
    route: '/api/mobile/v1/pairing',
    accessClass: 'public_device_flow',
    requiresSession: false,
    requiresDeviceBinding: true,
    deviceBindingMode: 'enrollment_body',
    supportsAppCheck: false,
    rateLimitPolicy: 'pg_rl_init_10_5m_exchange_40_5m',
  },
  '/api/mobile/v1/pairing:consent': {
    route: '/api/mobile/v1/pairing',
    accessClass: 'staff_consent',
    requiresSession: true,
    requiresDeviceBinding: false,
    deviceBindingMode: 'if_bound_or_supplied',
    supportsAppCheck: true,
    rateLimitPolicy: 'pg_rl_consent_10_5m',
  },
  '/api/mobile/v1/pairing/verify': {
    route: '/api/mobile/v1/pairing/verify',
    accessClass: 'paired_token',
    requiresSession: false,
    requiresDeviceBinding: true,
    deviceBindingMode: 'paired_token',
    supportsAppCheck: false,
    rateLimitPolicy: 'token_ttl_30d_and_revocation',
  },
  '/api/mobile/v1/dashboard/summary': {
    route: '/api/mobile/v1/dashboard/summary',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    deviceBindingMode: 'if_bound_or_supplied',
    supportsAppCheck: true,
    rateLimitPolicy: 'session_and_org_scoped',
  },
  '/api/mobile/v1/devices': {
    route: '/api/mobile/v1/devices',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: true,
    deviceBindingMode: 'if_bound_or_supplied',
    supportsAppCheck: true,
    rateLimitPolicy: 'max_50_devices_per_scope',
  },
  '/api/mobile/v1/sync': {
    route: '/api/mobile/v1/sync',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    deviceBindingMode: 'if_bound_or_supplied',
    supportsAppCheck: true,
    rateLimitPolicy: 'entitlement_db_writes_per_min_batch_25',
  },
  '/api/mobile/v1/watch/approvals': {
    route: '/api/mobile/v1/watch/approvals',
    accessClass: 'high_sensitivity_companion',
    requiresSession: true,
    requiresDeviceBinding: true,
    deviceBindingMode: 'required_registered',
    requiredDeviceScope: 'watch_companion',
    supportsAppCheck: true,
    rateLimitPolicy: 'max_10_pending_nonces_2m_ttl',
  },
  '/api/mobile/v1/notifications/feed': {
    route: '/api/mobile/v1/notifications/feed',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    deviceBindingMode: 'if_bound_or_supplied',
    supportsAppCheck: true,
    rateLimitPolicy: 'bounded_feed_limit',
  },
  '/api/mobile/v1/notifications/preferences': {
    route: '/api/mobile/v1/notifications/preferences',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    deviceBindingMode: 'if_bound_or_supplied',
    supportsAppCheck: true,
    rateLimitPolicy: 'zod_strict_schema',
  },
  '/api/mobile/v1/notifications/register': {
    route: '/api/mobile/v1/notifications/register',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: true,
    deviceBindingMode: 'required_registered',
    supportsAppCheck: true,
    rateLimitPolicy: 'token_max_2048b_no_stub_tokens',
  },
};

export function resolveClientPlatformHeader(req: Request | NextRequest): ClientPlatformClass {
  const raw = (req.headers.get('x-starx-client-platform') || '').trim().toLowerCase();
  if (
    ATTESTATION_CAPABLE_PLATFORMS.has(raw as ClientPlatformClass) ||
    ATTESTATION_EXEMPT_PLATFORMS.has(raw as ClientPlatformClass)
  ) {
    return raw as ClientPlatformClass;
  }
  return 'unknown';
}

function isSameOriginWebCookieRequest(req: NextRequest, session?: AuthenticatedStaffSession): boolean {
  if (!session || session.authSource !== 'cookie') return false;
  if (req.headers.get('authorization') || req.headers.get('Authorization')) return false;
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

export interface MobileSecurityOutcome {
  allowed: boolean;
  status: 200 | 400 | 403 | 503;
  code?: string;
  error?: string;
  claimedPlatform: ClientPlatformClass;
  trustedPlatform: ClientPlatformClass | null;
  routeKey: string;
  exemptReason?:
    | 'route_exempt'
    | 'server_verified_exempt_device'
    | 'server_verified_web_cookie_session';
  appCheck?: AppCheckVerificationResult;
}

/**
 * Authoritative post-authentication security gate for all `/api/mobile/v1/**` routes.
 * Never grants an App Check exemption based on `X-StarX-Client-Platform`.
 */
export async function enforceMobileRouteSecurity(
  req: NextRequest,
  routeKey: keyof typeof MOBILE_ROUTE_SECURITY_MATRIX,
  session?: AuthenticatedStaffSession | null,
  options?: {
    bodyDeviceId?: string | null;
    overrideBindingMode?: DeviceBindingMode;
    skipDeviceCheckWhenDbUnconfiguredForTest?: boolean;
  }
): Promise<MobileSecurityOutcome> {
  const rule = MOBILE_ROUTE_SECURITY_MATRIX[routeKey];
  const claimedPlatform = resolveClientPlatformHeader(req);
  const rawAppCheck =
    req.headers.get('x-firebase-appcheck') || req.headers.get('X-Firebase-AppCheck');
  const hasAppCheckHeader = Boolean(rawAppCheck && rawAppCheck.trim().length > 0);
  const bindingMode = options?.overrideBindingMode ?? rule?.deviceBindingMode ?? 'if_bound_or_supplied';

  // 1. Validate X-Device-ID syntax whenever provided
  const headerDeviceIdRaw = req.headers.get('x-device-id');
  const headerDeviceId = headerDeviceIdRaw?.trim() || null;
  if (
    headerDeviceId !== null &&
    (headerDeviceId.length < 8 || headerDeviceId.length > 128 || /[\r\n\t]/.test(headerDeviceId))
  ) {
    return {
      allowed: false,
      status: 400,
      code: 'INVALID_DEVICE_ID',
      error: 'Malformed X-Device-ID header.',
      claimedPlatform,
      trustedPlatform: null,
      routeKey,
    };
  }

  // 2. Always verify X-Firebase-AppCheck cryptographically if supplied (even on exempt routes/platforms)
  let appCheckResult: AppCheckVerificationResult | undefined;
  if (hasAppCheckHeader) {
    const verified = await verifyAppCheckRequest(req);
    appCheckResult = verified.result;
    if (!verified.allowed) {
      return {
        allowed: false,
        status: 403,
        code: 'APP_CHECK_FAILED',
        error: 'App attestation verification failed.',
        claimedPlatform,
        trustedPlatform: null,
        routeKey,
        appCheck: verified.result,
      };
    }
  }

  // 3. Public bootstrap / public device flow / paired token routes with no supplied App Check header
  if (!rule || (!rule.supportsAppCheck && !hasAppCheckHeader)) {
    return {
      allowed: true,
      status: 200,
      claimedPlatform,
      trustedPlatform: null,
      routeKey,
      exemptReason: 'route_exempt',
      appCheck: appCheckResult,
    };
  }

  // 4. Server-side device binding & revocation check (never skips revoked/mismatched/unregistered!)
  const candidateDeviceId = headerDeviceId || options?.bodyDeviceId?.trim() || session?.verifiedDevice?.deviceId || null;
  let trustedDevice = session?.verifiedDevice ?? null;

  if (bindingMode === 'required_registered') {
    if (!session) {
      return {
        allowed: false,
        status: 403,
        code: 'SESSION_REQUIRED',
        error: 'Authenticated session required for device-bound endpoint.',
        claimedPlatform,
        trustedPlatform: null,
        routeKey,
      };
    }
    if (!isSupabaseAdminConfigured) {
      return {
        allowed: false,
        status: 503,
        code: 'DEVICE_CHECK_UNAVAILABLE',
        error: 'Mandatory device verification store is unavailable.',
        claimedPlatform,
        trustedPlatform: null,
        routeKey,
      };
    }
    if (!candidateDeviceId || candidateDeviceId.length < 8 || candidateDeviceId.length > 128) {
      return {
        allowed: false,
        status: 403,
        code: 'DEVICE_BINDING_REQUIRED',
        error: 'A registered native device identity (X-Device-ID or deviceId) is required.',
        claimedPlatform,
        trustedPlatform: null,
        routeKey,
      };
    }

    // Prevent switching device ID on a session already bound to another device
    if (trustedDevice?.sessionBound && trustedDevice.deviceId !== candidateDeviceId) {
      return {
        allowed: false,
        status: 403,
        code: 'DEVICE_MISMATCH',
        error: 'Requested device ID does not match the device bound to this session.',
        claimedPlatform,
        trustedPlatform: trustedDevice.platform as ClientPlatformClass,
        routeKey,
      };
    }

    const { data: rows, error: devErr } = await supabaseAdmin
      .from('native_device_sessions')
      .select('device_id, platform, scope, organization_id, revoked_at')
      .eq('user_id', session.user.id)
      .eq('device_id', candidateDeviceId);

    if (devErr) {
      return {
        allowed: false,
        status: 503,
        code: 'DEVICE_CHECK_UNAVAILABLE',
        error: 'Unable to verify device registration state.',
        claimedPlatform,
        trustedPlatform: null,
        routeKey,
      };
    }

    const allRows = Array.isArray(rows) ? rows : [];
    // Revocation across ANY org blocks immediately (prevents org-switch revocation bypass)
    if (allRows.some((r) => Boolean(r.revoked_at))) {
      return {
        allowed: false,
        status: 403,
        code: 'DEVICE_REVOKED',
        error: 'This device session has been remotely revoked.',
        claimedPlatform,
        trustedPlatform: null,
        routeKey,
      };
    }

    const activeRow = allRows.find(
      (r) =>
        !r.revoked_at &&
        (r.organization_id === session.organizationId ||
          (r.organization_id === null && session.organizationId === session.user.id))
    );
    if (!activeRow) {
      return {
        allowed: false,
        status: 403,
        code: 'DEVICE_UNREGISTERED',
        error: 'This device is not registered for the active workspace.',
        claimedPlatform,
        trustedPlatform: null,
        routeKey,
      };
    }
    if (rule.requiredDeviceScope && activeRow.scope !== rule.requiredDeviceScope) {
      return {
        allowed: false,
        status: 403,
        code: 'DEVICE_SCOPE_MISMATCH',
        error: `Device scope '${activeRow.scope}' is not permitted on this route.`,
        claimedPlatform,
        trustedPlatform: String(activeRow.platform) as ClientPlatformClass,
        routeKey,
      };
    }

    trustedDevice = {
      deviceId: String(activeRow.device_id),
      platform: String(activeRow.platform),
      scope: String(activeRow.scope),
      sessionBound: Boolean(trustedDevice?.sessionBound && trustedDevice.deviceId === activeRow.device_id),
    };
  } else if (bindingMode === 'if_bound_or_supplied' && session && (headerDeviceId || trustedDevice?.deviceId)) {
    if (!isSupabaseAdminConfigured) {
      if (headerDeviceId && !options?.skipDeviceCheckWhenDbUnconfiguredForTest) {
        return {
          allowed: false,
          status: 503,
          code: 'DEVICE_CHECK_UNAVAILABLE',
          error: 'Unable to verify supplied native device state.',
          claimedPlatform,
          trustedPlatform: null,
          routeKey,
        };
      }
    } else {
      const checkId = headerDeviceId || trustedDevice!.deviceId;
      if (trustedDevice?.sessionBound && headerDeviceId && trustedDevice.deviceId !== headerDeviceId) {
        return {
          allowed: false,
          status: 403,
          code: 'DEVICE_MISMATCH',
          error: 'X-Device-ID does not match the device bound to this session.',
          claimedPlatform,
          trustedPlatform: trustedDevice.platform as ClientPlatformClass,
          routeKey,
        };
      }

      const { data: rows, error: devErr } = await supabaseAdmin
        .from('native_device_sessions')
        .select('device_id, platform, scope, organization_id, revoked_at')
        .eq('user_id', session.user.id)
        .eq('device_id', checkId);

      if (devErr) {
        return {
          allowed: false,
          status: 503,
          code: 'DEVICE_CHECK_UNAVAILABLE',
          error: 'Unable to verify device state.',
          claimedPlatform,
          trustedPlatform: null,
          routeKey,
        };
      }
      const allRows = Array.isArray(rows) ? rows : [];
      if (allRows.some((r) => Boolean(r.revoked_at))) {
        return {
          allowed: false,
          status: 403,
          code: 'DEVICE_REVOKED',
          error: 'This device session has been remotely revoked.',
          claimedPlatform,
          trustedPlatform: null,
          routeKey,
        };
      }
      const activeRow = allRows.find(
        (r) =>
          !r.revoked_at &&
          (r.organization_id === session.organizationId ||
            (r.organization_id === null && session.organizationId === session.user.id))
      );
      if (!activeRow) {
        return {
          allowed: false,
          status: 403,
          code: 'DEVICE_UNREGISTERED',
          error: 'Supplied X-Device-ID is not registered for the active workspace.',
          claimedPlatform,
          trustedPlatform: null,
          routeKey,
        };
      }
      trustedDevice = {
        deviceId: String(activeRow.device_id),
        platform: String(activeRow.platform),
        scope: String(activeRow.scope),
        sessionBound: Boolean(trustedDevice?.sessionBound && trustedDevice.deviceId === activeRow.device_id),
      };
    }
  }

  // 5. Reject claimed-platform spoofing against the server-verified enrollment record
  const trustedPlatformRaw = trustedDevice?.platform?.toLowerCase() ?? null;
  const trustedPlatform: ClientPlatformClass | null =
    trustedPlatformRaw &&
    (ATTESTATION_CAPABLE_PLATFORMS.has(trustedPlatformRaw as ClientPlatformClass) ||
      ATTESTATION_EXEMPT_NATIVE_PLATFORMS.has(trustedPlatformRaw as ClientPlatformClass))
      ? (trustedPlatformRaw as ClientPlatformClass)
      : null;

  if (claimedPlatform !== 'unknown' && trustedPlatform && claimedPlatform !== trustedPlatform) {
    return {
      allowed: false,
      status: 403,
      code: 'PLATFORM_CLAIM_MISMATCH',
      error: 'Claimed client platform does not match enrolled device record.',
      claimedPlatform,
      trustedPlatform,
      routeKey,
    };
  }

  // 6. Server-validated App Check evaluation (NEVER trusts X-StarX-Client-Platform header!)
  if (!hasAppCheckHeader) {
    // (a) Server-verified session-bound native device on non-Play-Integrity platform
    if (trustedDevice?.sessionBound && trustedPlatform && ATTESTATION_EXEMPT_NATIVE_PLATFORMS.has(trustedPlatform)) {
      return {
        allowed: true,
        status: 200,
        claimedPlatform,
        trustedPlatform,
        routeKey,
        exemptReason: 'server_verified_exempt_device',
      };
    }
    // (b) Server-verified same-origin browser cookie session (never Bearer + spoofed header)
    if (isSameOriginWebCookieRequest(req, session ?? undefined)) {
      return {
        allowed: true,
        status: 200,
        claimedPlatform,
        trustedPlatform,
        routeKey,
        exemptReason: 'server_verified_web_cookie_session',
      };
    }
    // (c) All other callers (including unverified/spoofed X-StarX-Client-Platform headers)
    //     go strictly through Firebase App Check (blocks in `enforce` mode!).
    const check = await verifyAppCheckRequest(req);
    if (!check.allowed) {
      return {
        allowed: false,
        status: 403,
        code: 'APP_CHECK_REQUIRED',
        error: 'App attestation required: claimed platform header cannot bypass App Check.',
        claimedPlatform,
        trustedPlatform,
        routeKey,
        appCheck: check.result,
      };
    }
    appCheckResult = check.result;
  }

  return {
    allowed: true,
    status: 200,
    claimedPlatform,
    trustedPlatform,
    routeKey,
    appCheck: appCheckResult,
  };
}

/**
 * Legacy helper name kept only as a fail-closed delegator so no caller can accidentally
 * inherit the removed fail-open behavior.
 */
export async function verifyPlatformAwareAppCheck(
  req: NextRequest,
  routeKey: keyof typeof MOBILE_ROUTE_SECURITY_MATRIX,
  session?: AuthenticatedStaffSession | null
): Promise<MobileSecurityOutcome> {
  return enforceMobileRouteSecurity(req, routeKey, session, {
    skipDeviceCheckWhenDbUnconfiguredForTest: false,
  });
}
