import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

/**
 * Public, non-secret capability descriptor for versioned StarX Flow native clients (D-706).
 * Contains zero credentials, keys, or customer data.
 */
export async function GET() {
  return NextResponse.json(
    {
      apiVersion: '1.1',
      minSupportedClientVersion: '1.0.0',
      auth: {
        header: 'Authorization: Bearer <supabase_jwt>',
        workspaceHeader: 'X-Organization-ID',
        otp: {
          length: 8,
          format: 'alphanumeric_unambiguous',
          alphabet: '23456789ABCDEFGHJKMNPQRSTUVWXYZ',
          expirySeconds: 600,
          resendCooldownSeconds: 30,
        },
        oauthPkce: 'S256',
        firstPartyBrowserAuth: {
          authorizePage: '/auth/native',
          sessionEndpoint: '/api/auth/native/session',
          authorizeEndpoint: '/api/auth/native/authorize',
          tokenEndpoint: '/api/auth/native/token',
          refreshEndpoint: '/api/auth/native/refresh',
          providers: ['starx', 'google'],
        },
      },
      billing: {
        merchantOfRecord: 'creem',
        checkoutSurface: 'system_browser_only',
      },
      sync: {
        endpoint: '/api/mobile/v1/sync',
        cursorType: 'monotonic_seq',
        maxBatchSize: 25,
        allowedEntities: ['task', 'lead', 'insight', 'conflict'],
      },
      endpoints: {
        dashboardSummary: '/api/mobile/v1/dashboard/summary',
        devices: '/api/mobile/v1/devices',
        pairing: '/api/mobile/v1/pairing',
        watchApprovals: '/api/mobile/v1/watch/approvals',
        releasesLatest: '/api/mobile/v1/releases/latest',
      },
      supportedPlatforms: [
        'android_phone',
        'android_tablet',
        'android_foldable',
        'chromeos',
        'windows',
        'linux',
        'macos',
        'ios_phone',
        'ios_tablet',
        'wear_os',
        'watchos',
        'android_tv',
        'tvos',
      ],
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=300, s-maxage=300',
      },
    }
  );
}
