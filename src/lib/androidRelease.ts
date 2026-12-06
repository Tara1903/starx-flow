export const ANDROID_RELEASE = {
  version: "1.0.0",
  versionCode: 3,
  minAndroid: "8.0",
  bytes: 4_273_286,
  sha256: "d99e022d3f0e515d9bf28a548038261d0908a98876200e123f01ee8be18d7bee",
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
