# Independent Principal Audit — StarX Flow Phase 7, Stage 4 (Final Testing & Device Lab)

**Worktree:** `C:\Web Apps\starx-flow-phase7` (`feat/phase-7-native-kmp`)  
**Baseline:** `998803056d8765189f4f793aa8781488638768a4`  
**Auditor:** Independent read-only `research` subagent (`ecc54adc-4306-4aff-96e0-d48b32376ba8`)  
**Date:** 2026-12-29 (IST)

## 1. Executive Verdict
**`GO — INTERNAL VERIFIED RC / HOLD FOR EXTERNAL & PHYSICAL GATES`**

- **Critical / High defects:** **0 Critical, 0 High** in final-testing changes (`BUG-S4-01`–`BUG-S4-04` verified closed).
- **Strictly NOT approved for public store upload, merge/deploy, or production migration** until Medium/Low items, authenticated/interactive QA, physical hardware, Apple macOS/Xcode, production signing, and hosted staging gates clear.

## 2. Five Separate Honest Audited Scores (`/10`, Target: `9.70 / 10`)
| Scope | Initial Report | Audited Score | Key Delta |
|---|---:|---:|---|
| **Local Engineering Quality** | `9.4 / 10` | **`9.1 / 10`** | Untracked `scan:secrets` gap (closed via `--staged` at commit), KMP `428`/countdown/ASCII/DTO fields, `ClassCStepUpModal` auto-send 429, `otpService` `.limit(5)`/`memoryOtpStore` key, `multiTenantRAG` uncapped `limit`, no Playwright/Compose UI E2E on new modals |
| **Emulator-Tested Platform Readiness** | `8.2 / 10` | **`7.6 / 10`** | All 5 AVDs unauthenticated only; Wear OS 5 `"Starting..."` splash; `BUG-S4-07`/`08`/`10` + uneven TV tile heights; headless `gfxinfo` p50 `48–150ms` unsuitable as hardware perf |
| **Physical-Device Readiness** | `5.5 / 10` | **`5.0 / 10`** | `0` physical devices connected; Windows smoke sampled `7.9 MB` launcher stub (`title: ""`); clean EXE/MSI install/uninstall untested |
| **Complete 13-Platform Readiness** | `6.2 / 10` | **`5.8 / 10`** | Apple `#4,#5,#7,#11,#13` source-ready only (no macOS/Xcode); Linux GUI & Chromebook untested; Wear UI pixels unverified |
| **Production Release Readiness** | `4.2 / 10` | **`3.9 / 10`** | Internal test cert / unsigned Windows installers; migrations unapplied on hosted staging; no real Resend or authenticated native E2E; open UI/physical/Apple gates |

## 3. Independently Verified Facts
- Frozen evidence directories (`docs/phase-7/evidence/stage-2.6/`, `stage-2.6-closure/`, `stage-3/`) are clean vs `99880305`.
- `scripts/scan-secrets.cjs` SHA-256 allowlist pins strictly the 4 frozen synthetic placeholders (`nvapi-1234...`, length 31, SHA-256 `ff6631655a73913ede64d6263c5c01c0f58bd8e0838a8f4df0e6a88b51f0381d`). Independent scan of all 380 untracked files found **0 secrets, 0 keystores/env files**.
- `C:\Users\taras\Downloads\StarX-Flow-Phase7-Verified-Builds\`: **12/12 SHA-256 `MATCH=True`**, **0 keystores/secrets**.
- All 5 AVD logcats: **`0` `FATAL EXCEPTION`, `0` `ANR in`, `0` StarX crashes**.
- `20261229020000_phase7_stage4_otp_purpose_isolation.sql`: verified clean (`SET search_path = ''`, `pg_catalog.*`, `COALESCE(metadata->>'scope', '') <> 'class_c_step_up'`, `REVOKE ALL` / `service_role` only).
- Gates & tests verified: `web-build` (`48s` compile, `9.4s` TS, `330/330` static pages, `/api/autopilot/step-up` built), `test-seo-build` (`28/28`, `1068` files + `553` `.next/` artifacts), `email-and-otp` (`187/187`), `lint` (`tsc --noEmit` + design audit `615` files, `0` violations; no ESLint configured), `test-security` (`40/40`), `test-integrity` (`10/10`), `test-schema` (`4/4`, `130` migs), `stage26-security-matrix` (`6/6`), `isolated-backend-e2e` (`6/6`, `FT-06` `rust_napi_binary_f32`), `step-up-route-guard-matrix` (`15/15`), `step-up-multiprocess` (`wins=1/replays=1`, `9/9` binding/`NULL`, `42501` ACLs), `real-pipeline-pg-stage4-results` (`6/6`, `P2` `isFixture: true`), `ai/live-provider-results` (`nvidia/nemotron-3.5-lightning-30b-a3b` `2550ms`, `gemini-flash-lite-latest` `2209ms`, both `allCriteriaPassed: true`, zero prod DB/PII).

## 4. Remaining Findings (Medium / Low / Info)
| Severity | Location | Summary & Follow-Up |
|---|---|---|
| Medium | `scripts/scan-secrets.cjs:134-137` | Default mode scans tracked files only; run `node scripts/scan-secrets.cjs --staged` before commit (executed during Step 18!). |
| Medium | `AndroidLiquidHost.kt:457`, `desktopApp/.../Main.kt:1971` | KMP `onDecideAutopilotApproval` surfaces `"STEP_UP_REQUIRED"` feedback instead of auto-opening step-up sheet on HTTP `428`. |
| Medium | `windows/windows-packaged-smoke.json` | Sampled `7.9 MB` launcher stub (`title: ""`); run `--benchmark-profile` interactively on unlocked desktop + clean EXE/MSI install/uninstall. |
| Medium | `wear/wear-launch.png`, `wear-scrolled.png` | Both show Wear OS 5 `"Starting..."` splash (`BUG-S4-09`); re-capture post-OOBE or on physical Wear OS hardware. |
| Low | `src/lib/auth/otpService.ts:532-539, 340` | RPC-missing fallback `.limit(5)` before filtering `class_c_step_up` could shadow login OTP; offline `memoryOtpStore` keys solely by `email`. |
| Low | `src/components/autopilot/ClassCStepUpModal.tsx:68-77` | Auto-calls `send_challenge` on every `approval` ref change (Strict Mode double-mount/reopen within 30s triggers 429 banner). |
| Low | `StarXPrimaryScreens.kt:1214,1239,1277-1299`, `StarXVerticalsApiClient.kt:332` | Discards `retryAfterSeconds`, uses `isLetterOrDigit()` (non-ASCII), shares `stepUpBusy` label, enables button even when callback null. |
| Low | `StarXVerticalsApiClient.kt:54-60`, `StarXPrimaryScreens.kt:1077-1082` | `AutopilotApprovalDto` lacks `input_digest`, `capability_id`, `reason`, `requested_by` (fixture preview copy honestly disclaimed). |
| Low | `src/lib/rag/multiTenantRAG.ts:590, 615` | `limit` uncapped before `limit * 4`; `FT-06` tested `cosineTopKWave1` directly rather than `MultiTenantRAG.retrieve()` E2E. |
| Low | `tv/tv-dpad.png` | `BUG-S4-08` (`"Automati / ons"` wrap) plus uneven `Bookings` KPI tile height (`fillMaxHeight()` / uniform row height needed). |
| Low | `pixel-release-launch.png`, `tablet-launch.png`, `foldable-inner-unfolded.png` | `BUG-S4-07` (white status-bar clock/icons on `#F4F6F8` light canvas) and `BUG-S4-10` (tablet rotation pill mid-transition). |
| Info | Tooling / UI E2E | `npm run lint` uses `tsc --noEmit` + design audit (no ESLint); no Playwright/Compose UI E2E directly driving the new step-up modals. |

## 5. Exact Conditions Required Before Public / Production Release
1. Run `node scripts/scan-secrets.cjs --staged` on exact release commit; apply `20261228180000`, `20261229010000`, `20261229020000`, and `pgvector` HNSW indexes on hosted staging first and verify `42501` ACLs + real Resend delivery.
2. Fix `BUG-S4-07`, `BUG-S4-08` + uniform TV KPI tile heights, KMP `428` auto-open / countdown / ASCII filter / live DTO fields, `ClassCStepUpModal` auto-send guard, and `otpService` `.limit(5)` / `memoryOtpStore` key.
3. Run authenticated E2E across web (`ClassCStepUpModal`), Android, Windows interactive unlocked desktop (`--benchmark-profile` + clean EXE/MSI install/uninstall), and Wear OS 5 post-splash UI (`BUG-S4-09`).
4. Complete physical QA on Samsung Galaxy S22, TCL Android 11 TV, and Dell Inspiron; build/sign/test Apple `#4,#5,#7,#11,#13` on macOS/Xcode; verify Linux/Chromebook GUI if shipping them.
5. Provision production signing certs (Play upload/app signing + Authenticode/EV), enable ClamAV/TTS if advertised, and obtain explicit owner sign-off before merge, push, store upload, prod migration, or deploy.
