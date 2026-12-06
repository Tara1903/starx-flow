import {
  ANDROID_RELEASE,
  ANDROID_RELEASE_HISTORY,
  formatPublicReleaseManifest,
  getAndroidDownloadObject,
  mapDbReleaseRow,
  type AndroidReleaseAuditEntry,
  type AndroidReleaseManifestEntry,
  type PublicAndroidReleaseManifest,
} from "./androidRelease";
import { isSupabaseAdminConfigured, supabaseAdmin } from "./supabaseAdmin";

const RELEASE_COLUMNS =
  "version_code,version_name,application_id,channel,published_at,bytes,sha256,filename,download_path,icon_path,min_android,min_android_sdk,min_supported_version_code,update_policy,approval_status,is_active,release_notes";

export async function listAndroidReleaseHistory(): Promise<AndroidReleaseManifestEntry[]> {
  if (!isSupabaseAdminConfigured) return ANDROID_RELEASE_HISTORY;
  try {
    const { data, error } = await supabaseAdmin
      .from("android_releases")
      .select(RELEASE_COLUMNS)
      .order("version_code", { ascending: false })
      .limit(50);

    if (error || !data || data.length === 0) {
      return ANDROID_RELEASE_HISTORY;
    }
    return data.map((row) => mapDbReleaseRow(row as Record<string, unknown>));
  } catch {
    return ANDROID_RELEASE_HISTORY;
  }
}

export async function getActiveAndroidRelease(): Promise<AndroidReleaseManifestEntry | null> {
  if (!isSupabaseAdminConfigured) return ANDROID_RELEASE;
  try {
    const { data, error } = await supabaseAdmin
      .from("android_releases")
      .select(RELEASE_COLUMNS)
      .eq("channel", "production")
      .eq("is_active", true)
      .order("version_code", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      // Fallback to canonical static release only if table query fails (e.g. local/unmigrated)
      return ANDROID_RELEASE;
    }
    if (!data) {
      // Check whether any rows exist in table: if rows exist and none is active (e.g. withdrawn), return null
      const { count } = await supabaseAdmin
        .from("android_releases")
        .select("version_code", { count: "exact", head: true });
      return count && count > 0 ? null : ANDROID_RELEASE;
    }
    return mapDbReleaseRow(data as Record<string, unknown>);
  } catch {
    return ANDROID_RELEASE;
  }
}

export async function resolvePublicAndroidReleaseManifest(
  env: NodeJS.ProcessEnv = process.env,
  baseUrl = "https://starx-flow.runs-on.dev",
): Promise<PublicAndroidReleaseManifest> {
  const active = await getActiveAndroidRelease();
  if (!active) {
    return formatPublicReleaseManifest(
      {
        ...ANDROID_RELEASE,
        approvalStatus: "withdrawn",
        isActive: false,
      },
      env,
      baseUrl,
    );
  }
  return formatPublicReleaseManifest(active, env, baseUrl);
}

export async function resolveActiveAndroidDownload(env: NodeJS.ProcessEnv = process.env): Promise<{
  object: string;
  release: AndroidReleaseManifestEntry;
} | null> {
  const active = await getActiveAndroidRelease();
  if (!active) return null;
  const object = getAndroidDownloadObject(env, active);
  if (!object) return null;
  return { object, release: active };
}

export async function verifyAndroidArtifactInBucket(
  sha256: string,
  filename: string,
): Promise<{ exists: boolean; sizeBytes?: number; error?: string }> {
  if (!isSupabaseAdminConfigured) {
    return { exists: false, error: "Supabase Storage is unavailable." };
  }
  const normalizedSha = sha256.trim().toLowerCase();
  const { data, error } = await supabaseAdmin.storage
    .from("mobile-releases")
    .list(`android/${normalizedSha}`, { limit: 20 });

  if (error) {
    return { exists: false, error: "Failed to inspect mobile-releases storage bucket." };
  }
  const match = (data ?? []).find((entry) => entry.name === filename);
  if (!match) {
    return { exists: false, error: `Artifact android/${normalizedSha}/${filename} not found in mobile-releases bucket.` };
  }
  const size = typeof (match.metadata as { size?: unknown } | null)?.size === "number"
    ? Number((match.metadata as { size: number }).size)
    : undefined;
  return { exists: true, sizeBytes: size };
}

export async function listAndroidReleaseAuditLogs(limit = 30): Promise<AndroidReleaseAuditEntry[]> {
  if (!isSupabaseAdminConfigured) return [];
  try {
    const { data, error } = await supabaseAdmin
      .from("android_release_audit_logs")
      .select("id,version_code,actor_id,actor_email,action,summary,details,created_at")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      versionCode: row.version_code != null ? Number(row.version_code) : null,
      actorId: row.actor_id ? String(row.actor_id) : null,
      actorEmail: row.actor_email ? String(row.actor_email) : null,
      action: row.action as AndroidReleaseAuditEntry["action"],
      summary: String(row.summary),
      details: (row.details as Record<string, unknown>) ?? {},
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

export async function recordAndroidReleaseAuditLog(params: {
  versionCode?: number | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: AndroidReleaseAuditEntry["action"];
  summary: string;
  details?: Record<string, unknown>;
}) {
  if (!isSupabaseAdminConfigured) return;
  try {
    await supabaseAdmin.from("android_release_audit_logs").insert({
      version_code: params.versionCode ?? null,
      actor_id: params.actorId ?? null,
      actor_email: params.actorEmail ?? null,
      action: params.action,
      summary: params.summary,
      details: params.details ?? {},
    });
  } catch {
    // Non-blocking audit logging failure must not hide completed state changes
  }
}
