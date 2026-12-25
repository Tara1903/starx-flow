# 01 — Repository, Worktree & Phase Baseline Audit (M00)

## 1. Git Worktrees & Branches (Verified 2026-12-25)
| Worktree | Branch | HEAD | Role |
|---|---|---|---|
| `C:/Web Apps/starx-flow` | `feat/phase-6-customer-experience` | `5e86bec` | Frozen Phase 6 docs/RC (has owner dirty `docs/release/...` & `next-env.d.ts` — untouched) |
| `C:/Web Apps/starx-flow-phase52` | `feat/phase-5.2-deep-resource-optimization` | `1103c2f` | Frozen Phase 5.2.1 (untouched) |
| `C:/Web Apps/starx-flow-phase52-phase6` | `feat/phase-5.2-phase-6-integration` | `4562128` | Frozen Phase 5.2.2 + Phase 6 integration (untouched) |
| `C:/Web Apps/starx-flow-phase53` | `feat/phase-5.3-disk-io-efficiency` | `9f1aadc` | Latest local integrated candidate (`52/52` CI + `15/15` Playwright + `324/324` build) |
| **`C:/Web Apps/starx-flow-phase7`** | **`feat/phase-7-native-kmp`** | **`9f1aadc` (+ M00 docs)** | **Isolated Phase 7 planning worktree** |
| `origin/main` | `main` (`47c01f5` ahead 1) | `0058e54` | Live production baseline (`hnd1`, ledger `80`, Phase 5.1) |

> **Owner confirmation needed:** Confirm branching Phase 7 from `9f1aadc` (latest locally verified Phase 5.2+6+5.3 codebase, zero prod mutations) vs `origin/main` (`0058e54`, which lacks Phase 6/5.2.2/5.3 APIs such as `get_workspace_analytics_summary`, `upsert_conversation_presence_if_stale`, and `connected_channels.organization_id`).

## 2. Docs Path Collision Found
- `docs/phase7/` already contains **14 unrelated November 2026 GTM/launch docs** (`01_PHASE7_LAUNCH_READINESS_GATE.md`..`14_PHASE7_FINAL_ACCEPTANCE_REPORT.md`, referencing Polar & `d5c3577`).
- **Resolution:** All native KMP Phase 7 deliverables live exclusively under **`docs/phase-7/`** (zero overwrite of `docs/phase7/` or `docs/mobile/`).

## 3. Existing `mobile/` KMP Baseline Inventory
- **Existing modules:** `:shared`, `:composeApp`, plus `iosApp/iosApp.xcodeproj` (Android + iOS only; **no** Desktop JVM, Wear OS, Android TV, macOS, watchOS, tvOS).
- **Existing pinned versions (`mobile/gradle/libs.versions.toml`):** Gradle `8.9`, Kotlin `2.0.21`, AGP `8.5.2`, Compose Multiplatform `1.7.0`, `minSdk = 26`, `compileSdk = 35`, `targetSdk = 35`, `versionCode = 9` (`1.0.1`), `Ktor 2.3.12`, `Koin 3.5.6`, **`SQLDelight 2.0.2`**, `Coil 3.0.0-rc01`, `Firebase BOM 33.16.0`, **`androidx-security-crypto 1.1.0-alpha06`** (alpha!).
- **Existing screens (~10):** `Auth`, `Dashboard`, `Inbox`, `Agent`, `Crm`, `Calendar`, `Orders`, `Settings`, `AiPlayground`, `Analytics` (+ `AppUpdateManager`, `StarXFirebaseBridge`, `StarXMark.kt`, `starx_sign_in_emblem.png`).
- **Existing backend mobile routes (`/api/mobile/v1/*` — 6 routes):** `dashboard/summary`, `notifications/feed`, `notifications/preferences`, `notifications/register`, `releases/latest`, `sync`.

## 4. Contradictions & Critical Gaps Discovered (Do Not Ignore!)
| # | Spec / Old Doc Claim | Verified Source Reality | Impact / Action |
|---|---|---|---|
| C1 | Spec §5 mentions "Polar/MoR" | `/api/webhook/polar` returns **`HTTP 410`** ("permanently retired"). **Creem** is the active MoR (`/api/billing/checkout`, `/api/billing/webhook`, `/api/webhook/creem`). | Use **Creem** contracts strictly; never reference Polar in new native code. |
| C2 | `mobile/Constants.kt:21` & `docs/mobile/SECURITY_AUDIT.md` say "8-digit numeric OTP" | `src/lib/auth/otpService.ts:7-8` generates **8-character unambiguous alphanumeric OTP (`23456789ABCDEFGHJKMNPQRSTUVWXYZ`, `31^8` space)**. | Fix native OTP validator/keyboard + update docs; never restrict to numeric-only. |
| C3 | Spec §6 mentions 30s server-enforced cooldown | `otpService.ts:99-132` uses **in-memory `Map`s** (3/5min email, 15/5min IP) with **no** durable 30s resend cooldown. | Propose minimal additive durable OTP cooldown/rate-limit check in M01. |
| C4 | Spec §3 selects Room KMP + DataStore | Existing `mobile/` uses **SQLDelight `2.0.2`** + `EncryptedSharedPreferences 1.1.0-alpha06`. | Resolve via **ADR-002** before M02 (migrate to Room KMP + DataStore vs staged reuse). |
| C5 | Spec §2 proposes Android `minSdk 29` (API 29) | Existing `mobile/` uses **`minSdk 26`** (API 26); `AGSL RuntimeShader` requires **API 33+**. | Confirm `minSdk` via **ADR-003**; build real non-AGSL fallback regardless. |
| C6 | `docs/mobile/SECURITY_AUDIT.md` claims cache isolation | `mobile/` SQLDelight cache scopes by **`userId` only, NOT `organization_id`**, and `Constants.kt:9-10` hardcodes prod Supabase URL/anon JWT in `commonMain`. | Cross-workspace leak for multi-workspace owners + no test-tenant isolation; fix in M02/M07. |
| C7 | `/api/mobile/v1/dashboard/summary` | Returns `agents: []` for org-scoped callers (`route.ts:39-43`) and reads unbounded `orders`/`leads` rows instead of `get_workspace_analytics_summary`. | Propose additive backward-compatible v1/v2 fix in M01. |
| C8 | Spec §8 mentions `UI/UX Pro Max` skill | Not installed locally; installed equivalents: `frontend-design`, `design-system-starter`, `design-taste-frontend`, `accessibility`, `apple-design`, `android-cicd`, `gsd-ui-phase`, `gsd-ui-review`. | Document equivalent method honestly. |

## 5. Host Machine & Tooling (`evidence/m00-host-probe.json`)
- **CPU / RAM / Disk:** `i7-1355U` (`10C/12T`), `15.69 GB` RAM (**`1.93 GB` free at probe!**), **`51.73 GB` free on `C:`**. Never run Gradle + Android Emulator + Next build simultaneously!
- **JDK Hazard:** `JAVA_HOME = Microsoft JDK 17.0.20.8`, while `PATH java.exe = Temurin JDK 25.0.5+8`. Must explicitly pin JDK 17 (or 21 if upgraded) via `org.gradle.java.home` / `JAVA_HOME`.
- **Android SDK:** Present at `C:\Users\taras\AppData\Local\Android\Sdk` (`ANDROID_HOME`/`ANDROID_SDK_ROOT` env vars **unset**). Installed: `platforms/android-35`, `android-36`; `build-tools/34.0.0`, `36.0.0`; `system-images/android-36`; **1 AVD (`Pixel_10_Pro_XL`)**; **0 physical devices attached**. Missing: tablet, foldable, Wear OS, Android TV system images/AVDs.
- **Linux / WSL2:** `StarX-SXIE-Verify` (WSL2, stopped). Headless Linux packaging/build only — **not** GUI runtime proof.
- **Brand Assets Available:** `public/logo.svg`, `public/header-logo.svg`, `mobile/composeApp/src/commonMain/composeResources/drawable/starx_sign_in_emblem.png`, `android_launcher_mark.webp`, `android-*.webp`.
