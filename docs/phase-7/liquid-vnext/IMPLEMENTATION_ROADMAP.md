# StarX Liquid vNext — Stage F–H Implementation Roadmap

**Date:** 2026-12-26 | **Gate:** **DO NOT execute Stage F until Stage E Owner Approval is explicitly granted.**
**Target:** Weighted **`>= 9.7 / 10`** (never `10/10`), verified separately across Desktop, Android, Wear/TV, and Apple source-readiness.

## Stage F — Phased Native Implementation (Atomic Checkpoints + Rollback per Slice)

| Phase | Slice | Scope & Key Files | Validation & Rollback Gate |
|---|---|---|---|
| **F.0** | **Baseline Safety Checkpoint** | (Per owner Decision D-L11) Commit verified `v7-final` + security closure baseline before any Liquid vNext edits; re-run `:shared:desktopTest` + `scan:secrets` | Clean git tag/commit; 1-command rollback if needed |
| **F.1** | **Tokens, Fonts, Icons & 8 Appearance Modes** | `mobile/design-system/`: bundle `Geist Sans`, `Space Grotesk`, `Geist Mono`, `Lucide` ISC subset, original layered `StarXModuleIcon` (15+ tiles, neutral/teal/ocean/titanium — no lavender defaults!), 5 concrete palettes + 8 modes + D-L05 CTA fix + relaxed tracking + density scale + `StarXPreferencesStore` keys | Unit test all 145+ solid contrast pairs + font scale `2.0x` + zero hardcoded hex grep in `app-ui/` |
| **F.2** | **Optical Engine & Motion System** | Upgrade `StarXLiquidShader.kt` + `StarXGlassEngine.{android,desktop}.kt` (`100/57/70/35`, neutral quartz/graphite tint, soft Fresnel, micro dispersion, `smin` morph, stylized caustics, 4×4 adaptive tint, 6 materials, 5 quality tiers, **2-focal-layer counter**). Build `StarXMotion` (`65/25/75/85`, velocity springs, idle pause, reduced-motion override). Optional isolated `Haze 2.x` CMP `1.7.3` benchmark spike (adopt only if strictly faster/cleaner). | Paired blur-vs-optical capture (Dark & Light) + `0` recompositions pointer sweep + `<=16.67ms` frame budget (`DIRECT3D`) |
| **F.3** | **Immersive Desktop Shell & Hybrid Navigation** | `desktopApp`: undecorated borderless `Window`, Win32 `WM_NCHITTEST` (Snap/resize/drag/maximize), `Alt+Shift+T` + `10dp` top-edge reveal (dedicated safe scrim, zero header collision, first-launch hint!), tray, monitor clamp, `PROD` default gate preserved. `app-ui`: `StarXFloatingDock` (7–9 items w/ **folded `Ask StarX` orb**, `1.0→1.12` mag, `8dp` dot pad, `96dp` clearance!), `StarXCompactRail` (6–7 icons), `StarXAppLauncher` (balanced **5×3** + search + groups), `StarXCommandPalette` (`640dp`, Search/Actions/Recents/hints). | Live Desktop test: resize, snap, reveal bar, `Ctrl+K`, launcher, keyboard-only nav, zero overlapping chrome |
| **F.4** | **Asymmetric Bento Home & Native Charts** | `StarXNativeChart` (Compose `Canvas` spline/area, unscaled labels, `0`-baseline currency ticks, legend, `>=16dp` right pad, crosshair scrub, accessible table toggle). Editorial hero (`Your business, in focus.` + quiet sync chip), open inline KPI strip, `7/5` + `5/4/3` customizable Bento (`drag/resize/snap/undo/reset`, presets). Phone 2×2 strip keeping chart above fold (fixes `Mon–Sun` clip!). | `1440×900`, `1280×720`, `1920×1080`, `840×900`, `673×841`, `390×844` — zero overlap, zero clipping |
| **F.5** | **Module-by-Module Redesign (16 Areas)** | Inbox (**3-pane**, directional bubbles, unclipped `Internal Note`, IME-safe composer above dock), CRM (**Kanban + Table + timeline**), Calendar (**Agenda + real Month/Week header/nav**), Workforce (**titanium emblems + trace IDs**), Intelligence/Autopilot (**`StarXOrb` + citations + L1–L5**), Analytics (**distinct charts + table toggle**), Orders, Knowledge, Workflows, Channels, Billing (**Creem only**), Teams, **Settings (full live controls!)**, Auth (**8-char OTP + PKCE, zero WebView**), Notifications, Design Lab vNext. | Every module verified w/ empty/loading/error/offline/gated/populated states + API tests intact |
| **F.6** | **Device Targets (TV, Wear, Foldable, Apple Source)** | `tvApp`: 10-ft Mission Control (`42–56sp`/`24–32sp`, unstretched chart, zero `...`, D-pad focus `<=1.03`, burn-in shift, pairing/freshness). `wearApp`: circular safe-area `ScalingLazyColumn`, 1 metric + max 2 compact centered actions, rotary, handoff. `composeApp`: `WindowInfoTracker` hinge split, predictive back, haptics. `apple/`: update SwiftUI tokens/views (**source-ready only**). | Assemble debug/release for `composeApp`, `wearApp`, `tvApp`, `desktopApp`; Android API 36 emulator + Desktop multi-width captures |

## Stage G — Independent Verification, Performance & Audit Closure
1. Full Gradle tests (`:design-system`, `:shared`, `:composeApp`, `:wearApp`, `:tvApp`, `:desktopApp` builds + R8 size checks).
2. Live Desktop `DIRECT3D` GPU profiling (`cold <=2000ms`, `warm <=1000ms`, `>=60fps`, `jank <=1%`, `0` sweep recompositions, idle `~0%` CPU).
3. Android API 36 emulator captures (`phone`, `tablet`, `foldable`, `light/dark/OLED/HC/font-2.0x/reduced-motion/IME-open`, `0 B` logcat crashes) + Wear/TV emulator if images available (otherwise honestly labeled deferred).
4. **Independent `gsd-ui-auditor` + `security-auditor` re-audit** against the 10 weighted criteria (`target >= 9.7/10`, never `10/10`) + `npm run scan:secrets` + zero `polar` hits + `PROD` fixture gate check.

## Stage H — Final Handoff & Evidence Pack
- Update `M30_ACCEPTANCE_SCORECARD.md`, `FEATURE_LEVEL_ACCEPTANCE_MATRIX.md`, `STATUS.md`, `RECOVERY_STATE.md`, and `OWNER_HARDWARE_TEST_CHECKLIST.md` with honest separate scores (Non-Apple runtime, Apple source-ready, Apple runtime deferred, Functional, Visual). **Still NO merge/push/prod deploy without separate explicit owner approval.**

## Rollback Strategy
- Each slice `F.1..F.6` executes in an isolated commit on `feat/phase-7-native-kmp` (starting from `F.0` baseline).
- Zero schema migrations required for StarX Liquid vNext; `shared/` data/auth/Room remains compatible across every slice.
- Optical quality fallback flag (`Economy` / `Accessible`) can disable shaders globally in 1 click without reverting code.
