# StarX Liquid V2 — Native Implementation Handoff (Post-Approval Only)

> **STOP GATE:** **DO NOT** begin native edits under `mobile/` until the owner explicitly approves **D-V2-01 through D-V2-12** in `STARX_LIQUID_V2_DESIGN_DECISIONS.md`.

**Starting Native Baseline:** `f99e8568ecdf91be623ae3fcf911ef44626d0721` (`feat/phase-7-native-kmp`)
**Pre-Liquid Rollback:** `8df029e31315385f9b5b3bba551f87977390b881`
**Source of Truth Tokens:** `docs/phase-7/liquid-v2/STARX_LIQUID_V2_DESIGN_TOKENS.json`

## Ordered Implementation Waves (After Owner Sign-Off)

### Wave 1 — Design-System Tokens, Typography & Asset Foundations (`mobile/design-system/`)
1. Update `StarXTheme` / palette tokens to V2 exact values: Obsidian `#090A0D` / `#101217`, neutral Porcelain `#F2F3F6` / `#FFFFFF` (**remove V5 blue-green background wash**), Void `#000000`, `inkMuted` `#8490A2` (dark) / `#5B6575` (light), Ocean cyan `#22D3EE` / `#0E7490`.
2. Calm display weights in `StarXTypography.kt` (`Space Grotesk 500/400` instead of `600/700` slams); replace any literal `→`, `↗`, `—`, `□`, `×` text glyphs with Compose `ImageVector` icons.
3. Replace V5 golden-orb rendering inside `StarXIntelligenceCore.kt` with **Crystal Prism** + 4 sibling forms (`Harmonic Lattice`, `Harmonic Field`, `Aperture Mark`, `Agent Polyhedron`) and all **10 distinct static observable states** (incl. ice-violet `Speaking`, diagonal `Interrupted`, emerald-core + amber-dashed-ring `Awaiting approval`).
4. Refine `StarXSculptedAssets.kt` to 17 freeform optical silhouettes (zero uniform squircle boxes; distinct `Autopilot` compass vs 4-point brand star; stronger `Active / Selected` halo).
5. Rebuild **Split Crystal Horizon Dock** (`F1`) as **two physically separated glass capsules flanking the elevated center Prism bridge**, with `F2` Vertical Edge Dock toggle and `Shift+A` text-input focus guard.

### Wave 2 — Flagship Screens & All 19 Module Layouts (`mobile/app-ui/`)
6. Implement **A1/B1** Desktop Home (`Command Stream + Open Horizon`, `Mon–Sun` aligned Y-axis ticks + `Table` toggle), **C1** Priority-First Mobile (`Review | Reject` parity), and **Medium `700×900`** (2-column wrapped approvals + bottom Brief & Conversations band).
7. Upgrade **D1** StarX Intelligence Studio (3-pane cited draft + observable step rail + honest `"Not enabled"` boundaries), **E1** Workforce Routing Map using **`onGloballyPositioned` measured anchor ports** (no hardcoded offsets!) + `E2` accessible Directory Table toggle, **Automation** DAG, **Connect** MCP hub (`● Live / Verified / Active` pills).
8. Apply distinct grammar across **Inbox**, **CRM** (color-ramped scores), **Calendar** (chronological Day-Chip Agenda), **Tasks** (Priority Action Queue), **Orders** (Creem sole MoR, right-aligned money, status dots), **Analytics** (`7d/30d/90d` + `Table` toggle + `"Predictive ML forecast · Not enabled"`), **Settings Glass Lab** (all 8 optical/motion prefs + 5 accent swatches + live preview), **Auth Step 1 & Step 2 OTP** (human-language copy, zero protocol jargon!), and **System States**.
9. Fix the **6 minor Pass 2 carry-forward nits**: Noah Berg calendar week placement, Wear `"Open Phone to approve or dismiss"` copy, tight citation pill padding (`1px 4px`), delete HTML comment, `10px` minimum micro-text floor, verify remaining 5 Light-mode module renders.

### Wave 3 — Real Native Optical Shaders, Platform Targets & Deferred Verification
10. Upgrade `StarXLiquidShader.kt` / `StarXGlassEngine.{desktop,android}.kt` + Apple SwiftUI `Material` alignment for genuine SDF refraction (`57%` thickness / `70%` refraction / `0.6px` dispersion) with backdrop pass caching and solid reduced-transparency fallback (Android API 26–32, Linux Wayland/X11 CSD).
11. Bind all continuous animations strictly to lifecycle/visibility/occlusion observers + `ANIMATOR_DURATION_SCALE = 0` / `Reduce Motion`.
12. Complete **TV** (`Overview | Approvals | Fleet` D-Pad focus tabs, 5% overscan, `2px/5m` OLED drift) and **Wear OS / Apple Watch** (`Medium risk` + `Hold to review` guard, rotary/crown insets).
13. **Resume deferred V5/Phase 7 engineering checks:** Clean AC-powered 3× GPU benchmarks, Android `Pixel_10_Pro_XL` runtime recovery, TV & Wear AVD screenshots, native motion recordings, full-shell `2.0x` Dynamic Type + TalkBack/VoiceOver/Narrator audits, `:shared:desktopTest`, `npm run scan:secrets`, `PROD_GATE`, and final independent native-runtime `gsd-ui-auditor` + `security-auditor` sign-off (`9.7/10` target).
