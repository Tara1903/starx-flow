# StarX Flow Phase 7 — M30 Final Acceptance Scorecard

**Branch:** `feat/phase-7-native-kmp`  
**Owner Policy:** `₹0` incremental spend · zero prod mutations/merges/pushes · Creem sole MoR · honest scoring (target `9.7/10`, never `10/10`, never inflate unfinished/untested hardware!).

## 1. Honest Acceptance Scores

| Cohort | Score | Status | Rationale |
|---|---:|---|---|
| **Non-Apple Verifiable Engineering Cohort** (Architecture, Security Closure, Room KMP + DataStore, Shared `:app-ui`, Multi-target Builds, Pinned CI, v3 Visual Remediation) | **8.4 / 10** | **Provisional — Below 9.7 target** | Strong architecture, Room KMP 2.7.2 + DataStore + CSPRNG PKCE + DPAPI + H1–H7/M1–M9 fixes + all 9 v3 screenshots + all 4 binaries rebuilt + `2,641`-file secret scan PASS. Held below `9.7/10` strictly by unexecuted runtime/hardware gates and pending post-fix re-audit (see §3). |
| **Apple Source-Readiness Cohort** (`iPhone`, `iPad`, `macOS`, `Apple Watch`, `Apple TV`) | **7.0 / 10** | **Source-ready only (deferred)** | Shared Swift pairing/verify/Keychain bridge (`errSecItemNotFound`, HTTP status checks), `Info.plist`, entitlements, `PrivacyInfo.xcprivacy`, adaptive `StarXIOSRootView`, `StarXMacApp` (`⌘K`), `StarXWatchApp`, `StarXTVApp`, and `XCTest` file complete. Native Xcode compile, signing, and runtime deferred pending macOS host. |

## 2. Rebuilt Artifact Checksums (SHA-256)

| Artifact | Size (bytes) | SHA-256 |
|---|---:|---|
| `composeApp-debug.apk` | `87,167,529` | `4AD7FF5FAF0D98C8F97598059E648A515380A4AEC25C183AF4AFEB3E5E76199F` |
| `wearApp-debug.apk` | `73,838,384` | `01C21E61B276779463D632D2BED4B0421BC9F7D577236DC6D59F0346127C3B2A` |
| `tvApp-debug.apk` | `73,871,308` | `EFF42511044F7D22C453DB8A6F2212D286B408F958E443DBC1AB652DBA41E5DA` |
| `StarXFlow.exe` | `548,864` | `0C5F2A84CB3653B59A88155FE7F8BE13A39DA3B98A4B2A07D21435D69BE46440` |
| `20261225050000_phase7_native_contracts.sql` | local-only | `EA209AB02654DC8E1D40E31C9BA101B9ECEEB364D9A26722B5171B22A1125594` |
| `20261225060000_phase7_security_closure.sql` | local-only | `0E9232681E4E57301E8EB5EA1D33517F16C28E197892BA5102833427EDBE3007` |

## 3. Verification Evidence & Measured Telemetry
- **Desktop Live Hardware Window Benchmark (`docs/phase-7/evidence/m26/desktop-live-gpu-metrics.json`, post-H4 fix):**
  - Dashboard: `37.69 ms` avg / `82.50 ms` p95 (`26 fps`), Design Lab 6-panel busy-backdrop refraction stress: `38.10 ms` avg / `74.57 ms` p95 (`26 fps`), JVM heap: `33.45 MB`, cold startup: `11,606 ms` (during post-build thermal/RAM load; prior warm run `1,083–1,781 ms`).
  - Offscreen CPU raster captures (`capture-manifest.json`, 9 PNGs): `2.1–15.7s` per frame (explicitly labeled CPU software raster, never GPU fps).
- **Automated Tests:** `:shared:desktopTest` PASS (Room KMP 2.7.2, DataStore 1.1.7, DPAPI vault, CSPRNG PKCE S256 RFC 7636, allowlist rejection in migrator, corruption quarantine), `:shared:testDebugUnitTest` PASS, `:design-system:desktopTest` PASS (WCAG AA contrast + 5 width classes + adaptive quality step-down/recovery), `npm run scan:secrets` PASS (`2,641` files, `0` leaks), `tsc --noEmit` re-verified after `serverAuth.ts` `403` fix.
- **Independent Reviews Completed:**
  - `code-reviewer` (`f7ae0ba8`): Identified H1–H7, M1–M9, L1–L5. **All Critical/High (`H1`–`H7`) and key Medium/Low items remediated in code.** Post-fix independent re-review pending.
  - `gsd-ui-auditor` (`f2cb91a7`): Scored v2 screenshots `12/24` honestly with 6 priority groups. **All 6 priority groups remediated and visually re-verified across all 9 v3 screenshots.** Post-fix independent UI re-score pending.

## 4. Exact Remaining External / Deferred Gaps (Why Score Is 8.4, Not 9.7)
1. **Live runtime/hardware execution:** `0` physical Android/Wear/TV/Chromebook devices attached; `Pixel_10_Pro_XL` AVD boot deferred due to `1.75–3.94 GB` free RAM; WSL2 Linux `.deb`/GUI runtime not yet executed; macOS/Xcode deferred (`₹0` policy).
2. **Post-fix PG17 replay:** `20261225060000_phase7_security_closure.sql` updated (hash `0E923268...`) for H5/M7 (`octet_length`, `organization_id` filter, `role IN ('owner','admin')`, `exchanged_at IS NULL`); needs one fresh PG17 replay run before any hosted promotion.
3. **Post-fix independent re-reviews & remaining visual coverage:** Fresh `code-reviewer` / `gsd-ui-auditor` re-pass on v3 + screenshots for `MEDIUM (600–839dp)`, `Ctrl+K` palette open, `Loading`/`Empty`/`Error`/`Gated`/`Offline`, and the other 13 verticals.
4. **Remaining minor code-review polish items:** Desktop `TINTED` live backdrop container origin offset, Android real `GraphicsLayer` backdrop capture, server-side `device_id` binding to Supabase JWT/session (instead of optional header), durable Postgres pairing rate-limit RPC, and full PKCE S256 browser loopback redirect wiring + `exchangeTokenHashForSession` `magiclink` type verification.
5. **Production authorization:** Merging `feat/phase-7-native-kmp`, applying additive migrations `20261225050000`/`20261225060000`, and signing/publishing store binaries remain **explicitly unauthorized** until owner approval.
