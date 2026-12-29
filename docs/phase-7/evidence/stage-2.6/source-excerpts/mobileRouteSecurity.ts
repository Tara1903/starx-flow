/**
 * StarX Flow — Platform-Aware Mobile API Security Policy
 *
 * Applies defense-in-depth tailored to each client platform and route class:
 * - Never demands Android Play Integrity tokens from Windows, Linux, macOS, ChromeOS,
 *   Android TV, tvOS, Wear OS, or watchOS clients.
 * - Enforces App Check (monitor/enforce) on attestation-capable phone/tablet clients
 *   (or whenever an X-Firebase-AppCheck header is explicitly provided).
 * - Always keeps authenticated staff session + org membership + device binding +
 *   revocation + rate limits authoritative on non-public routes.
 */

import type { NextRequest } from 'next/server';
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

export const ATTESTATION_EXEMPT_PLATFORMS = new Set<ClientPlatformClass>([
  'windows',
  'linux',
  'macos',
  'chromeos',
  'wear_os',
  'watchos',
  'android_tv',
  'tvos',
  'web',
]);

export interface MobileRouteSecurityRule {
  route: string;
  accessClass: 'public_bootstrap' | 'public_device_flow' | 'staff_consent' | 'paired_token' | 'authenticated_workspace' | 'high_sensitivity_companion';
  requiresSession: boolean;
  requiresDeviceBinding: boolean;
  supportsAppCheck: boolean;
  rateLimitPolicy: string;
}

export const MOBILE_ROUTE_SECURITY_MATRIX: Record<string, MobileRouteSecurityRule> = {
  '/api/mobile/v1/contracts': {
    route: '/api/mobile/v1/contracts',
    accessClass: 'public_bootstrap',
    requiresSession: false,
    requiresDeviceBinding: false,
    supportsAppCheck: false,
    rateLimitPolicy: 'cdn_cache_300s',
  },
  '/api/mobile/v1/releases/latest': {
    route: '/api/mobile/v1/releases/latest',
    accessClass: 'public_bootstrap',
    requiresSession: false,
    requiresDeviceBinding: false,
    supportsAppCheck: false,
    rateLimitPolicy: 'cdn_cache_30s',
  },
  '/api/mobile/v1/pairing:public': {
    route: '/api/mobile/v1/pairing',
    accessClass: 'public_device_flow',
    requiresSession: false,
    requiresDeviceBinding: true,
    supportsAppCheck: false,
    rateLimitPolicy: 'pg_rl_init_10_5m_exchange_40_5m',
  },
  '/api/mobile/v1/pairing:consent': {
    route: '/api/mobile/v1/pairing',
    accessClass: 'staff_consent',
    requiresSession: true,
    requiresDeviceBinding: false,
    supportsAppCheck: true,
    rateLimitPolicy: 'pg_rl_consent_10_5m',
  },
  '/api/mobile/v1/pairing/verify': {
    route: '/api/mobile/v1/pairing/verify',
    accessClass: 'paired_token',
    requiresSession: false,
    requiresDeviceBinding: true,
    supportsAppCheck: false,
    rateLimitPolicy: 'token_ttl_30d_and_revocation',
  },
  '/api/mobile/v1/dashboard/summary': {
    route: '/api/mobile/v1/dashboard/summary',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    supportsAppCheck: true,
    rateLimitPolicy: 'session_and_org_scoped',
  },
  '/api/mobile/v1/devices': {
    route: '/api/mobile/v1/devices',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: true,
    supportsAppCheck: true,
    rateLimitPolicy: 'max_50_devices_per_scope',
  },
  '/api/mobile/v1/sync': {
    route: '/api/mobile/v1/sync',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    supportsAppCheck: true,
    rateLimitPolicy: 'entitlement_db_writes_per_min_batch_25',
  },
  '/api/mobile/v1/watch/approvals': {
    route: '/api/mobile/v1/watch/approvals',
    accessClass: 'high_sensitivity_companion',
    requiresSession: true,
    requiresDeviceBinding: true,
    supportsAppCheck: true,
    rateLimitPolicy: 'max_10_pending_nonces_2m_ttl',
  },
  '/api/mobile/v1/notifications/feed': {
    route: '/api/mobile/v1/notifications/feed',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    supportsAppCheck: true,
    rateLimitPolicy: 'bounded_feed_limit',
  },
  '/api/mobile/v1/notifications/preferences': {
    route: '/api/mobile/v1/notifications/preferences',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: false,
    supportsAppCheck: true,
    rateLimitPolicy: 'zod_strict_schema',
  },
  '/api/mobile/v1/notifications/register': {
    route: '/api/mobile/v1/notifications/register',
    accessClass: 'authenticated_workspace',
    requiresSession: true,
    requiresDeviceBinding: true,
    supportsAppCheck: true,
    rateLimitPolicy: 'token_max_2048b_no_stub_tokens',
  },
};

export function resolveClientPlatformHeader(req: Request | NextRequest): ClientPlatformClass {
  const raw = (req.headers.get('x-starx-client-platform') || '').trim().toLowerCase();
  if (ATTESTATION_CAPABLE_PLATFORMS.has(raw as ClientPlatformClass) || ATTESTATION_EXEMPT_PLATFORMS.has(raw as ClientPlatformClass)) {
    return raw as ClientPlatformClass;
  }
  return 'unknown';
}

export interface PlatformAppCheckOutcome {
  allowed: boolean;
  platform: ClientPlatformClass;
  routeKey: string;
  exemptReason?: 'route_exempt' | 'platform_not_play_integrity_capable';
  appCheck?: AppCheckVerificationResult;
}

/**
 * Evaluates Firebase App Check ONLY where the route and client platform support it.
 * - Windows / Linux / macOS / ChromeOS / Wear / Watch / TV / Web clients are NEVER blocked
 *   for lacking Play Integrity tokens; they rely on JWT + org membership + device binding.
 * - If a client explicitly supplies X-Firebase-AppCheck, it is ALWAYS verified regardless of platform.
 */
export async function verifyPlatformAwareAppCheck(
  req: NextRequest,
  routeKey: keyof typeof MOBILE_ROUTE_SECURITY_MATRIX
): Promise<PlatformAppCheckOutcome> {
  const rule = MOBILE_ROUTE_SECURITY_MATRIX[routeKey];
  const platform = resolveClientPlatformHeader(req);
  const hasHeader = Boolean(req.headers.get('x-firebase-appcheck') || req.headers.get('X-Firebase-AppCheck'));

  if (!rule || (!rule.supportsAppCheck && !hasHeader)) {
    return { allowed: true, platform, routeKey, exemptReason: 'route_exempt' };
  }

  if (!hasHeader && ATTESTATION_EXEMPT_PLATFORMS.has(platform)) {
    return {
      allowed: true,
      platform,
      routeKey,
      exemptReason: 'platform_not_play_integrity_capable',
    };
  }

  const check = await verifyAppCheckRequest(req);
  return {
    allowed: check.allowed,
    platform,
    routeKey,
    appCheck: check.result,
  };
}

/**
 * Verifies optional X-Device-ID is NOT revoked inside native_device_sessions for the active user + org.
 * Allows requests without X-Device-ID (e.g. web/legacy clients), and fails closed (403) if a supplied
 * device ID is explicitly revoked or malformed when DB is configured.
 */
export async function assertSuppliedDeviceNotRevoked(params: {
  req: Request | NextRequest;
  userId: string;
  organizationId: string;
}): Promise<{ ok: true } | { ok: false; status: 400 | 403 | 503; code: string; error: string }> {
  const raw = params.req.headers.get('x-device-id')?.trim();
  if (!raw) return { ok: true };
  if (raw.length < 8 || raw.length > 128 || /[\r\n\t]/.test(raw)) {
    return { ok: false, status: 400, code: 'INVALID_DEVICE_ID', error: 'Malformed X-Device-ID header.' };
  }
  if (!isSupabaseAdminConfigured) return { ok: true };

  const { data, error } = await supabaseAdmin
    .from('native_device_sessions')
    .select('revoked_at, organization_id')
    .eq('user_id', params.userId)
    .eq('device_id', raw)
    .eq('organization_id', params.organizationId)
    .maybeSingle();

  if (error) {
    return { ok: false, status: 503, code: 'DEVICE_CHECK_UNAVAILABLE', error: 'Unable to verify device state.' };
  }
  if (data?.revoked_at) {
    return { ok: false, status: 403, code: 'DEVICE_REVOKED', error: 'This device session has been revoked. Sign in again.' };
  }
  return { ok: true };
}
