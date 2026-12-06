export const ANDROID_RELEASE = {
  version: "1.0.0",
  versionCode: 6,
  minAndroid: "8.0",
  bytes: 4_273_286,
  sha256: "5651e683291dcfcae42e9316d1615923bf29d6b4f340647bcdc92787d5dc64e8",
  filename: "StarX-Flow-1.0.0.apk",
  downloadPath: "/api/downloads/android",
  iconPath: "/assets/starx-flow-android-icon.webp",
} as const;

export function getAndroidDownloadObject(env: NodeJS.ProcessEnv = process.env): string | null {
  if (
    env.VERCEL_ENV !== "production" ||
    env.STARX_ANDROID_APPROVED_SHA256 !== ANDROID_RELEASE.sha256 ||
    !env.SUPABASE_SERVICE_ROLE_KEY ||
    !(env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL)
  ) return null;

  return `android/${ANDROID_RELEASE.sha256}/${ANDROID_RELEASE.filename}`;
}
