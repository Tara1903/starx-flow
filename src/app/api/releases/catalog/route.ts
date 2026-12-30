import { NextResponse } from 'next/server';
import { resolvePublicAndroidReleaseManifest } from '@/lib/androidReleaseStore';
import { buildUnifiedReleaseCatalogPayload } from '@/lib/releases/platformCatalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  const baseUrl =
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev';
  const catalog = buildUnifiedReleaseCatalogPayload();
  const nativeUpdater = await resolvePublicAndroidReleaseManifest(process.env, baseUrl).catch(
    () => null,
  );

  return NextResponse.json(
    {
      success: true,
      ...catalog,
      nativeUpdater,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
    },
  );
}
