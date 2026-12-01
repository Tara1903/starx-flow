/**
 * StarX-Flow Zero-Dependency Meta Environment Isolation Guard
 * Prevents local development System User tokens and global env fallbacks
 * from leaking across tenant boundaries or into production runtimes.
 */

export const INTERNAL_PLATFORM_ORG_ID = '215ae89e-80bc-40f8-89e4-5dfd1254ddbe';
export const INTERNAL_PLATFORM_OWNER_ID = '230a2984-8c0b-489f-abda-b31fbcddf742';

/**
 * Throws if a local development Meta System User token is set inside a production runtime.
 */
export function assertNoDevMetaTokenInProduction(): void {
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
  const devToken = (process.env.META_DEV_SYSTEM_USER_TOKEN || '').trim();
  if (isProd && devToken && !devToken.includes('placeholder') && !devToken.includes('your-')) {
    throw new Error(
      'SECURITY VIOLATION: Local development Meta System User token is present in a production environment.'
    );
  }
}

/**
 * Determines whether global Meta/WhatsApp env fallback is allowed for a workspace.
 * Customer workspaces in production NEVER inherit a shared global environment token.
 */
export function isMetaGlobalEnvFallbackAllowed(
  organizationId?: string | null,
  isDbConfigured = true
): boolean {
  assertNoDevMetaTokenInProduction();

  if (process.env.NODE_ENV === 'production') {
    return (
      process.env.ALLOW_GLOBAL_WHATSAPP_ENV_FALLBACK === 'true' &&
      organizationId === INTERNAL_PLATFORM_ORG_ID
    );
  }

  if (!organizationId || !isDbConfigured) {
    return true;
  }

  return process.env.ALLOW_GLOBAL_WHATSAPP_ENV_FALLBACK !== 'false';
}
