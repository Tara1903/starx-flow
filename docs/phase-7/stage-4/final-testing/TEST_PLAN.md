# StarX Flow Phase 7, Stage 4 — Final Automated Testing Plan

**Baseline:** `998803056d8765189f4f793aa8781488638768a4` (`feat/phase-7-native-kmp`)  
**Worktree:** `C:\Web Apps\starx-flow-phase7` | **Date:** 2026-12-29 IST  
**Spend:** `₹0` | **Heavy-Workload Policy:** Strictly 1 emulator/build at a time (`4.42 GB` free RAM / `15.69 GB` total, `119.03 GB` free SSD).

## Sequential Execution Phases
1. **Step 0 — Planning (Current):** Device/SDK/RAM/env inventory, test plan, matrix, bug register.
2. **Step 1 — Emulator Lab Cleanup & Stabilization:** Confirm `Pixel_10_Pro_XL` preserved (only AVD present; 0 obsolete AVDs to delete). Document dual `adb.exe` (`PATH` WinGet vs Android SDK `platform-tools` — both `37.0.3-16887417`). Stabilize cold boot (`-no-snapshot-load`, explicit SDK `adb.exe`, safe `-memory 2048 -gpu host` CLI overrides without modifying `config.ini`).
3. **Step 2 — Final Security & Functional Closure:**
   - Web & KMP native UI integration with `POST /api/autopilot/step-up` (8-char unambiguous alphanumeric OTP, resend, expiry, error/cancel/rate-limit, continuation into `POST /api/autopilot/approvals`, Wear/phone handoff copy).
   - Security verification: cross-session, reverse-purpose (step-up OTP rejected by normal login `verifyEightCharOtp`!), modified input digest, replay, concurrency, revoked sessions, Class C fail-closed, Class D prohibited.
   - Engineering fixes: `multiTenantRAG.ts` `O(N²)` batch pre-pass → `O(N)` partial/heap or exact top-K; `ModelGatewayResponse` `.provider` caveat; narrowly scoped `scripts/scan-secrets.cjs` synthetic fixture allowlist (zero blanket ignores).
4. **Step 3 — Isolated Backend Environment & Synthetic Fixtures:** Local PG `17.12` loopback shim (`127.0.0.1:55437`) + 2 isolated orgs (conversations, CRM, leads, orders, invoices, appointments, AI agents, workflows, knowledge docs, tasks, approvals, notifications). Explicitly separate (a) fixture-based UI, (b) real local backend, (c) live free-tier AI provider check (no prod DB), and (d) authenticated native E2E.
5. **Step 4 — Windows Packaged App Testing:** Verify `StarXFlow-1.1.0.exe` / `.msi` / portable ZIP hashes, launch & startup/memory probes, UX/navigation checks, isolated `--benchmark-profile` check (note if interactive unlocked screen required — ask once, never loop).
6. **Step 5 — Pixel 10 Pro XL AVD (`android-36`, `x86_64`):** Install signed release universal APK (`com.starxflow.mobile` — ARM64 APK incompatible with x86_64 AVD), test startup/modules/navigation/orientation/offline/background/logcat/meminfo, capture screenshots & short video, fix defects, shut down cleanly, preserve AVD untouched.
7. **Step 6 — Temporary Android Tablet AVD (`pixel_tablet`, `android-36`):** Portrait/landscape, expanded bento, multi-pane Inbox, details, accessibility/font scale, capture screenshots, shut down & delete temp AVD.
8. **Step 7 — Temporary Android Foldable AVD (`7.6in Foldable`, `android-36`):** Outer/inner displays, posture/fold resize, state preservation across display change, capture screenshots, shut down & delete temp AVD.
9. **Step 8 — Temporary Android TV AVD (`tv_1080p`, `android-30` API 30 matching TCL Android 11):** Install signed TV APK (`com.starxflow.tv`), pairing, monitoring-only guards, D-pad/back navigation, lower-API optical fallback (no AGSL), capture screenshots, shut down & delete temp AVD.
10. **Step 9 — Temporary Wear OS AVD (`wearos_large_round`, `android-34` API 34):** Install signed Wear APK (`com.starxflow.wear`), pairing, circular layout, handoff, restricted privileged actions, capture screenshots, shut down & delete temp AVD.
11. **Steps 10–13 — Complete Module, AI, Security, Offline, Stability, Linux/Chromebook/Apple Check:** Verify all 27 module areas, AI workflows (deterministic + authorized free-tier live Gemini/NVIDIA if reachable without prod DB), security/offline/concurrency, headless Linux/Chromebook config, Apple source-ready status.
12. **Steps 14–18 — Remediation, Final Cleanup, Rebuilds → `StarX-Flow-Phase7-Verified-Builds\`, Independent Audit, Final Acceptance ZIP → `starx-flow-phase7-complete-testing-and-acceptance.zip`, Local Commit → STOP.**
