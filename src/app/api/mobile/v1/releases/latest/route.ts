import { NextResponse } from "next/server";
import { getPublicAndroidReleaseManifest } from "@/lib/androidRelease";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "public, max-age=60, s-maxage=60",
};

export async function GET() {
  const baseUrl =
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://starx-flow.runs-on.dev";
  const manifest = getPublicAndroidReleaseManifest(process.env, baseUrl);
  return NextResponse.json(
    {
      success: true,
      release: manifest,
    },
    { status: 200, headers },
  );
}
