import { ANDROID_RELEASE, getAndroidDownloadObject } from "@/lib/androidRelease";
import { isSupabaseAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};

export async function GET() {
  const object = getAndroidDownloadObject();
  if (!object || !isSupabaseAdminConfigured) {
    return new Response("Android download is unavailable.", { status: 404, headers: privateHeaders });
  }

  try {
    const { data, error } = await supabaseAdmin.storage.from("mobile-releases").createSignedUrl(
      object,
      120,
      { download: ANDROID_RELEASE.filename },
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
