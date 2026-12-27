# StarX Liquid V3 — Native Implementation Plan

**Phase:** Phase 7 — Native KMP & Compose Multiplatform Rollout  
**Worktree:** `C:\Web Apps\starx-flow-phase7` (`feat/phase-7-native-kmp`)  
**Approved Design Checkpoint:** `ae428f41fddb627c97ab98467480923a6c3cf04f` (`docs/phase-7/liquid-v3/`)  
**Design Archive SHA-256 Verified:** `3FFA64CAD71A18BF3863C59139677187FE9E739AFE2E4259FA44FBC76B7F346F` (`45,085,950` bytes)  
**Unmodified Native Baseline (`mobile/`):** `f99e8568ecdf91be623ae3fcf911ef44626d0721`  
**Owner Approval Scope:** `D-V3-01` through `D-V3-12` (subject to native visual acceptance gates)  
**Additional Expenditure:** `₹0` | **Production Mutations:** `0`

## Stage 1 — Native V3 Visual Pilot (Current STOP Gate)
Implement the 12 core V3 foundations directly inside the existing KMP codebase (zero Electron/WebView/Flutter/RN replacement, zero Gradle upgrade):
1. **Design Tokens & Theme (`:design-system`):** Obsidian Dark (`#08090C`/`#0F1116`/`#151820`/`#1C202A`, `#8490A2` muted), Porcelain Light (`#F1F2F5`/`#FFFFFF`/`#F7F8FA`/`#ECEFF4`, `#5B6575` muted), `statusErrorButton`/`onError` AA pair (`#DC2626`/`#B91C1C`), `AMBER` personal accent preset (preserving `VIOLET` for compatibility/tests), `PRISM` default `StarXOrbIdentity`, owner optical defaults (`Frosted`, `100% / 57% / 70% / 35%`), and 10 bundled static SIL OFL 1.1 TTFs (`Geist Sans`, `Space Grotesk`, `Geist Mono`).
2. **Real-Time Dual-Texture Optical Shaders:** Faithful port of `shaders/starx-liquid-v3.frag.glsl` (`sdRoundBox`, clamped `smin` satellite droplet, `sqrt(1-(1-t)^2)` dome height bevel, Snell `IOR 1.50` 3-tap RGB dispersion, Schlick Fresnel, pointer specular, bounded stylized caustic bounce) to Desktop **Skia SKSL (`RuntimeEffect`)** and Android **AGSL (`RuntimeShader`, API 33+)**, plus neutral Obsidian / cool studio Porcelain backdrop (removing cyan-green Light wash).
3. **5-Way Optical Compare Lab (`StarXDesignLabScreen`):** Live `Solid` | `Blur-Only` | `V2 Approx` | `V3 Crystal` | `V3 Frost` comparison over an animated striped/checker/data/text scene with sliders for `Transparency`, `Thickness`, `Refraction`, `Reflection`, `Droplet Merge ↔ Separate`, `Pointer Deformation`, and `Animate Merge`.
4. **Crystal Prism AI Core (`StarXSculptedAssets`):** Add `PRISM` faceted diamond-crystal form as default, `STATE_COLORS_LIGHT` contrast-safe palette, static-readable state rings (amber dashed `Awaiting approval`, ice-violet `Speaking`, diagonal slash `Interrupted`), plus `StarXHealthGauge(score)`.
5. **Split Crystal Horizon Dock (`StarXAdaptiveShell`):** Upgrade Desktop bottom dock to physically separated twin Crystal capsules (`Home / Inbox / CRM / Calendar` | detached `58dp` circular `PRISM` Core bridge | `Workforce / Analytics / Settings | All Modules`) with hover magnification wave, tooltip pill, active underline pip, and top-edge / `Alt+Shift+T` `win-reveal` Crystal capsule. Keep Compact Android 5-slot floating pill dock with safe-area padding.
6. **Flagship Spatial Intelligence Bento Home (`StarXPrimaryScreens`):** Desktop 12-column Bento (Row 1 `4/5/3`: Hero Greeting + live 3-channel strip / Reconciled `€48,920` chart with `Table` toggle / Radial `Business Health 88` gauge; Row 2 `5/4/3`: Decision Centre `Approve|Inspect` & `Review|Reject` / AI Workforce / Operational Pulse + `Predictive Forecast · Not enabled`; Row 3 `5/4/3`: Priority Conversations / Reconciled `Dec 24–28` Schedule / Quick Metrics `142/28/4` + `Customize`). Compact phone priority-first stacked layout.
7. **Fixture Reconciliation & Defect Closure:** Reconcile `StarXVisualFixture` revenue daily sum (`€48,920` = `4800+6100+5400+7900+8600+7400+8720`), `Dec 24–28` schedule dates, dynamic AI Workforce counts (`1 active · 1 waiting · 1 paused`), human-language auth copy (remove `31^8` / `PKCE S256` / `zero embedded WebViews` jargon), and remove the `"Fantastical"` code comment.
8. **Apple Source-Ready Parity:** Keep `mobile/design-system/src/iosMain/...` and `mobile/apple/` honestly annotated as `Source-ready only — no macOS host`.
9. **Native Capture & Independent Audit:** Capture actual Windows desktop (`ImageComposeScene` + live AWT/Skiko GPU window + motion) and Android `Pixel_10_Pro_XL` AVD emulator screenshots & MP4 recordings; generate `Approved V3 reference → Actual native` side-by-side comparisons; run independent `gsd-ui-auditor`; fix Critical/High defects; package `C:\Users\taras\Downloads\starx-flow-phase7-v3-native-visual-pilot.zip`.

**STOP GATE:** Pause after packaging `starx-flow-phase7-v3-native-visual-pilot.zip` and await explicit owner approval before Stage 2.

## Stage 2 — Full 21-Module & 13-Device Rollout *(Deferred until Pilot Approval)*
Apply V3 tokens, typography, surfaces, and navigation across all remaining business modules (Inbox, CRM, Calendar, Orders/Creem, Tasks, Workforce, Mission Control DAG, Autopilot, SXIE, Knowledge, Intelligence 6 modes, Automation, Connect, Analytics, Notifications, Settings, Personalization Studio, Auth, Pairing, Onboarding, 14-state matrix, Wear OS, Android TV). Package `starx-flow-phase7-v3-native-full-design-gate.zip` (**STOP gate**).

## Stage 3 — Engineering Optimization & Final Acceptance *(Deferred)*
Performance/GPU profiling, frame-budget hardening, power/thermal step-down validation, TalkBack/Narrator/NVDA/`200%` font scale/D-Pad/hinge QA, security regression, signed local packaging, final independent audit targeting `9.7/10`, and `starx-flow-phase7-final-acceptance.zip`.
