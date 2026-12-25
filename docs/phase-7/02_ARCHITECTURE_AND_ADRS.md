# 02 — Architecture & ADRs (Proposed for M00 Approval)

## 1. Monorepo Placement & Evolution Strategy (ADR-001)
- **Decision (Proposed):** Evolve the **existing `mobile/` KMP workspace** incrementally rather than creating a competing `apps/native/` duplicate tree (which would split `StarXMark`, Firebase bridges, `local.properties`, and `/api/downloads/android` APK packaging). Reorganize Gradle subprojects under `mobile/` (or rename root later only if approved) into:
  - `core/{model,domain,contracts,network,auth,security,database,sync,realtime,telemetry,testing}`
  - `design-system/{tokens,theme,glass-engine,motion,components,adaptive-layout,accessibility,icons}`
  - `features/{auth,onboarding,business-os,inbox,crm,calendar,orders,billing,workforce,autopilot,intelligence,knowledge,automation,connect,analytics,settings,team,notifications,command}`
  - `app/{shared-shell,android,desktop,wear,android-tv}` + `design-lab/` + `apple/{ios,watchos,tvos,macos-integration}` + `build-logic/` + `packaging/`.
- **Alternative rejected:** Fresh `apps/native/` tree — duplicates Firebase config, brand assets, and existing `mobile/` contract tests.

## 2. Persistence: Room KMP + DataStore vs SQLDelight (ADR-002)
- **Decision (Proposed):** **Option A (Recommended)** — Migrate to **Room KMP** + **DataStore Preferences** in `:core:database` (aligns with spec §3), behind repository interfaces, keeping pure SQLite table parity and partitioning every cache row by **`(user_id, organization_id)`** (fixing the existing `userId`-only leak!). For Wear OS / Android TV / watchOS / tvOS targets where Room KMP has gaps, use lightweight platform-scoped adapters behind the same interface.
- **Alternative B:** Retain SQLDelight `2.0.2` (zero migration effort, fewer alpha edges on iOS/Desktop, deviates from spec §3). *Requires owner sign-off.*

## 3. Android `minSdk` & Shader Tiering (ADR-003)
- **Decision (Proposed):** Adopt **`minSdk = 29`** (Android 10) for full phone/tablet/foldable/ChromeOS (per spec §2) OR keep `minSdk = 26` if owner wants Android 8–9 compatibility. Either way, `AGSL RuntimeShader` gates strictly at **API 33+**, `RenderEffect` blur at **API 31–32**, and layered Compose Canvas optical fallback at **API 26–30**.
- **Desktop:** Compose Desktop / JVM (Windows x64, Linux x64, macOS arm64/x64 source) with Skia `RuntimeEffect` (SKSL) verified by live prototype in M03.

## 4. Toolchain Version Pinning Policy (ADR-004)
- **Rule:** Do NOT blindly jump to unverified bleeding-edge versions. At M02 start, verify Maven Central compatibility matrix for:
  - Kotlin `2.1.x` / `2.2.x` stable + Compose Multiplatform `1.7.x`–`1.8.x` + AGP `8.7.x`–`8.9.x` + Gradle `8.10+` + JDK **17** (explicitly pinned in `gradle.properties` to prevent `PATH` JDK 25 conflicts!) + Ktor `3.x` (or stay `2.3.x` if Coil/Supabase compatibility requires) + Koin `4.x` + Room KMP stable + DataStore stable.
- Reproducibility: single `gradle/libs.versions.toml` + Gradle wrapper checksum + dependency lockfiles (`--write-locks`).

## 5. Auth, Environment Separation & Networking (ADR-005)
- **Environment isolation:** Remove hardcoded prod Supabase URL/anon key from `Constants.kt`; inject `API_BASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` per build flavor (`dev`/`staging`/`prod`) so tests NEVER hit production.
- **Session transport:** Reuse existing `Authorization: Bearer <supabase_jwt>` + `X-Organization-ID: <org_uuid>` (already verified in `src/lib/auth/serverAuth.ts:43,74-79`). Never depend on web cookies.
- **8-char OTP exchange:** Native calls `/api/auth/otp/send` & `/api/auth/otp/verify` (strictly 8-char alphanumeric `A-Z2-9`), then exchanges `tokenHash`/`emailOtp` via Supabase GoTrue for session JWT + refresh token stored solely in hardware/OS-protected secure storage.
- **First-party auth vs StarX Connect:** Keep MCP/Connect OAuth 2.1 (`/api/connect/oauth/*`) strictly distinct from first-party sign-in.

## 6. Clean Architecture + MVI Boundaries (ADR-006)
- `Platform Composition Root / Koin DI` → `MVI Feature (Intent/State/Effect)` → `Domain UseCase` → `Repository Interface` → `Remote (Ktor) / Local Scoped Cache (Room KMP)`.
- Domain models have zero imports from Compose, Ktor, Room, or Android/Apple SDKs. Server remains authoritative for entitlements, billing, AI tool execution, and RBAC.

## 7. Backend Contract Changes (Minimal, Additive, Proposed Only — ADR-007)
Zero changes in M00; proposed for M01 review only:
1. Durable 30s resend cooldown + atomic rate limit table/RPC for `/api/auth/otp/send` (replacing in-memory `Map`s).
2. Fix `/api/mobile/v1/dashboard/summary` org-scoped `agents` count + reuse `get_workspace_analytics_summary`.
3. Device-code/QR pairing endpoints (short TTL, single-use, read-only scoped token, revocable) for **Android TV / Apple TV**.
4. Watch approval verification nonce/expiry endpoint (high-risk actions force phone handoff).
5. Device/session list & remote revocation endpoint for cross-device continuity.
