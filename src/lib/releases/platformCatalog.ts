export type PlatformFamily = 'desktop' | 'mobile' | 'wearable_tv' | 'web';

export type ReleasePublicationStatus =
  | 'verified_direct'
  | 'beta_direct'
  | 'live_pwa'
  | 'blocked_host'
  | 'source_ready';

export type ReleaseChannel = 'production' | 'beta' | 'web' | 'upcoming';

export type DetectedPlatformId =
  | 'windows'
  | 'android'
  | 'chromeos'
  | 'macos'
  | 'linux'
  | 'ios'
  | 'ipados'
  | 'unknown';

export type ShowcaseDeviceKey = 'desktop' | 'phone' | 'tablet' | 'tv' | 'watch';

export interface PlatformArtifact {
  readonly id: string;
  readonly label: string;
  readonly format: string;
  readonly architecture: string;
  readonly filename: string;
  readonly downloadUrl: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly signingSummary: string;
  readonly recommended?: boolean;
  readonly verifyCommandWin?: string;
  readonly verifyCommandUnix?: string;
}

export interface PlatformReleaseEntry {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly family: PlatformFamily;
  readonly deviceKey: ShowcaseDeviceKey;
  readonly applicationId: string;
  readonly version: string;
  readonly buildNumber: number | null;
  readonly channel: ReleaseChannel;
  readonly status: ReleasePublicationStatus;
  readonly statusLabel: string;
  readonly minOs: string;
  readonly architectureLabel: string;
  readonly publishedAt: string | null;
  readonly firebaseStatus: string;
  readonly storeStatus: string;
  readonly summary: string;
  readonly blockerNote?: string;
  readonly installSteps: readonly string[];
  readonly releaseNotes: readonly string[];
  readonly artifacts: readonly PlatformArtifact[];
  readonly webLaunchUrl?: string;
  readonly releaseTag?: string;
  readonly checksumsUrl?: string;
}

export const PHASE8_COMPANION_TAG = 'v1.1.2-phase8';
export const PHASE8_ANDROID_TAG = 'v1.1.1-phase8';
export const PHASE8_RELEASE_TAG = 'v1.1.0-phase8';
export const PHASE8_RELEASE_PAGE_URL = `https://github.com/Tara1903/starx-flow/releases/tag/${PHASE8_ANDROID_TAG}`;
export const PHASE8_CHECKSUMS_URL = `https://github.com/Tara1903/starx-flow/releases/download/${PHASE8_ANDROID_TAG}/SHA256SUMS.txt`;
export const PHASE8_CHECKSUMS_SHA256 = 'b3373aa79d83ab63dab2260ddba522ad498a62b32495622849ce264e990c2a84';
export const ANDROID_SIGNER_CERT_SHA256 =
  'E9:BA:16:60:16:E2:FF:F0:70:D3:5D:68:2C:09:60:72:82:1F:CB:90:71:F6:D8:5B:B0:5F:15:7E:23:50:4B:90';
export const PHASE8_RELEASE_DATE = '2026-12-31T09:35:00Z';

function ghAsset(filename: string, tag = PHASE8_RELEASE_TAG): string {
  return `https://github.com/Tara1903/starx-flow/releases/download/${tag}/${filename}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.round(bytes / 1_000)} KB`;
}

export const PLATFORM_RELEASES: readonly PlatformReleaseEntry[] = [
  {
    id: 'windows',
    name: 'Windows Desktop',
    shortName: 'Windows',
    family: 'desktop',
    deviceKey: 'desktop',
    applicationId: 'com.starxflow.desktop',
    version: '1.1.0',
    buildNumber: 1,
    channel: 'production',
    status: 'verified_direct',
    statusLabel: 'Direct Install',
    minOs: 'Windows 10 / 11 (64-bit)',
    architectureLabel: 'x86_64',
    publishedAt: PHASE8_RELEASE_DATE,
    firebaseStatus: 'Native Action Center alerts via live workspace feed (25s sync)',
    storeStatus: 'Direct sideload installer (no store required)',
    summary:
      'Native desktop workspace with volumetric StarX Liquid shell, system tray controls, Action Center notifications, and browser PKCE sign-in.',
    blockerNote:
      'EV Authenticode code signing certificate is not provisioned (₹0 phase constraint). Windows SmartScreen may show an unrecognized-app prompt on first launch — verify the SHA-256 hash below before installing.',
    installSteps: [
      'Download the .exe installer (recommended) or .msi enterprise package below.',
      'Optional: verify integrity in PowerShell with Get-FileHash <file> -Algorithm SHA256.',
      'Run the installer. If SmartScreen prompts, click More info -> Run anyway only after confirming the checksum matches.',
      'Launch StarX Flow and click Continue with StarX Flow to sign in through your browser.',
    ],
    releaseNotes: [
      'Live Windows 10/11 Action Center toast notifications powered by the authenticated workspace notification feed.',
      'Persisted Desktop alerts toggle in the system tray menu; clicking a toast opens the matching screen.',
      'Shared Notifications screen with filter tabs (All, Unread, Approvals, Escalations, Operations) and server-backed Mark all read.',
      'Unified browser PKCE authentication with zero embedded passwords.',
    ],
    artifacts: [
      {
        id: 'windows-exe',
        label: 'Windows Installer (.exe)',
        format: 'EXE',
        architecture: 'x64',
        filename: 'StarXFlow-Windows-1.1.0-phase8-x64.exe',
        downloadUrl: ghAsset('StarXFlow-Windows-1.1.0-phase8-x64.exe'),
        bytes: 129_060_352,
        sha256: '5aa6e6f8c6b81898ce12bd3d58005b081fcb7840d95f5254fcfa7be576ef6940',
        signingSummary: 'Direct installer (Authenticode pending — verify SHA-256)',
        recommended: true,
        verifyCommandWin: 'Get-FileHash StarXFlow-Windows-1.1.0-phase8-x64.exe -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-Windows-1.1.0-phase8-x64.exe',
      },
      {
        id: 'windows-msi',
        label: 'Enterprise Package (.msi)',
        format: 'MSI',
        architecture: 'x64',
        filename: 'StarXFlow-Windows-1.1.0-phase8-x64.msi',
        downloadUrl: ghAsset('StarXFlow-Windows-1.1.0-phase8-x64.msi'),
        bytes: 128_377_370,
        sha256: '27398003bd36e6a948bcea7edec1712ba855bce54cce62f72f3f280e4e3a6869',
        signingSummary: 'Direct MSI package (Authenticode pending — verify SHA-256)',
        verifyCommandWin: 'Get-FileHash StarXFlow-Windows-1.1.0-phase8-x64.msi -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-Windows-1.1.0-phase8-x64.msi',
      },
      {
        id: 'windows-zip',
        label: 'Portable Archive (.zip)',
        format: 'ZIP',
        architecture: 'x64',
        filename: 'StarXFlow-Windows-1.1.0-phase8-x64-portable.zip',
        downloadUrl: ghAsset('StarXFlow-Windows-1.1.0-phase8-x64-portable.zip'),
        bytes: 127_204_256,
        sha256: 'cd09f94119f42f91a383e96260dff31a63c5b2f59d8a826ad6d1846271fc82c3',
        signingSummary: 'Portable app bundle (no admin install required)',
        verifyCommandWin: 'Get-FileHash StarXFlow-Windows-1.1.0-phase8-x64-portable.zip -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-Windows-1.1.0-phase8-x64-portable.zip',
      },
    ],
  },
  {
    id: 'android',
    name: 'Android Phone, Tablet & Foldable',
    shortName: 'Android',
    family: 'mobile',
    deviceKey: 'phone',
    applicationId: 'com.starxflow.mobile',
    version: '1.1.1',
    buildNumber: 11,
    releaseTag: PHASE8_ANDROID_TAG,
    checksumsUrl: `https://github.com/Tara1903/starx-flow/releases/download/${PHASE8_ANDROID_TAG}/SHA256SUMS.txt`,
    channel: 'production',
    status: 'verified_direct',
    statusLabel: 'Sideload APK',
    minOs: 'Android 10.0+ (API 29)',
    architectureLabel: 'arm64-v8a / armeabi-v7a / x86_64',
    publishedAt: PHASE8_RELEASE_DATE,
    firebaseStatus: 'FCM Push, Crashlytics, Performance & bounded App Check active',
    storeStatus: 'Direct APK sideload (no Play Store required)',
    summary:
      'Adaptive native Kotlin Multiplatform app for phones, tablets, and foldables with offline outbox, FCM push notifications, Crashlytics, and unified browser PKCE auth.',
    installSteps: [
      'Download arm64-v8a (recommended for almost all modern Android phones and tablets).',
      'Allow Install unknown apps for your browser when Android prompts.',
      'Open the downloaded APK to install or upgrade cleanly in place over 1.1.0.',
      'Launch StarX Flow and tap Continue with StarX Flow to authenticate securely in your browser.',
    ],
    releaseNotes: [
      'Fixed infinite "Loading conversations…" / stuck-loading tabs (added auto-load on tab visit, parallel core preload on login, and fixed Flow .first() cancellation in InboxRepository).',
      'Added 2.5s timeout guard around Play Integrity App Check token requests so sideloaded builds never stall.',
      'Added proper empty-state messaging for brand-new workspaces and wired live notification feed + Mark all read on Android.',
      'Retains bundled google-services.json (FCM, Crashlytics, Performance) and APK v3 internal release signing.',
    ],
    artifacts: [
      {
        id: 'android-arm64',
        label: 'Android APK (arm64-v8a)',
        format: 'APK',
        architecture: 'arm64-v8a',
        filename: 'StarXFlow-Android-arm64-v8a-1.1.1-phase8-signed.apk',
        downloadUrl: ghAsset('StarXFlow-Android-arm64-v8a-1.1.1-phase8-signed.apk', PHASE8_ANDROID_TAG),
        bytes: 11_310_297,
        sha256: '63c37a4c7e1c7a77b400fa0ffbb1dd2bb06c3dc2b005ba1dd304893b819ec826',
        signingSummary: `APK v3 signed · internal release cert ${ANDROID_SIGNER_CERT_SHA256.slice(0, 23)}…`,
        recommended: true,
        verifyCommandWin: 'Get-FileHash StarXFlow-Android-arm64-v8a-1.1.1-phase8-signed.apk -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-Android-arm64-v8a-1.1.1-phase8-signed.apk',
      },
      {
        id: 'android-armv7',
        label: 'Android APK (armeabi-v7a · legacy 32-bit)',
        format: 'APK',
        architecture: 'armeabi-v7a',
        filename: 'StarXFlow-Android-armeabi-v7a-1.1.1-phase8-signed.apk',
        downloadUrl: ghAsset('StarXFlow-Android-armeabi-v7a-1.1.1-phase8-signed.apk', PHASE8_ANDROID_TAG),
        bytes: 10_892_511,
        sha256: '470e2ca548e3a1f4559afc56d095d07b3a1908f62f2d4171410f53bbbcbc18e0',
        signingSummary: `APK v3 signed · internal release cert ${ANDROID_SIGNER_CERT_SHA256.slice(0, 23)}…`,
        verifyCommandWin: 'Get-FileHash StarXFlow-Android-armeabi-v7a-1.1.1-phase8-signed.apk -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-Android-armeabi-v7a-1.1.1-phase8-signed.apk',
      },
      {
        id: 'android-x86_64',
        label: 'Android APK (x86_64 · emulators & Chromebooks)',
        format: 'APK',
        architecture: 'x86_64',
        filename: 'StarXFlow-Android-x86_64-1.1.1-phase8-signed.apk',
        downloadUrl: ghAsset('StarXFlow-Android-x86_64-1.1.1-phase8-signed.apk', PHASE8_ANDROID_TAG),
        bytes: 11_408_592,
        sha256: '9aabd5faae8da67a020a52175fb8a098f99b1fff6b8f09d7f3b58474e7692a20',
        signingSummary: `APK v3 signed · internal release cert ${ANDROID_SIGNER_CERT_SHA256.slice(0, 23)}…`,
        verifyCommandWin: 'Get-FileHash StarXFlow-Android-x86_64-1.1.1-phase8-signed.apk -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-Android-x86_64-1.1.1-phase8-signed.apk',
      },
    ],
  },
  {
    id: 'web-pwa',
    name: 'Web App & Progressive Web App',
    shortName: 'Web / PWA',
    family: 'web',
    deviceKey: 'tablet',
    applicationId: 'https://starx-flow.runs-on.dev',
    version: '1.1.0',
    buildNumber: null,
    channel: 'web',
    status: 'live_pwa',
    statusLabel: 'Live Now',
    minOs: 'Chrome, Edge, Safari, Firefox (modern HTTPS)',
    architectureLabel: 'Universal Web',
    publishedAt: PHASE8_RELEASE_DATE,
    firebaseStatus: 'Live FCM Web Push (opt-in via Dashboard Notification Bell)',
    storeStatus: 'Instant browser launch — zero install required',
    summary:
      'Full Business OS, StarX Command, AI Workforce, Autopilot, Connect MCP, and live FCM browser push notifications directly in your browser.',
    installSteps: [
      'Open https://starx-flow.runs-on.dev/dashboard and sign in.',
      'In Chrome or Edge, click the Install icon in the address bar (or Add to Home Screen on Safari) to run as a standalone app.',
      'Open the Notification Bell inside the dashboard and click Enable browser alerts to turn on FCM Web Push.',
    ],
    releaseNotes: [
      'Live FCM Web Push via CSP-safe service worker (/firebase-messaging-sw.js) with zero external CDN scripts.',
      'Backend /api/notifications/web-push configured and live with public VAPID key.',
      'Same-origin deep-link routing on background notification clicks.',
    ],
    artifacts: [],
    webLaunchUrl: '/dashboard',
  },
  {
    id: 'chromeos',
    name: 'ChromeOS',
    shortName: 'ChromeOS',
    family: 'web',
    deviceKey: 'tablet',
    applicationId: 'https://starx-flow.runs-on.dev',
    version: '1.1.0',
    buildNumber: null,
    channel: 'web',
    status: 'live_pwa',
    statusLabel: 'Live PWA',
    minOs: 'ChromeOS 115+',
    architectureLabel: 'Web / PWA (+ Android x86_64/arm64 APK)',
    publishedAt: PHASE8_RELEASE_DATE,
    firebaseStatus: 'Live FCM Web Push via ChromeOS browser',
    storeStatus: 'Google Play — Coming soon',
    summary:
      'Run StarX Flow instantly on Chromebooks as an installable Progressive Web App with FCM notifications, or sideload the signed Android APK in developer mode.',
    installSteps: [
      'Launch the Web App / PWA in Chrome on your Chromebook and click Install in the address bar.',
      'Enable browser alerts inside the dashboard Notification Bell for live FCM notifications.',
      'Optional (Android runtime): sideload the matching Android APK (x86_64 or arm64-v8a).',
    ],
    releaseNotes: [
      'Recommended experience on ChromeOS uses the live PWA with zero sideload configuration.',
    ],
    artifacts: [],
    webLaunchUrl: '/dashboard',
  },
  {
    id: 'android-tv',
    name: 'Android TV',
    shortName: 'Android TV',
    family: 'wearable_tv',
    deviceKey: 'tv',
    applicationId: 'com.starxflow.tv',
    version: '1.1.0',
    buildNumber: 2,
    releaseTag: PHASE8_COMPANION_TAG,
    checksumsUrl: `https://github.com/Tara1903/starx-flow/releases/download/${PHASE8_COMPANION_TAG}/SHA256SUMS.txt`,
    channel: 'beta',
    status: 'beta_direct',
    statusLabel: 'Beta Sideload',
    minOs: 'Android TV 10.0+ (API 29)',
    architectureLabel: 'Universal APK',
    publishedAt: '2026-12-31T17:31:00Z',
    firebaseStatus: 'FCM, Crashlytics, Analytics & Performance bundled',
    storeStatus: 'Direct TV APK sideload (Beta)',
    summary:
      'Read-only 10-foot mission control display with D-pad navigation, burn-in pixel shift, Firebase/FCM wiring, and scannable QR code sign-in.',
    blockerNote:
      'Read-only companion display (Beta). FCM token registration with backend arrives in a subsequent pairing-API extension.',
    installSteps: [
      'Transfer the TV APK to your Android TV via USB or adb install.',
      'Open StarX Flow TV — a scannable QR sign-in code appears automatically.',
      'Scan the QR code with your phone camera, or enter the code in Phone / Desktop -> Settings -> Devices & Pairing.',
    ],
    releaseNotes: [
      'Added scannable QR code sign-in / pairing screen (ZXing) that launches automatically when unpaired, plus Unpair control.',
      'Bundled google-services.json with Firebase Cloud Messaging (TvFirebaseMessagingService), Crashlytics, Analytics, and Performance.',
      'Read-only live workspace metrics with ±4dp periodic burn-in drift mitigation and zero customer PII stored.',
    ],
    artifacts: [
      {
        id: 'android-tv-apk',
        label: 'Android TV APK (Beta · FCM + QR)',
        format: 'APK',
        architecture: 'universal',
        filename: 'StarXFlow-AndroidTV-1.1.0-fcm-qr-signed.apk',
        downloadUrl: ghAsset('StarXFlow-AndroidTV-1.1.0-fcm-qr-signed.apk', PHASE8_COMPANION_TAG),
        bytes: 6_270_234,
        sha256: 'bd5de063aec69d35219d9bcd3292ee3512f88ff4f160f6f55c6b04c9d3b3baff',
        signingSummary: `Beta APK · internal release cert ${ANDROID_SIGNER_CERT_SHA256.slice(0, 23)}…`,
        recommended: true,
        verifyCommandWin: 'Get-FileHash StarXFlow-AndroidTV-1.1.0-fcm-qr-signed.apk -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-AndroidTV-1.1.0-fcm-qr-signed.apk',
      },
    ],
  },
  {
    id: 'wear-os',
    name: 'Wear OS',
    shortName: 'Wear OS',
    family: 'wearable_tv',
    deviceKey: 'watch',
    applicationId: 'com.starxflow.wear',
    version: '1.1.0',
    buildNumber: 2,
    releaseTag: PHASE8_COMPANION_TAG,
    checksumsUrl: `https://github.com/Tara1903/starx-flow/releases/download/${PHASE8_COMPANION_TAG}/SHA256SUMS.txt`,
    channel: 'beta',
    status: 'beta_direct',
    statusLabel: 'Beta Sideload',
    minOs: 'Wear OS 3.0+ (API 30)',
    architectureLabel: 'Universal APK',
    publishedAt: '2026-12-31T17:31:00Z',
    firebaseStatus: 'FCM, Crashlytics, Analytics & Performance bundled',
    storeStatus: 'Direct watch APK sideload (Beta)',
    summary:
      'Glanceable round/square wrist companion showing open workspace tasks and bookings via scoped pairing token, with Firebase/FCM wiring and safe phone handoff.',
    blockerNote:
      'Companion watch app (Beta). FCM token registration with backend arrives in a subsequent pairing-API extension.',
    installSteps: [
      'Enable wireless debugging on your Wear OS watch and sideload via adb install.',
      'Open StarX Flow on the watch to generate a pairing code.',
      'Approve the pairing code from Phone or Desktop -> Settings -> Devices & Pairing.',
    ],
    releaseNotes: [
      'Bundled google-services.json with Firebase Cloud Messaging (WearFirebaseMessagingService), Crashlytics, Analytics, and Performance.',
      'Round and square safe-area OLED companion with scoped watch_companion token.',
      'High-risk approvals hand off safely to phone or desktop.',
    ],
    artifacts: [
      {
        id: 'wear-os-apk',
        label: 'Wear OS APK (Beta · FCM)',
        format: 'APK',
        architecture: 'universal',
        filename: 'StarXFlow-WearOS-1.1.0-fcm-signed.apk',
        downloadUrl: ghAsset('StarXFlow-WearOS-1.1.0-fcm-signed.apk', PHASE8_COMPANION_TAG),
        bytes: 6_270_234,
        sha256: 'da8dc6972e3f3c29a21af60a8556ba36edace9486436564baf130504ef7cc9f8',
        signingSummary: `Beta APK · internal release cert ${ANDROID_SIGNER_CERT_SHA256.slice(0, 23)}…`,
        recommended: true,
        verifyCommandWin: 'Get-FileHash StarXFlow-WearOS-1.1.0-fcm-signed.apk -Algorithm SHA256',
        verifyCommandUnix: 'sha256sum StarXFlow-WearOS-1.1.0-fcm-signed.apk',
      },
    ],
  },
  {
    id: 'linux',
    name: 'Linux Desktop',
    shortName: 'Linux',
    family: 'desktop',
    deviceKey: 'desktop',
    applicationId: 'com.starxflow.desktop',
    version: '1.1.0',
    buildNumber: null,
    channel: 'upcoming',
    status: 'blocked_host',
    statusLabel: 'Linux Build Pending',
    minOs: 'Ubuntu 22.04+ / Debian 12+ (planned)',
    architectureLabel: 'x86_64 (.deb)',
    publishedAt: null,
    firebaseStatus: 'Uses cross-platform notification feed polling once packaged',
    storeStatus: 'Direct .deb — Requires Linux build runner',
    summary:
      'Compose Desktop module already targets Linux (.deb / starx-flow). Packaging is blocked on the current Windows release host because jpackage requires a native Linux environment.',
    blockerNote:
      'Blocked: native .deb packaging requires a Linux CI runner or workstation. Use the live Web App / PWA today with full FCM Web Push.',
    installSteps: [
      'Use the live Web App / PWA on Linux Chrome, Edge, or Firefox today.',
      'Native .deb installer will publish after packaging on a Linux runner.',
    ],
    releaseNotes: [
      'Desktop notification feed sync and tray integration compile cleanly on JVM target.',
    ],
    artifacts: [],
    webLaunchUrl: '/dashboard',
  },
  {
    id: 'macos',
    name: 'macOS Desktop',
    shortName: 'macOS',
    family: 'desktop',
    deviceKey: 'desktop',
    applicationId: 'com.starxflow.desktop',
    version: '1.1.0',
    buildNumber: null,
    channel: 'upcoming',
    status: 'source_ready',
    statusLabel: 'Source Ready',
    minOs: 'macOS 13+ (planned)',
    architectureLabel: 'Apple Silicon / Universal (.dmg)',
    publishedAt: null,
    firebaseStatus: 'APNs & notarization pending Apple Developer provisioning',
    storeStatus: 'Mac App Store / DMG — Pending macOS runner',
    summary:
      'macOS Compose Desktop target and Swift shell (mobile/apple/macos) exist in source. Signed .dmg compilation, notarization, and APNs require macOS/Xcode and an Apple Developer account.',
    blockerNote:
      'Blocked: requires macOS/Xcode build machine and Apple Developer signing/notarization certificates.',
    installSteps: [
      'Use the live Web App / PWA in Safari, Chrome, or Edge on macOS today.',
    ],
    releaseNotes: [
      'Apple Swift source scaffold maintained in mobile/apple/macos/.',
    ],
    artifacts: [],
    webLaunchUrl: '/dashboard',
  },
  {
    id: 'ios-ipados',
    name: 'iOS & iPadOS',
    shortName: 'iOS / iPadOS',
    family: 'mobile',
    deviceKey: 'phone',
    applicationId: 'com.starxflow.mobile',
    version: '1.1.0',
    buildNumber: null,
    channel: 'upcoming',
    status: 'source_ready',
    statusLabel: 'Source Ready',
    minOs: 'iOS / iPadOS 16+ (planned)',
    architectureLabel: 'arm64',
    publishedAt: null,
    firebaseStatus: 'APNs keys & certificates pending Apple Developer setup',
    storeStatus: 'Apple App Store / TestFlight — Coming soon',
    summary:
      'Kotlin Multiplatform iOS frameworks and SwiftUI shell (mobile/iosApp & mobile/apple/ios) are prepared in source. Building and signing IPAs requires macOS/Xcode and Apple Developer provisioning.',
    blockerNote:
      'Blocked: requires macOS/Xcode runner, Apple Developer Program membership, and APNs push certificates.',
    installSteps: [
      'Open https://starx-flow.runs-on.dev in Safari on iPhone or iPad.',
      'Tap Share -> Add to Home Screen to launch StarX Flow as a web app.',
    ],
    releaseNotes: [
      'SwiftUI host, PrivacyInfo.xcprivacy, and native PKCE browser auth scaffolded in mobile/iosApp/ and mobile/apple/ios/.',
    ],
    artifacts: [],
    webLaunchUrl: '/dashboard',
  },
  {
    id: 'watchos-tvos',
    name: 'watchOS & tvOS',
    shortName: 'watchOS / tvOS',
    family: 'wearable_tv',
    deviceKey: 'watch',
    applicationId: 'com.starxflow.apple.companion',
    version: '1.0.0',
    buildNumber: null,
    channel: 'upcoming',
    status: 'source_ready',
    statusLabel: 'Source Ready',
    minOs: 'watchOS 10+ / tvOS 17+ (planned)',
    architectureLabel: 'arm64',
    publishedAt: null,
    firebaseStatus: 'APNs pending Apple Developer setup',
    storeStatus: 'App Store — Coming soon',
    summary:
      'SwiftUI companion scaffolds for Apple Watch (mobile/apple/watchos) and Apple TV (mobile/apple/tvos) are prepared in source and await macOS/Xcode compilation and signing.',
    blockerNote:
      'Blocked: requires macOS/Xcode build environment and Apple Developer signing certificates.',
    installSteps: [
      'Companions will become available on TestFlight once Apple Developer build infrastructure is provisioned.',
    ],
    releaseNotes: [
      'Companion pairing contract aligned with Android TV and Wear OS.',
    ],
    artifacts: [],
  },
];

export interface DetectedClientInfo {
  platform: DetectedPlatformId;
  label: string;
  recommendedEntryId: string;
  recommendedArtifactId?: string;
}

export function detectClientPlatform(
  userAgent = '',
  platformHint = '',
  maxTouchPoints = 0,
): DetectedClientInfo {
  const ua = userAgent.toLowerCase();
  const hint = platformHint.toLowerCase();

  if (ua.includes('cros') || hint.includes('chrome os')) {
    return { platform: 'chromeos', label: 'ChromeOS', recommendedEntryId: 'chromeos' };
  }
  if (ua.includes('android')) {
    return {
      platform: 'android',
      label: 'Android',
      recommendedEntryId: 'android',
      recommendedArtifactId: 'android-arm64',
    };
  }
  if (ua.includes('iphone') || ua.includes('ipod')) {
    return { platform: 'ios', label: 'iPhone', recommendedEntryId: 'ios-ipados' };
  }
  if (ua.includes('ipad') || (hint.includes('mac') && maxTouchPoints > 1)) {
    return { platform: 'ipados', label: 'iPad', recommendedEntryId: 'ios-ipados' };
  }
  if (ua.includes('windows') || hint.includes('win')) {
    return {
      platform: 'windows',
      label: 'Windows',
      recommendedEntryId: 'windows',
      recommendedArtifactId: 'windows-exe',
    };
  }
  if (ua.includes('mac os x') || ua.includes('macintosh') || hint.includes('mac')) {
    return { platform: 'macos', label: 'macOS', recommendedEntryId: 'macos' };
  }
  if (ua.includes('linux') || hint.includes('linux')) {
    return { platform: 'linux', label: 'Linux', recommendedEntryId: 'linux' };
  }
  return { platform: 'unknown', label: 'Web', recommendedEntryId: 'web-pwa' };
}

export function findReleaseEntry(id: string): PlatformReleaseEntry | undefined {
  return PLATFORM_RELEASES.find((entry) => entry.id === id);
}

export function getPrimaryDownloadArtifact(entry: PlatformReleaseEntry): PlatformArtifact | null {
  if (entry.status !== 'verified_direct' && entry.status !== 'beta_direct') return null;
  return entry.artifacts.find((a) => a.recommended) ?? entry.artifacts[0] ?? null;
}

export function buildUnifiedReleaseCatalogPayload() {
  return {
    schemaVersion: 2,
    releaseTag: PHASE8_ANDROID_TAG,
    baseReleaseTag: PHASE8_RELEASE_TAG,
    publishedAt: PHASE8_RELEASE_DATE,
    releasePageUrl: PHASE8_RELEASE_PAGE_URL,
    checksumsUrl: PHASE8_CHECKSUMS_URL,
    baseChecksumsUrl: `https://github.com/Tara1903/starx-flow/releases/download/${PHASE8_RELEASE_TAG}/SHA256SUMS.txt`,
    checksumsSha256: PHASE8_CHECKSUMS_SHA256,
    androidSignerCertSha256: ANDROID_SIGNER_CERT_SHA256,
    platforms: PLATFORM_RELEASES.map((entry) => ({
      ...entry,
      releaseTag: entry.releaseTag ?? (entry.artifacts.length > 0 ? PHASE8_RELEASE_TAG : undefined),
      checksumsUrl:
        entry.checksumsUrl ??
        (entry.artifacts.length > 0
          ? `https://github.com/Tara1903/starx-flow/releases/download/${PHASE8_RELEASE_TAG}/SHA256SUMS.txt`
          : undefined),
    })),
  };
}
