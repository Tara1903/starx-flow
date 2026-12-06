export type ReleaseUpdatePolicy = "optional" | "mandatory";
export type ReleaseApprovalStatus = "approved" | "prepared" | "withdrawn";

export interface AndroidReleaseManifestEntry {
  version: string;
  versionCode: number;
  channel: "production" | "beta";
  publishedAt: string;
  minAndroid: string;
  minAndroidSdk: number;
  minSupportedVersionCode: number;
  updatePolicy: ReleaseUpdatePolicy;
  approvalStatus: ReleaseApprovalStatus;
  bytes: number;
  sha256: string;
  filename: string;
  downloadPath: string;
  iconPath: string;
  releaseNotes: string[];
}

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
    versionCode: 8,
    channel: "production",
    publishedAt: "2026-12-06T15:24:00Z",
    minAndroid: "8.0",
    minAndroidSdk: 26,
    minSupportedVersionCode: 6,
    updatePolicy: "optional",
    approvalStatus: "prepared",
    bytes: 4_322_902,
    sha256: "560f0bc5c9b79c39af42fec9de76a8870da61dcecbbe01cc106db130577090e0",
    filename: "StarX-Flow-1.0.1.apk",
    downloadPath: "/api/downloads/android",
    iconPath: "/assets/starx-flow-android-icon.webp",
    releaseNotes: [
      "Added native Subscription & Usage Center showing active plan, 7-day trial countdown, AI credit wallet, resource quotas, purchased add-ons, and entitlement flags.",
      "Added Native In-App Update System with background update discovery, release notes modal, SHA-256 and signing-certificate verification, and Android FileProvider installer.",
      "Added Firebase app_update notification routing directly to Settings → Application Updates.",
    ],
  },
  ANDROID_RELEASE,
];

export function getAndroidDownloadObject(env: NodeJS.ProcessEnv = process.env): string | null {
  if (
    env.VERCEL_ENV !== "production" ||
    env.STARX_ANDROID_APPROVED_SHA256 !== ANDROID_RELEASE.sha256 ||
    !env.SUPABASE_SERVICE_ROLE_KEY ||
    !(env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL)
  ) return null;

  return `android/${ANDROID_RELEASE.sha256}/${ANDROID_RELEASE.filename}`;
}

export function getPublicAndroidReleaseManifest(
  env: NodeJS.ProcessEnv = process.env,
  baseUrl = "https://starx-flow.runs-on.dev",
) {
  const approved =
    env.VERCEL_ENV === "production"
      ? env.STARX_ANDROID_APPROVED_SHA256 === ANDROID_RELEASE.sha256
      : true;
  return {
    applicationId: "com.starxflow.mobile",
    versionName: ANDROID_RELEASE.version,
    versionCode: ANDROID_RELEASE.versionCode,
    channel: ANDROID_RELEASE.channel,
    publishedAt: ANDROID_RELEASE.publishedAt,
    bytes: ANDROID_RELEASE.bytes,
    sha256: ANDROID_RELEASE.sha256,
    filename: ANDROID_RELEASE.filename,
    downloadUrl: `${baseUrl.replace(/\/+$/, "")}${ANDROID_RELEASE.downloadPath}`,
    minAndroid: ANDROID_RELEASE.minAndroid,
    minAndroidSdk: ANDROID_RELEASE.minAndroidSdk,
    minSupportedVersionCode: ANDROID_RELEASE.minSupportedVersionCode,
    updatePolicy: ANDROID_RELEASE.updatePolicy,
    approvalStatus: approved ? ANDROID_RELEASE.approvalStatus : ("withdrawn" as ReleaseApprovalStatus),
    approved,
    releaseNotes: ANDROID_RELEASE.releaseNotes,
  };
}
