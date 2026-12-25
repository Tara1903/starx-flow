# Phase 7 — M30 Honest Acceptance Scorecard & Handover Package

**Date:** 2026-12-25 (IST) | **Worktree:** `C:/Web Apps/starx-flow-phase7` (`feat/phase-7-native-kmp`)  
**Base Commit:** `9f1aadc592efb6b0af9498e040a8841b8be266b6` | **M00:** `466107b` | **Baseline/Audit:** `5033994` | **M01:** `3d865b5` | **M02–M24:** `eb94e6c`  
**Incremental Spend:** `₹0` | **Production Mutations / Deploys / Merges:** **`0`** (local-only)  
**Target:** `9.7/10` (release-ready cohort) — **Current Honest Status: FOUNDATION & SECURITY CHECKPOINT (`NOT` yet `9.7/10` release-ready!)**

> **Honesty rule:** Unrun hardware tests, CPU-only shader rasterization, deferred Apple targets, and unbuilt Phase 7 vertical screens are **NOT** averaged or inflated as passing. Production merge, migration application (`20261225050000_phase7_native_contracts.sql`), and release remain **blocked until owner review & remaining runtime gates pass**.

## 1. All 13 Approved Device Categories — Honest Readiness Matrix
| # | Device Category | Status | Artifact / Evidence | Open Gap Before `release-ready` |
|---|---|---|---|---|
| 1 | Android Phone | **build-verified** | `composeApp-debug.apk` (`76.3 MB`, SHA-256 `BB91EE844B717251C7018684031F5BDBD18D3F268A0C87B427D2CD29A78D7DCE`) | `Pixel_10_Pro_XL` AVD / Samsung S22 live AGSL + E2E + perf |
| 2 | Android Tablet | **build-verified** (shared APK) | Same `composeApp-debug.apk` | Tablet AVD + dual-pane layout QA |
| 3 | Android Foldable | **build-verified** (shared APK) | Same `composeApp-debug.apk` | Foldable posture AVD + hinge continuity QA |
| 4 | Chromebook | **build-verified** (shared APK) | Same `composeApp-debug.apk` | Physical ChromeOS hardware test |
| 5 | Windows Desktop | **build-verified + SKSL raster verified** | `StarXFlow.exe` (`jpackage` app image, SHA-256 `0C5F2A84CB3653B59A88155FE7F8BE13A39DA3B98A4B2A07D21435D69BE46440`) + `desktop-m03-refraction-comparison.png` | Live Iris Xe GPU fps, `.msi`/`.exe` installer (code signing optional), full Business OS screens |
| 6 | Linux Desktop | **source-ready** | `:desktopApp` (`Deb` target configured) | WSL2 `.deb` package + real Linux GUI VM test |
| 7 | Wear OS | **build-verified** | `wearApp-debug.apk` (`51.79 MB`, SHA-256 `9B1438BA83C7F50A707B54C6914AAD76CCAD1724E31CCEDDA7DBD1467809C129`) | Wear AVD + live `/api/mobile/v1/watch/approvals` pairing |
| 8 | Android TV | **build-verified** | `tvApp-debug.apk` (`51.80 MB`, SHA-256 `28556E6200E7F7F38FD398F7D31A5248ADA67AC7CC0C8EAF0CEC605AECCDDDE1`) | TV AVD / TCL TV D-pad + live QR pairing |
| 9 | iPhone | **`source-ready only`** | `mobile/iosApp/` + `PrivacyInfo.xcprivacy` + `SecureStorage.ios.kt` | Deferred (no macOS host locally; Xcode cinterop unverified) |
| 10 | iPad | **`source-ready only`** | Shared `mobile/iosApp/` | Deferred |
| 11 | macOS | **`source-ready only`** | `mobile/apple/macos/StarXMacApp.swift` + `:desktopApp` (`Dmg`) | Deferred |
| 12 | Apple Watch | **`source-ready only`** | `mobile/apple/watchos/StarXWatchApp.swift` | Deferred |
| 13 | Apple TV | **`source-ready only`** | `mobile/apple/tvos/StarXTVApp.swift` | Deferred |

## 2. Independent Code & Security Review Closure (`505f4eaa`)
Original verdict: **`0 Critical, 2 High, 8 Medium, 6 Low`**.

| ID | Finding | Post-Fix Status |
|---|---|---|
| **H1** | Client-controlled `riskClass` in `watch/approvals` | **FIXED** — `riskClass` removed from client schema; server derives `risk_class` from `sxie_action_executions` or strict allowlist, failing closed to `'high'`; `issue` requires `admin`/`owner` + non-revoked `watch_companion` device |
| **H2** | Missing admin RBAC & pre-consent preview in `pairing` | **FIXED** — `requiredRole: 'admin'` enforced on `approve`/`revoke`; added `action: 'preview'` read-only consent step before approval |
| **M1** | Unvalidated `purpose` / `metadata` / email in `/api/auth/otp/send` | **FIXED** — strict Zod schema (`email().max(254)`, enum `purpose`, bounded allowlisted `metadata` strings); regression tests added |
| **M2** | Spoofable `X-Forwarded-For`, silent RPC error, `.clear()` wipe | **FIXED** — trusted header preference (`x-vercel-forwarded-for`/`x-real-ip`/rightmost hop), expired-entry eviction only, `rlErr` & `auth_otps.insert` error logging + prod fail-closed `503` |
| **M3** | Non-atomic `attempts` increment in `verifyEightCharOtp` | **OPEN (tracked)** — requires dedicated additive verify-and-increment PG RPC + `/api/auth/otp/verify` rate limit before prod launch |
| **M4** | Missing rate limits / `23505` retry / TTL cleanup | **PARTIAL** — added bounded expired-entry throttles on `pairing` (`init`/`consent`/`exchange`), `watch_approval_nonces` pending cap (`<= 10`), and `23505` retry; scheduled SQL TTL cleanup job still open |
| **M5** | Revocation enforcement / TOCTOU / org-scoped `DELETE` | **PARTIAL** — fixed atomic conditional update TOCTOU, platform↔scope check, org-scoped `DELETE`, and `watch/approvals` active `watch_companion` verification; global JWT/refresh revocation check in `serverAuth.ts` & `pairingToken` verifier endpoint still open |
| **M6** | Desktop `SecureStorage` unencrypted key & silent overwrite | **PARTIAL** — atomic temp-file writes + `loadFailed` refusal to overwrite corrupt ciphertext fixed; **OS-native Windows DPAPI / Linux Secret Service / macOS Keychain key wrapping & Windows NTFS ACLs still open** |
| **M7** | Desktop `DriverFactory` skipped migrations + `.sq` scope consistency | **FIXED** — `PRAGMA user_version` + `StarXMigratingSchema.migrate(...)` added on desktop startup; `selectAllAppointments`, `deleteAllAppointments`, and `selectMessagesForConversation` aligned to `(userId, COALESCE(organizationId,''))` |
| **M8** | `dashboard/summary` personal-workspace entitlements 500 + count errors | **FIXED** — `loadOrganizationEntitlements` runs only when `organizationScoped === true` (returning `503` on read errors), and `activeCntRes`/`convCntRes` errors return `503`; SQL revenue aggregation RPC still open |
| **L1–L6** | Android Keystore sync/`.commit()`/AAD + unused alpha catalog; iOS `as? String`/atomic update; `crypto.randomInt`; `@Volatile` + HTTPS + ASCII `OtpValidator`; CI timeouts | **FIXED** (remaining: commit-SHA pinning of GitHub Actions tags, SQL migration `>128`/advisory bigint sort, `:shared:verifyCommonMainStarXDatabaseMigration` in CI, re-review on macOS for iOS cinterop) |

## 3. Verified Evidence Summary (Exact Measured Outputs)
- **M01 Backend / PG 17.12:** `125/125` migrations replayed (`20261225050000_phase7_native_contracts.sql`, SHA-256 `EA209AB02654DC8E1D40E31C9BA101B9ECEEB364D9A26722B5171B22A1125594`, **not applied to prod**), `test-phase7-native-contracts.mjs` PASS, `test-phase7-native-routes.ts` PASS (incl. H1/M1), `187/187` OTP/email, `40/40` security, `4/4` schema, `typecheck` PASS, `0/2,596` secrets.
- **M02–M08 KMP:** `23/23` desktop JVM unit tests PASS across 7 suites (`DatabaseIsolationAndVaultTest` 2, `FirebaseIntegrationTest` 2, `MobileApiContractsAndSyncTest` 5, `OfflineSyncAndSessionTest` 4, `OtpAndEnvironmentTest` 4, `RealtimeAndContractsTest` 3, `StarXLiquidTokensTest` 3).
- **M03 Optical Gate:** `desktop-m03-refraction-comparison.png` visually inspected (`sdRoundBox` bezel, frosted core scrim, subtle RGB dispersion vs blur-only & solid fallbacks); CPU software raster timings `265.478ms` vs `52.214ms` blur (**NOT** GPU 60fps proof).
- **Artifacts:** `composeApp-debug.apk` (post-fix rebuilt), `wearApp-debug.apk`, `tvApp-debug.apk`, `StarXFlow.exe` standalone app image.
- **Note on `M09–M21` Feature Verticals:** Existing 12 legacy screens remain intact in `:composeApp`; full StarX Liquid restyle + new Phase 7 screens (`Autopilot`, `Knowledge`, `Connect`, `Creem Billing`, `Command Palette`) and **Room KMP** replacement remain queued for the next execution wave (current SQLDelight `v3` provides verified composite `(userId, organizationId)` partitioning).

## 4. Weighted Provisional Score (Verified Release Cohort Only — Apple Excluded)
| Dimension | Weight | Provisional | Rationale |
|---|---:|---:|---|
| Feature coverage & backend contracts | 20% | 6.8 | M01 complete + 12 legacy screens; new Phase 7 verticals pending |
| Auth, security, privacy & tenant isolation | 20% | 8.2 | H1/H2 closed, Keystore AES-GCM, DB composite PK; M3/M5-global/M6-DPAPI remain |
| Offline, realtime & reliability | 15% | 7.6 | Outbox, backoff, v1→v3 migration verified; Room KMP + chaos AVD pending |
| Visual design, volumetric glass & interaction | 15% | 7.8 | Verified Desktop SKSL SDF prototype; full app restyle + AVD AGSL pending |
| Performance, battery & resource efficiency | 10% | 5.5 | CPU raster baseline recorded only; GPU/S22/Macrobenchmark pending |
| Adaptive UX & accessibility | 8% | 7.2 | 5-width-class tokens + WCAG AA unit tests; TalkBack/NVDA/foldable pending |
| Platform verification & packaging | 7% | 7.0 | 3 APKs + Windows `jpackage` image verified; AVD/S22/TV/Linux `.deb` pending |
| Maintainability, CI, docs & recovery | 5% | 8.8 | Isolated CI, audit, checksums, clean checkpoints, zero secrets |
| **Weighted Total (Provisional — NOT Final M30 Approval)** | **100%** | **`7.4 / 10`** | **Honest baseline; `2.3` points remain for runtime/vertical/DPAPI closure to hit `9.7/10`** |

- **Separate Apple Source-Readiness Score:** **`5.0 / 10`** (`iosApp`, `PrivacyInfo.xcprivacy`, `watchos`, `tvos`, `macos` source skeletons present, Keychain hardened; native Xcode compile/cinterop/signing/runtime deferred).

## 5. Exact Owner Actions / Next Execution Wave
1. **Free RAM / Attach Devices:** Free `>= 4 GB` RAM to boot `Pixel_10_Pro_XL` AVD for AGSL screenshot & E2E, or connect **Samsung S22** and **TCL Android TV**.
2. **Next Code Wave (To reach `9.7/10`):** Close `M3` (atomic OTP verify RPC), `M4` (TTL cleanup job), `M5` (global JWT revocation + `pairingToken` verifier), `M6` (Windows DPAPI / Linux Secret Service vault wrapping + NTFS ACLs), `M8` (SQL revenue aggregation), wire `Autopilot`/`Knowledge`/`Connect`/`Creem Billing`/`Command` screens + StarX Liquid adaptive shell across `:composeApp` & `:desktopApp`, then build WSL2 `.deb` and run GPU + AVD benchmarks.
3. **Production Gate:** **Do NOT** merge `feat/phase-7-native-kmp` into `main` or apply `20261225050000_phase7_native_contracts.sql` to production until explicitly authorized after the next wave closes the remaining items above.
