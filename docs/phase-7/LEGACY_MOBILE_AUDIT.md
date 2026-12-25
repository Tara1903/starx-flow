# D-702 Legacy `mobile/` Component Audit

**Date:** 2026-12-25 (IST) | **Base Commit:** `9f1aadc592efb6b0af9498e040a8841b8be266b6` | **Total Tracked Files Audited:** 129 (excluding `.gradle/` & `build/`)

Classifications per `D-702`: `Reusable` · `Refactorable` · `Replaceable` · `Obsolete` · `Security-sensitive`.

## 1. Security-Sensitive Findings (Line-Verified)
| File | Finding | Required Action |
|---|---|---|
| `mobile/shared/.../core/Constants.kt` | Hardcodes prod `SUPABASE_URL` & `SUPABASE_ANON_KEY` in `commonMain` (lines 9–10); misleading `"Numeric 8-Digit OTP Rules"` comment (line 21). | Replace with build-flavor / env-injected `EnvironmentConfig` (`dev`/`staging`/`prod`) + strict 8-char alphanumeric validator (`A-Z2-9` unambiguous 31-char alphabet) in M02/M05. |
| `mobile/shared/.../auth/SecureStorage.android.kt` | Uses `androidx.security:security-crypto:1.1.0-alpha06` (deprecated/alpha library, line 5–20). | Replace with Android Keystore AES-256-GCM AEAD + DataStore ciphertext storage (zero alpha dependency, biometric-gate ready) in M05. |
| `mobile/shared/.../auth/SecureStorage.ios.kt` | Leaks `CFBridgingRetain` refs (lines 38–39, 62–64, 72–73, 81) and ignores `OSStatus` failures (line 66, 75, 83); missing `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`. | Fix CF release + `OSStatus` checking + strict Keychain accessibility flags in M05/M24 (source-ready). |
| `mobile/shared/.../database/StarXDatabase.sq` | `CachedDashboardMetrics` PK is `userId` alone (line 107) — overwrites across workspaces; `CachedMessage` lacks `userId`/`organizationId` columns (lines 35–44); mutation/delete queries (`deleteLead`, `updateOrderStatus`, `updateTaskStatus`, `deleteTaskById`, `updateAgentStatus`, `updateWorkflowStatus`, `updateConversationMode`) filter only by `id` without scope check. | Migrate to **Room KMP** (`D-703`) with composite `(userId, organizationId)` partitioning on every entity, DAO query, and primary key (M07). |
| `mobile/composeApp/src/androidMain/res/xml/starx_data_extraction_rules.xml` | Must verify backup/device-transfer exclusion covers DataStore + Room DB + Keystore metadata. | Audit and harden in M05/M25. |
| `mobile/composeApp/build.gradle.kts` | Release signing config loaded from `keystore.properties`; must guarantee no secrets enter git or APK logs. | Keep env/local-file signing isolated; add Desktop/Wear/TV signing stubs without secrets (M02/M28). |

## 2. Module & File Classification
### Build & Toolchain (7 files)
- `mobile/gradlew`, `mobile/gradlew.bat`, `mobile/gradle/wrapper/gradle-wrapper.jar`, `gradle-wrapper.properties` → **Refactorable** (upgrade Gradle wrapper carefully after Maven Central compatibility check; pin JDK 17 in `gradle.properties`).
- `mobile/gradle.properties` → **Refactorable** (pin `org.gradle.java.home`, `org.gradle.workers.max=2`, controlled `-Xmx`, remove `suppressUnsupportedCompileSdk=35` mismatch when targeting 35/36).
- `mobile/settings.gradle.kts`, `mobile/build.gradle.kts`, `mobile/gradle/libs.versions.toml` → **Refactorable** (add `:design-system`, `:core:*`, `:desktopApp`, `:wearApp`, `:tvApp`, `:design-lab` modules; add Room KMP, DataStore, Desktop Compose targets).
- `mobile/local.properties` → **Reusable** (local SDK path only, gitignored).
- `mobile/ANDROID_RELEASE.md` → **Obsolete** (superseded by `docs/phase-7/10_RELEASE_PACKAGING_AND_APPLE_ACTIVATION.md`; preserve untouched).

### Brand & Android Resources (18 files)
- `mobile/composeApp/src/commonMain/composeResources/drawable/starx_sign_in_emblem.png` → **Reusable** (authentic StarX brand mark).
- `res/drawable*/starx_launcher_mark.webp`, `starx_launcher_monochrome.xml`, `mipmap-anydpi-v26|v33/ic_launcher.xml` → **Reusable**.
- `res/values/{branding,themes}.xml`, `values-night/themes.xml`, `values-v27/themes.xml`, `values-v31/themes.xml` → **Refactorable** (align with StarX Liquid edge-to-edge themes + `minSdk = 29`).
- `res/xml/file_paths.xml`, `remote_config_defaults.xml` → **Reusable**.
- `res/xml/starx_data_extraction_rules.xml` → **Security-sensitive** (see §1).
- `mobile/composeApp/proguard-rules.pro` → **Refactorable** (add Room KMP / Ktor / Compose Desktop / Serialization keep rules).

### Android Platform Shell & Bridges (10 files)
- `AndroidManifest.xml` → **Refactorable** (deep links, adaptive resizeableActivity for tablet/foldable/ChromeOS, `android:allowBackup="false"`, Wear/TV separate manifests).
- `MainActivity.kt` → **Refactorable** (edge-to-edge, window size class, foldable posture, app-link intents, biometric hook).
- `NetworkAvailability.android.kt`, `PlatformBackHandler.android.kt`, `NavigationEffects.android.kt`, `PlatformSystemBars.android.kt` → **Refactorable** (extract into adaptive shell/design-system).
- `AndroidNotificationBridge.kt`, `StarXFirebaseBridge.kt`, `StarXFirebaseMessagingService.kt` → **Reusable / Refactorable** (preserve FCM bridge; scope notifications by workspace and privacy preview mode).
- `AppUpdateCheckJobService.kt`, `AppUpdateManager.android.kt` → **Reusable / Refactorable** (preserve `/api/mobile/v1/releases/latest` verification; add SHA-256 check).

### Shared KMP Core, Domain, Data & Tests (42 files)
- `shared/build.gradle.kts` → **Refactorable** (`minSdk = 29`, add JVM Desktop target, migrate SQLDelight → Room KMP + DataStore).
- `shared/.../core/Result.kt`, `domain/model/IndustryRegistry.kt`, `domain/model/Models.kt` → **Reusable / Refactorable** (keep clean domain contracts, add Workforce/Autopilot/Knowledge/Connect/Billing-Creem/Pairing/Watch models).
- `shared/.../domain/repository/*.kt` (9 files: `Agent`, `Auth`, `Calendar`, `Crm`, `Dashboard`, `Inbox`, `Orders`, `Tasks`, `Workflow`) → **Reusable / Refactorable** (add missing Business OS verticals + explicit `scope` parameters).
- `shared/.../data/network/Dtos.kt`, `StarXApiClient.kt` → **Refactorable** (single-flight token refresh mutex, `X-Organization-ID` binding, correlation IDs, 8-char OTP & Creem billing & Devices/Pairing/Watch contracts, error envelope parsing).
- `shared/.../data/notifications/MobileNotificationController.kt` → **Reusable / Refactorable**.
- `shared/.../data/repository/*Impl.kt` (9 files) → **Refactorable** (swap SQLDelight DAOs → Room KMP scoped DAOs, enforce fail-closed workspace switching & abort-in-flight).
- `shared/.../data/sync/OfflineSyncManager.kt` → **Replaceable** (replace simple pending retry with allowlisted durable outbox state machine `queued/sending/sent/failed/conflicted/rejected`, cursor pull, backoff, revocation purge in M07).
- `shared/.../auth/MobileSessionStore.kt`, `SecureStorage.kt` → **Refactorable** (add platform DPAPI/Keyring desktop adapters + account-switch atomic purge).
- `shared/.../database/DriverFactory*.kt`, `StarXSchemaMigrations.kt`, `StarXDatabase.sq`, `1.sqm` → **Replaceable** (keep migration semantics reference while migrating to Room KMP + DataStore in M07; retain SQLDelight ONLY until Room KMP parity tests pass, then remove obsolete schema).
- `shared/.../security/AppCheckTokenProvider.kt`, `telemetry/RemoteConfigProvider.kt`, `StarXTelemetry.kt` → **Reusable / Refactorable** (redaction-safe telemetry, non-prod stubs).
- `shared/.../di/KoinModule.kt` → **Refactorable** (clean per-module Koin composition roots).
- `shared/src/commonTest/...` (3 files: `FirebaseIntegrationTest`, `MobileApiContractsAndSyncTest`, `OfflineSyncAndSessionTest`) → **Reusable** (keep passing and expand for Room KMP isolation & new contracts).

### Shared Compose UI, Screens, ViewModels & Theme (39 files)
- `App.kt`, `AppUpdateManager.kt`, `DevicePushRegistration.kt`, `PlatformBackHandler.kt` → **Refactorable**.
- `ui/components/{AppointmentTimePicker,Components,IndustryPickerField,StarXMark}.kt` → **Refactorable** (`StarXMark.kt` reusable; remaining Material3 widgets migrate to StarX Liquid components in M03–M04).
- `ui/theme/{Color,Theme,NavigationEffects,PlatformSystemBars}.kt` → **Replaceable** (replace with `StarX Liquid` tokens, Light/Dark/System themes, Glass Engine, adaptive typography in M03).
- `ui/screens/*.kt` (12 files: `Auth`, `Dashboard`, `Inbox`, `Agent`, `Crm`, `Calendar`, `Orders`, `Tasks`, `Workflow`, `Settings`, `AiPlayground`, `Analytics`) → **Refactorable / Replaceable** (re-author onto StarX Liquid + adaptive 5-width-class shell + strict MVI + all 7 UI states in M04–M21; line-by-line audit at each vertical milestone).
- `ui/viewmodel/*.kt` (10 files) → **Refactorable** (strict MVI `Intent / State / Effect`, workspace-switch cancellation, error redaction).
- `composeApp/src/commonTest/.../AppUpdateStateTest.kt` → **Reusable**.

### iOS Source Files (10 files)
- `composeApp/src/iosMain/...` (6 files: `MainViewController`, `AppUpdateManager.ios`, `DevicePushRegistration.ios`, `PlatformBackHandler.ios`, `NavigationEffects.ios`, `PlatformSystemBars.ios`) → **Refactorable** (source-ready only; native Xcode compile deferred).
- `mobile/iosApp/iosApp/{ContentView.swift,Info.plist,StarXFlowApp.swift}`, `iosApp.xcodeproj/project.pbxproj` → **Refactorable** (source-ready only; add iPad adaptive, privacy manifests, entitlements, plus sibling `watchos`, `tvos`, `macos` projects in M24).

## 3. Summary
- **Zero duplicate `apps/native/` tree created** — evolving `mobile/` directly preserves brand marks, Firebase bridges, Gradle wrapper, and existing APK release pipeline.
- **Top immediate fixes before M02/M07:** Remove hardcoded `SUPABASE_URL`/`ANON_KEY` from `Constants.kt`, fix OTP alphanumeric validator, replace alpha `security-crypto`, and fix composite `(userId, organizationId)` partitioning across all local tables.
