import { resolveActiveAndroidDownload } from "@/lib/androidReleaseStore";
import { isSupabaseAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};

export async function GET() {
  const active = await resolveActiveAndroidDownload(process.env);
  if (!active || !isSupabaseAdminConfigured) {
    return new Response("Android download is unavailable.", { status: 404, headers: privateHeaders });
  }

  try {
    const { data, error } = await supabaseAdmin.storage.from("mobile-releases").createSignedUrl(
      active.object,
      120,
      { download: active.release.filename },
    );
    if (!error && data?.signedUrl) {
      return new Response(null, {
        status: 302,
        headers: { ...privateHeaders, Location: data.signedUrl },
      });
    }
  } catch {
    // Storage details and signed URLs stay out of logs and error responses.
  }
  return new Response("Android download is temporarily unavailable.", { status: 503, headers: privateHeaders });
}
