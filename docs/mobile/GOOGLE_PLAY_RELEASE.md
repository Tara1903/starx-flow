# StarX Flow Android Release & Google Play Preparation

This guide documents the production release configuration, Play App Signing preparation, Firebase App Check readiness, and Google Play Data Safety disclosures for **StarX Flow** (`com.starxflow.mobile`).

> Do NOT commit release keystores (`*.jks`, `*.keystore`), `keystore.properties`, `google-services.json`, or Firebase Admin service-account credentials to Git.

## 1. Application Identity & Release Build Configuration

- **Application ID / Package**: `com.starxflow.mobile`
- **Target / Min / Compile SDK**: `compileSdk = 35`, `targetSdk = 35`, `minSdk = 26`
- **Release Optimization**: R8 minification (`isMinifyEnabled = true`), resource shrinking (`isShrinkResources = true`), and Crashlytics mapping upload (`mappingFileUploadEnabled = true`) enabled in [build.gradle.kts](file:///c:/Web%20Apps/starx-flow/mobile/composeApp/build.gradle.kts).
- **ProGuard / R8 Rules**: Configured in [proguard-rules.pro](file:///c:/Web%20Apps/starx-flow/mobile/composeApp/proguard-rules.pro) for Kotlinx Serialization, Ktor, Koin, SQLDelight, and Firebase SDKs.

## 2. Signing & Firebase Fingerprints

The release keystore is stored strictly outside the repository at `%USERPROFILE%\.starx-keys\starx-release.jks` (`PKCS12`, `RSA 4096-bit`) and referenced by gitignored local `mobile/keystore.properties`.

Registered SHA fingerprints on Firebase Android App `1:747223107064:android:1b5e0757202c559f8a020d` (project `starx-flow`):

- **Debug SHA-1**: `E2:A6:F6:8D:66:FE:CD:F2:3C:11:EB:63:48:14:F0:5F:15:2B:17:CA`
- **Debug SHA-256**: `29:B0:84:04:D3:C6:43:B8:3B:C7:DC:D9:FB:E4:4F:F2:ED:26:A1:E6:D3:95:97:71:B1:92:1D:8C:24:7A:13:50`
- **Release / Upload Key SHA-1**: `F4:86:45:D2:0D:F3:34:FB:38:A7:1A:B2:7E:A5:95:25:94:77:65:ED` (`O=StarX Flow`)
- **Release / Upload Key SHA-256**: `F4:B2:95:6B:C8:E2:E8:AB:38:B5:7A:FB:E4:4A:8F:C9:45:19:48:2C:21:4B:EF:59:B0:3C:86:55:3A:2E:57:CE` (`O=StarX Flow`)

> If you enroll in **Google Play App Signing**, copy Play Console's *App signing key certificate* SHA-1 and SHA-256 into Firebase Console (Project Settings → Android app `com.starxflow.mobile`) and Google Cloud Credentials before switching App Check to `enforce`.

## 3. Firebase Services & App Check Readiness

- **Cloud Messaging (FCM)**: Auto-init disabled in [AndroidManifest.xml](file:///c:/Web%20Apps/starx-flow/mobile/composeApp/src/androidMain/AndroidManifest.xml) until user session activation; token registered with `/api/mobile/v1/notifications/register` and revoked on sign-out.
- **Consent-Controlled Analytics, Crashlytics & Performance Monitoring**: Manifest disables collection at cold start (`firebase_analytics_collection_enabled`, `firebase_crashlytics_collection_enabled`, `firebase_performance_collection_enabled` set to `false`) until initialized with persisted user consent in `AndroidStarXTelemetry` and toggleable in Settings & Notification Center. Firebase project `starx-flow` is linked to Google Analytics property `566797537` (`streamId: 16465362438`), and all event names and parameters pass through `TelemetrySanitizer` (zero PII, hashed workspace scope).
- **Android API Key Restrictions**: Google Cloud Android API key (`projects/747223107064/locations/global/keys/7fb0ffeb-8463-4633-b2c0-174e85359bb2`) is restricted to package `com.starxflow.mobile` with both the debug SHA-1 and release SHA-1 fingerprints above.
- **App Check (`FIREBASE_APP_CHECK_ENFORCE`)**: Currently in `monitor` mode on the Vercel backend (`https://starx-flow.runs-on.dev`) so signed release testing succeeds before enforcing Play Integrity tokens in production. Once Play Integrity attestation passes in internal testing, switch `FIREBASE_APP_CHECK_ENFORCE=enforce` in Vercel.

## 4. Google Play Data Safety Summary

| Data Category | Collected / Shared | Purpose | Controls / Notes |
| --- | --- | --- | --- |
| Account info (name, email, workspace role) | Collected; not shared with third parties for ads | App functionality, OTP authentication, workspace authorization | Encrypted in transit (HTTPS) & Android Keystore/EncryptedSharedPreferences locally; GDPR export via `/api/gdpr/export` |
| Customer & business operations records (CRM leads, messages, appointments, orders, tasks) | Collected; processed solely for tenant workspace operations | App functionality | Strictly workspace-scoped (`organization_id`); lock-screen push alerts default to `privacy_safe` redaction |
| Push device registration token | Collected | Push notifications (FCM) | Revoked automatically on sign-out via `DELETE /api/mobile/v1/notifications/register` |
| App diagnostics & performance metrics | Collected conditionally with user consent | Analytics & Crashlytics stability monitoring | Consent-controlled in app settings; PII keys/patterns stripped by `TelemetrySanitizer` |
| App integrity / attestation token | Collected when Firebase App Check is active | Fraud prevention & API protection | Provided by Google Play Integrity SDK |

## 5. Play Console Release Prerequisites

1. **Google Play App Signing (Recommended)**: When creating the release in Google Play Console, enroll in Play App Signing and register Play Console's *App signing key certificate* SHA-1 / SHA-256 in Firebase Project Settings and Google Cloud Android API key restrictions before switching `FIREBASE_APP_CHECK_ENFORCE=enforce`.
2. **Play Console Release**: Upload the signed App Bundle (`mobile/composeApp/build/outputs/bundle/release/composeApp-release.aab`) to an Internal Testing track first; verify FCM push delivery, deep links (`starxflow://`), and Play Integrity App Check before promoting or publishing.
