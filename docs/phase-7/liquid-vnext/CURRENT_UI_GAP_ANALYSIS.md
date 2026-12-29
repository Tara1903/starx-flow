# Current UI (`v7-final`) vs. StarX Liquid vNext — Gap Analysis

**Date:** 2026-12-26 | **Baseline Audited:** `docs/phase-7/evidence/v7-final/` (`38` PNGs, `gsd-ui-auditor` v6 `19/24`, `DIRECT3D` `16.64ms/60fps`), `docs/phase-7/evidence/android-emulator-v2/`, `docs/phase-7/evidence/concept-validation/` (`17` concept PNGs).

## 1. Executive Summary
The current `v7-final` app is **functionally, architecturally, and security-wise strong** (Room KMP 2.7.2, DataStore, DPAPI/Keystore, PKCE S256, `X-Device-ID` interceptor, 127 PG17 migrations, Creem billing, R8 `15.13 MB` APK / `10.84 MB` AAB, `3.62 MB` Wear, `3.63 MB` TV, `DIRECT3D` `60 fps` live shaders). However, **visually and structurally it still reads as a conventional boxed sidebar admin dashboard** — permanent emerald-tinted left sidebar + boxed top utility bar + 4 equal-size KPI tiles + stacked bordered cards.

## 2. Reusable Unchanged (Keep!)
- `mobile/shared/` (networking, auth, single-flight refresh, `X-Device-ID`, URL allowlist, Room KMP 2.7.2 + schema `3.json`, DataStore 1.1.7, Koin, repositories, offline sync, `OtpValidator`, `PkceAuthFlowCoordinator`, `DesktopPkceLoopbackListener`).
- `mobile/composeApp/` backend/Firebase/AppCheck/FCM/Keystore/updater plumbing & R8 config.
- `mobile/wearApp/` & `mobile/tvApp/` pairing/polling lifecycle, R8 shrinking (`3.62 MB` / `3.63 MB`), `jniLibs` excludes.
- `mobile/apple/` Swift source-ready pairing/Keychain/entitlements/privacy scaffolds (update views to vNext design tokens in Stage F).
- `StarXGlassEngine` core draw-phase caching architecture (`StarXPointerLightState`, `DesktopGlassShaderCache`, `AndroidOpticalTierPolicy`, zero-recomposition pointer sweeps).
- `docs/phase-7/FEATURE_LEVEL_ACCEPTANCE_MATRIX.md` & backend route contracts.

## 3. Category-by-Category Visual & Architectural Gap Matrix

| Area | Current `v7-final` | Target StarX Liquid vNext | Classification |
|---|---|---|---|
| **Canvas & Palette** | `#070A09` / `#0F1412` emerald-cast dark, permanent green tint wash on chrome | Neutral Graphite/Obsidian `#0D1016`/`#171C24` dark, Cool Frost `#EEF3F8`/`#F8FAFC` light, True OLED `#000000`, High Contrast + 8 modes total | **Visual redesign + Token overhaul** |
| **Typography** | System `FontFamily.SansSerif`, uniform weights | Bundled **Geist Sans** (UI/proportional metrics + `tnum`), **Space Grotesk** (display/focal KPI), **Geist Mono** (logs/IDs only), 3 density modes | **Resource + Token update** |
| **Desktop Window Chrome** | Standard OS Windows title bar (`Window(...)`) + permanent rounded top utility bar | Borderless immersive maximized/fullscreen default, **no classic title bar**, 10dp top-edge auto-reveal bar (48dp) + `Alt+Shift+T`, Win32 Snap/resize/drag/tray/multi-window | **Native platform interop (Tier B)** |
| **Primary Navigation** | Permanent 238dp left sidebar (or 74dp rail) with 17 monochrome Material icons | **Floating bottom-center Liquid Glass dock** (7–9 pinned layered original icons, 1.0→1.12 magnification) + OS **App Launcher** grid + compact rail option + `Ctrl+K` palette (640dp) + folders/reorder | **Shell redesign** |
| **Dashboard Home** | 4 equal KPI boxes + bar chart + channel bars + recent rows | **Editorial hero** (`Your business, in focus.` + 1-line live brief) + open inline stat strip + **asymmetric 12-col Bento** (`7/5` Revenue Pulse line/area + Needs Your Attention; `5/4/3` AI Workforce + Inbox + Today) + Customize/drag/resize/presets | **Major redesign** |
| **Optical Materials** | Rounded-rect SDF refraction + radial orbs; strong green tint; 1 preset | **3-layer separation**; neutral/personalized wallpaper scrim; owner params **100/57/70/35**; `Solid`, `Soft`, `Frosted Optical`, `Clear Optical`, `Sculpted Optical`, `Accessible`; stylized caustics, smooth SDF merge/separate on transitions, max 2 focal layers | **Shader upgrade + Haze/Kyant benchmark** |
| **AI Companion** | No persistent ambient AI companion | Floating **`Ask StarX`** sculpted volumetric orb + adaptive identity (orb/network/field/symbol) + unified command/assistant experience | **New UI component (Tier A UI + Tier C backend flags)** |
| **Charts** | Simple Canvas bar chart | Smooth multi-series area/line chart w/ comparison baseline, crosshair tooltips, period toggle (`7d`/`30d`), accessible data table (Vico `3.4.0` candidate) | **Upgrade** |
| **Icons** | `Icons.Default.*` flat monochrome Material icons | **Original layered rounded-square module icon family** (multi-hue restrained gradients) + **Lucide ISC outline utility icons** | **Asset + Vector authoring** |
| **Motion** | Basic `animateDpAsState` / `fadeIn` | Normalized physics (**speed 65%, elasticity 25%, depth 75%, morph 85%**), interruptible velocity-aware springs, dock magnification, shared-origin module transitions, drag physics, reduced-motion + battery scaling | **New motion token engine** |
| **Inbox** | 2-pane (`list` + `thread`), no inspector | **3-pane expanded** (`list` + `thread` + `customer context inspector`), AI draft chip, pinned IME-safe composer; compact list/detail | **Module redesign** |
| **CRM** | List + right detail panel | Switchable **Kanban pipeline** + clean table/list + timeline inspector, drag/drop w/ permitted API update & rollback | **Module redesign** |
| **Calendar** | KPI strip + flat event rows | Split **agenda timeline** + interactive **week/month overview**, timezone clarity, drag/reschedule where API permits | **Module redesign** |
| **Workforce / Autopilot / SXIE** | Separate plain card lists | Unified **Intelligence & Workforce** mission-control vibe w/ sculpted orb, agent activity emblems, execution timeline, honest risk/evidence drawers | **Module redesign** |
| **Analytics / Orders / Billing / Settings / etc.** | Bordered flat rows | Editorial typography, open tabular data tables, 8-mode appearance + glass/motion/density customization + existing Creem/GDPR/Device Pairing flows preserved | **Module redesign** |
| **TV (`tvApp`)** | Clean dark 4-KPI pairing screen (no chart yet) | Full **10-foot Mission Control** (`42–56sp` heading, 4 KPIs, `Revenue pulse` chart, `Workforce activity`, privacy-safe, D-pad focus <=1.03, rotation, burn-in mitigation; zero editing/approvals) | **TV redesign** |
| **Watch (`wearApp`)** | Basic pairing prompt | Glanceable **circular/square safe-area companion** (1 focal count + 2 actions: `Review on phone`, `Briefing`, `Calendar`, rotary, haptics, handoff) | **Watch redesign** |

## 4. Visual Weaknesses Found in the HTML Concept & Independent Critique (Must Improve in Native!)
*(Source: local Playwright capture + independent `gsd-ui-auditor` art-direction critique `5727fc2f` — HTML static concept ~`8.1/10`, current `v7-final` aesthetic shell ~`6.8/10`, optical shader engine itself is a major strength.)*
1. **Desktop dock overlaps live content & Inbox composer** (`Nora Sharma`, `Operations agent`, and `concept-inbox.png` reply bar bottom edge) — reserve `96dp` desktop / `88dp + IME` compact clearance; auto-retreat dock while composing.
2. **Top toolbar reveal collides with page header** (`concept-desktop-toolbar-reveal.png` drops directly over `StarX Flow` logo, Search, bell, and `TS` avatar) + lacks unobtrusive first-launch discovery hint — native transitions cleanly onto a dedicated safe scrim / pushes header down cleanly.
3. **`Ask StarX` pill breaches optical layer budget (3 concurrent layers)** + duplicates the Intelligence header button + heavy dark shadow on light theme — native **folds the sculpted orb into the dock** as a focal module seat (max 2 optical layers!), floating a detachable PiP orb only during active voice/agent runs.
4. **Broken `TS` avatar framing on every view** (`button.iconbox` wraps circular `.avatar` causing crescent artifact) — native renders a clean circular avatar.
5. **Missing fonts + crushed negative tracking** (`-0.065em` hero, `-0.061em` KPI, fallback to Segoe UI) — bundle licensed Geist Sans / Space Grotesk / Geist Mono and relax tracking to `-0.025em..-0.032em` display, `-0.02em` `tnum` KPIs.
6. **Dark-mode primary button energy & unexplained violet leakage** — `#040C08` on `#0E8F69` (`4.85:1` AA, visually muddy; `#FFFFFF` on `#0E8F69` fails at `4.08:1`!). Recommend `#067659`+`#FFFFFF` (`5.61:1`) or `#4ADEA5`+`#04110B` (`>9:1`). Re-hue `CRM`, `Knowledge`, and lavender-plum `Operations agent` to cool titanium/slate-teal/ocean; keep Sky/Violet strictly opt-in personalization.
7. **Stretched SVG charts (`preserveAspectRatio="none"`) & recycled curves** — TV axis labels smear horizontally; terminal dot clips right edge; missing `0` baseline/currency/legend. Native Canvas plots unscaled Compose labels w/ `>=16dp` right pad + distinct per-module charts.
8. **Sparse module concepts & unbalanced launcher** — `Settings` (~65% void), `Calendar` (~75% blank week), `CRM` (2 sparse cards/col), `Inbox` (missing channel/time/unread), `Command Palette` (flat list, no Search/Actions/Recents/hints), `App Launcher` (15 tiles = orphan row in 4-col → use 5×3 or grouped search).
9. **Form-factor preview bugs (Concept + `v7-final`):** Concept Phone/Tablet/Foldable docks fall below viewport fold & fake bezels; Concept TV has `...` menus, duplicate `€48,920`, tiny text; Concept Watch clips `Calendar` (3rd action > `1–2` max) in a rectangle instead of circular safe area. **Native `v7-final` bugs also caught:** Phone clips `Mon–Sun` labels above dock; Tablet has cramped 18-icon rail + clipped `Internal Note • 10:14`; Desktop clips `Lukas Weber` preview; oversized blue sync banner (replace with quiet header chip).
10. **CSS-only glass (`backdrop-filter: blur(22px)`)** lacks real SDF refraction, Fresnel, thickness, and dispersion — native KMP keeps and refines `StarXGlassEngine` SKSL/AGSL!

## 5. Backend-Dependent Gaps (Tier C — Honest Unavailable States Only)
Predictive ML forecasts, AI-generated UI/forms/layouts/backgrounds, realtime voice streaming, governed memory editor, cross-device layout/preset sync API, and custom widget SQL/schema builder **do not all have live backend endpoints** — gate behind explicit feature flags with honest unavailable/setup states (zero fabricated data!).
