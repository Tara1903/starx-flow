# StarX Liquid V5 — Acceptance Scorecard (Interim Checkpoint)

**Updated:** 2026-12-27 | **Branch:** `feat/phase-7-native-kmp` | **Baseline V4 Audit:** `3.90 / 10` (`gsd-ui-auditor` `5bc8fa77`)
**Target:** `>= 9.7 / 10` (never `10/10`, never hide unverified/deferred categories)

## Honest Interim Status — NOT Final Sign-Off Yet

| Category | Weight | V4 Baseline | V5 Interim Status | Reason / Remaining Gate |
|---|---:|---:|---|---|
| Visual originality | 15% | 3.5 | **Dramatically improved** (un-audited) | Needs independent `gsd-ui-auditor` V5 re-audit |
| Volumetric material quality | 12% | 4.0 | **Verified desktop V5** (analytical SDF, 3-tap, `0.5dp` rim, paired blur-only control) | Needs independent re-audit + Android AGSL runtime capture |
| Motion quality | 10% | 1.5 | **Unverified** | Zero `.mp4`/`.webm`/`.gif` motion clips captured yet (V5.7) |
| Usability | 12% | 5.5 | **Major upgrade** (unified glossary, OS Settings, Inbox booking/invoice context, Calendar dots, consistent Approve/Review) | Tighten 1440×900 Home 3rd row + phone sync chip badge |
| Responsive architecture | 10% | 5.5 | **55 PNGs captured incl. all 15 widths** (`320`..`1920`) | Visually audit narrowest edge captures + `2.0x` font + RTL + IME |
| Device-specific experience | 10% | 2.5 | **Desktop V5 + Win32 JNA Snap/tray/PiP** | **Pending:** real Android phone/tablet/foldable, Android TV, Wear OS runtime (V5.4/V5.6) |
| Performance | 10% | 3.0 | **Blocked by battery throttle (`33% -> low`)** | `v5-ctrl-run1..3` ran discharging after 16m CPU raster (`14–21 FPS`, `heap=23.3MB`, `rss=242.7MB`, `sweepRecomps=0`). **Re-run 3× plugged into AC (cool)!** |
| Accessibility | 8% | 5.0 | **HC Dark captured + Table/Directory toggles + 5 WCAG palettes tested** | Verify `2.0x` font, RTL, focus rings, screen reader pass (V5.7) |
| Design consistency | 8% | 4.5 | **Unified glossary + sculpted multi-layer icons across dock/phone/launcher + accurate Blur-Only badge** | Independent V5 re-audit pending |
| Personalization | 5% | 4.5 | **8 modes, 5 swatches, 4 wallpapers + scrim, 4 optical sliders, 4 dock edges, 5 AI identities, motion, density** | Capture individual variant proofs |

## Separate Domain Assessments
- **Visual Design (Desktop V5):** Major leap over V4 (`7.2` owner / `3.90` auditor); awaiting independent V5 `gsd-ui-auditor` pass.
- **Functional Completeness:** `:design-system:desktopTest` PASS, 202 Gradle tasks `BUILD SUCCESSFUL`; full interactive E2E regression queued (V5.7).
- **Security:** `POLAR_HITS=0`, `APP_UI_HEX_HITS=0`, zero WebViews, Creem sole MoR, 8-char OTP preserved; re-run `npm run scan:secrets` + `PROD_GATE` + `security-auditor` at V5.8.
- **Non-Apple Runtime:** Desktop V5 live capture verified; **Android phone / foldable / TV / Wear OS runtime pending**.
- **Apple Source Readiness:** Refined (`StarXIOSRootView.swift`, `StarXTVApp.swift`, `StarXWatchApp.swift`, `StarXMacApp.swift`).
- **Apple Runtime Readiness:** **Deferred** (no macOS/Xcode host).
- **Tier C Capabilities:** Honestly gated **Not enabled** (`Voice`, `Image/File attach`, `Memory editor`, `ML forecasts`, `Cloud layout sync`, `AI UI gen`).
