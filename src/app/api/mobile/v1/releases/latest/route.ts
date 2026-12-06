import { NextResponse } from "next/server";
import { resolvePublicAndroidReleaseManifest } from "@/lib/androidReleaseStore";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "public, max-age=30, s-maxage=30",
};

export async function GET() {
  const baseUrl =
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://starx-flow.runs-on.dev";
  const manifest = await resolvePublicAndroidReleaseManifest(process.env, baseUrl);
  return NextResponse.json(
    {
      success: true,
      release: manifest,
    },
    { status: 200, headers },
  );
}
