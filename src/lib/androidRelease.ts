export type ReleaseUpdatePolicy = "optional" | "mandatory";
export type ReleaseApprovalStatus = "approved" | "prepared" | "withdrawn";

export interface AndroidReleaseManifestEntry {
  version: string;
  versionCode: number;
  channel: "production" | "beta";
  publishedAt: string | null;
  minAndroid: string;
  minAndroidSdk: number;
  minSupportedVersionCode: number;
  updatePolicy: ReleaseUpdatePolicy;
  approvalStatus: ReleaseApprovalStatus;
  isActive?: boolean;
  bytes: number;
  sha256: string;
  filename: string;
  downloadPath: string;
  iconPath: string;
  releaseNotes: string[];
}

export interface PublicAndroidReleaseManifest {
  applicationId: string;
  versionName: string;
  versionCode: number;
  channel: "production" | "beta";
  publishedAt: string;
  bytes: number;
  sha256: string;
  filename: string;
  downloadUrl: string;
  minAndroid: string;
  minAndroidSdk: number;
  minSupportedVersionCode: number;
  updatePolicy: ReleaseUpdatePolicy;
  approvalStatus: ReleaseApprovalStatus;
  approved: boolean;
  releaseNotes: string[];
}

export interface AndroidReleaseAuditEntry {
  id: string;
  versionCode: number | null;
  actorId: string | null;
  actorEmail: string | null;
  action: "register" | "update_metadata" | "approve_publish" | "withdraw" | "announce_fcm";
  summary: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export const PUBLISHED_ANDROID_RELEASE: AndroidReleaseManifestEntry = {
  version: "1.1.2",
  versionCode: 12,
  channel: "production",
  publishedAt: "2027-01-02T16:13:00Z",
  minAndroid: "10.0",
  minAndroidSdk: 29,
  minSupportedVersionCode: 11,
  updatePolicy: "optional",
  approvalStatus: "approved",
  isActive: true,
  bytes: 17_215_719,
  sha256: "9e3fc9ab31bfa815a20f2b6d41b6dddef832ee90f83fddd64e4d21591447e88b",
  filename: "StarXFlow-Android-universal-1.1.2-signed.apk",
  downloadPath: "https://github.com/Tara1903/starx-flow-releases/releases/download/v1.1.3-phase8/StarXFlow-Android-universal-1.1.2-signed.apk",
  iconPath: "/assets/starx-flow-android-icon.webp",
  releaseNotes: [
    "Universal signed APK covering arm64-v8a, armeabi-v7a, x86, and x86_64 (Android 10.0+ / API 29).",
    "Fixed clipped Continue button on compact phone layouts in Settings -> Devices & Pairing and added live camera QR code scanning (Google Play Services Code Scanner).",
    "Includes infinite-loading fix, FCM push notifications, Crashlytics, Performance monitoring, live notification feed, and offline outbox.",
  ],
};

export const ANDROID_RELEASE: AndroidReleaseManifestEntry = {
  version: "1.0.0",
  versionCode: 6,
  channel: "production",
  publishedAt: "2026-12-06T11:18:00Z",
  minAndroid: "8.0",
  minAndroidSdk: 26,
  minSupportedVersionCode: 6,
  updatePolicy: "optional",
  approvalStatus: "approved",
  isActive: true,
  bytes: 4_273_286,
  sha256: "5651e683291dcfcae42e9316d1615923bf29d6b4f340647bcdc92787d5dc64e8",
  filename: "StarX-Flow-1.0.0.apk",
  downloadPath: "/api/downloads/android",
  iconPath: "/assets/starx-flow-android-icon.webp",
  releaseNotes: [
    "Initial StarX Flow 1.0.0 Android release with CRM, Calendar, Orders, Inbox, AI Playground, Offline Outbox, and Firebase push alerts.",
  ],
};

export const ANDROID_RELEASE_HISTORY: AndroidReleaseManifestEntry[] = [
  {
    version: "1.0.1",
    versionCode: 9,
    channel: "production",
    publishedAt: null,
    minAndroid: "8.0",
    minAndroidSdk: 26,
    minSupportedVersionCode: 6,
    updatePolicy: "optional",
    approvalStatus: "prepared",
    isActive: false,
    bytes: 4_322_930,
    sha256: "1561122d4d74d40ffb8a1376f92485d15f4c3c7e36eab8f711a29e349127a29a",
    filename: "StarX-Flow-1.0.1.apk",
    downloadPath: "/api/downloads/android",
    iconPath: "/assets/starx-flow-android-icon.webp",
    releaseNotes: [
      "Added native Subscription & Usage Center showing active plan, 7-day trial countdown, AI credit wallet, resource quotas, purchased add-ons, and entitlement flags.",
      "Added Native In-App Update System with JobScheduler battery-efficient background discovery, HTTP Range & cached-APK download recovery, SHA-256 and signing-certificate verification, and Android FileProvider installer.",
      "Added Firebase app_update notification routing directly to Settings -> Application Updates.",
    ],
  },
  ANDROID_RELEASE,
];

export function formatPublicReleaseManifest(
  entry: AndroidReleaseManifestEntry,
  env: NodeJS.ProcessEnv = process.env,
  baseUrl = "https://starx-flow.runs-on.dev",
): PublicAndroidReleaseManifest {
  const isExternalDownload = /^https:\/\//i.test(entry.downloadPath);
  const checksumApproved =
    isExternalDownload
      ? true
      : env.VERCEL_ENV === "production"
        ? env.STARX_ANDROID_APPROVED_SHA256 === entry.sha256
        : !env.STARX_ANDROID_APPROVED_SHA256 || env.STARX_ANDROID_APPROVED_SHA256 === entry.sha256;
  const approved = entry.approvalStatus === "approved" && checksumApproved;

  return {
    applicationId: "com.starxflow.mobile",
    versionName: entry.version,
    versionCode: entry.versionCode,
    channel: entry.channel,
    publishedAt: entry.publishedAt || new Date(0).toISOString(),
    bytes: entry.bytes,
    sha256: entry.sha256,
    filename: entry.filename,
    downloadUrl: isExternalDownload
      ? entry.downloadPath
      : `${baseUrl.replace(/\/+$/, "")}${entry.downloadPath}`,
    minAndroid: entry.minAndroid,
    minAndroidSdk: entry.minAndroidSdk,
    minSupportedVersionCode: entry.minSupportedVersionCode,
    updatePolicy: entry.updatePolicy,
    approvalStatus: approved
      ? "approved"
      : entry.approvalStatus === "withdrawn"
        ? "withdrawn"
        : "prepared",
    approved,
    releaseNotes: entry.releaseNotes,
  };
}

export function getPublicAndroidReleaseManifest(
  env: NodeJS.ProcessEnv = process.env,
  baseUrl = "https://starx-flow.runs-on.dev",
): PublicAndroidReleaseManifest {
  return formatPublicReleaseManifest(ANDROID_RELEASE, env, baseUrl);
}

export function getAndroidDownloadObject(
  env: NodeJS.ProcessEnv = process.env,
  release: AndroidReleaseManifestEntry = ANDROID_RELEASE,
): string | null {
  if (
    release.approvalStatus !== "approved" ||
    env.VERCEL_ENV !== "production" ||
    env.STARX_ANDROID_APPROVED_SHA256 !== release.sha256 ||
    !env.SUPABASE_SERVICE_ROLE_KEY ||
    !(env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL)
  ) {
    return null;
  }

  return `android/${release.sha256}/${release.filename}`;
}

export function mapDbReleaseRow(row: Record<string, unknown>): AndroidReleaseManifestEntry {
  const rawNotes = Array.isArray(row.release_notes) ? row.release_notes : [];
  return {
    version: String(row.version_name ?? "1.1.1"),
    versionCode: Number(row.version_code ?? 0),
    channel: row.channel === "beta" ? "beta" : "production",
    publishedAt: row.published_at ? String(row.published_at) : null,
    minAndroid: String(row.min_android ?? "10.0"),
    minAndroidSdk: Number(row.min_android_sdk ?? 29),
    minSupportedVersionCode: Number(row.min_supported_version_code ?? 11),
    updatePolicy: row.update_policy === "mandatory" ? "mandatory" : "optional",
    approvalStatus:
      row.approval_status === "approved" || row.approval_status === "withdrawn"
        ? row.approval_status
        : "prepared",
    isActive: Boolean(row.is_active),
    bytes: Number(row.bytes ?? 0),
    sha256: String(row.sha256 ?? ""),
    filename: String(row.filename ?? "StarX-Flow.apk"),
    downloadPath: String(row.download_path ?? "/api/downloads/android"),
    iconPath: String(row.icon_path ?? "/assets/starx-flow-android-icon.webp"),
    releaseNotes: rawNotes.filter((item): item is string => typeof item === "string" && item.trim().length > 0),
  };
}
