import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Android Digital Asset Links for Verified App Links (`https://starx-flow.runs-on.dev/auth/native/callback`).
 * Configure `ANDROID_APP_LINK_SHA256_FINGERPRINTS` (comma-separated colon-hex SHA-256 cert fingerprints)
 * on Vercel Production with Play App Signing + authorized testing cert fingerprints.
 */
export async function GET() {
  const raw = process.env.ANDROID_APP_LINK_SHA256_FINGERPRINTS || '';
  const fingerprints = raw
    .split(',')
    .map((v) => v.trim().toUpperCase())
    .filter((v) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(v));

  if (fingerprints.length === 0) {
    return NextResponse.json(
      [],
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  return NextResponse.json(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'com.starxflow.mobile',
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300',
      },
    }
  );
}
