import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabaseAdmin";
import { ANDROID_RELEASE, ANDROID_RELEASE_HISTORY, getPublicAndroidReleaseManifest } from "@/lib/androidRelease";

async function verifyAdmin(req: NextRequest) {
  if (!isSupabaseAdminConfigured) {
    return { ok: false as const, res: NextResponse.json({ error: "Database unavailable" }, { status: 503 }) };
  }
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return { ok: false as const, res: NextResponse.json({ error: "Administrator sign-in required" }, { status: 401 }) };
  }
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) {
    return { ok: false as const, res: NextResponse.json({ error: "Administrator sign-in required" }, { status: 401 }) };
  }
  const { data: profile } = await supabaseAdmin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!profile || profile.role !== "admin") {
    return { ok: false as const, res: NextResponse.json({ error: "Platform administrator role required" }, { status: 403 }) };
  }
  return { ok: true as const, userId: user.id };
}

export async function GET(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin.ok) return admin.res;

  const current = getPublicAndroidReleaseManifest(process.env);
  return NextResponse.json({
    success: true,
    publishedRelease: ANDROID_RELEASE,
    manifest: current,
    history: ANDROID_RELEASE_HISTORY,
  });
}
