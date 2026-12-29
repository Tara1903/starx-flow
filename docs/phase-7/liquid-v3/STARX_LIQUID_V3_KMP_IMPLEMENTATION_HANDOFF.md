# StarX Liquid V3 — Native KMP Implementation Handoff

**STOP GATE:** Do **NOT** begin `mobile/` implementation until the owner explicitly approves **StarX Liquid V3 (`D-V3-01`–`D-V3-12`)**.

## 1. Frozen Native Baseline
- Worktree: `C:\Web Apps\starx-flow-phase7` (branch `feat/phase-7-native-kmp`)
- Unmodified `mobile/` checkpoint: **`f99e8568ecdf91be623ae3fcf911ef44626d0721`**
- Pre-Liquid rollback: `8df029e31315385f9b5b3bba551f87977390b881`

## 2. Shader & Token Porting Map
| V3 Design Gate Asset | Compose / Platform Target | Key Engineering Requirement |
|---|---|---|
| `STARX_LIQUID_V3_DESIGN_TOKENS.json` | `:app-ui` `StarXTheme` / `StarXColors` / `StarXMotion` | Enforce locked semantic colors & HC accent blocking |
| `shaders/starx-liquid-v3.frag.glsl` | Android `AGSL RuntimeShader` (`API 33+`), Desktop Skia `RuntimeEffect` (`SKSL`), iOS Metal/SwiftUI (`source-ready`) | Dual-texture sharp + cached Gaussian backdrop; automatic `rt-dark`/`rt-light` fallback on API `<33`, low-power, or thermal throttling (`<16.6ms` 60Hz / `<8.3ms` 120Hz) |
| `starx-v3-shell.js` | Single shared `StarXAppShell` composable | Unified topbar, `sync-chip`, bell, `SplitCrystalDock`, `All Modules` grid, configurable Bottom/Left/Right dock |
| `starx-v3-assets.js` | Compose `ImageVector` + Android VectorDrawable + SF Symbols | Zero missing Unicode arrows; `gradientUnits="userSpaceOnUse"` preserved on volumetric launcher icons; Light/Dark/Mono/HC |
| `linkWires()` | `onGloballyPositioned` measured `LayoutCoordinates` | Dynamic `L→R`, `R→L`, and `T→B` anchors so Bezier DAGs stay exact under resizing and `200%` Dynamic Type |
| `dev-tv` / `dev-wear` | `:tvApp` Leanback D-Pad + `:wearApp` Wear OS Compose | TV `5%` overscan + `2px/5m` OLED drift + `20sp` chart ticks; Watch `Hold to review` + `"Open Phone to approve"` |
| `shell-immersive` | Desktop Win32 JNA `WM_NCHITTEST` + Wayland CSD fallback | Win11 Snap Zones, per-monitor saved dock/inspector state, `Alt+Shift+T` reveal, `Esc` exits fullscreen |

## 3. Mandatory Post-Implementation Verification Gates
1. Replay full live backend/Room KMP bindings (zero sample data drift; Creem sole MoR; server-gated Tier C flags).
2. Run hardware/AVD frame-time benchmarks (`60Hz` / `120Hz` + idle CPU/GPU drop under Reduced Motion & occlusion).
3. Run TalkBack, NVDA, Windows Narrator, `200%` Font Scale wrapping, D-Pad focus graph, and Foldable `FoldingFeature` hinge tests.
4. Preserve Apple **`Source-ready only`** status until validated on a real macOS/Xcode host.
