# StarX Flow Phase 7 Stage 2 — Implementation Roadmap

| Milestone | Scope | Checkpoint Strategy |
|---|---|---|
| **S2-00** | Repo inspection, Meta `17f55cf5` selective reconciliation, 10 planning docs | Local commit after reconciliation + docs |
| **S2-01** | Shared design foundations (`StarXGlassEngine`, `StarXSculptedAssets`, `StarXNativeChart`, `StarXLiquidTokens`, icons bump `24→26dp` / `22→24dp`, 14-state showcase) | Unit tests green |
| **S2-02** | Shell & navigation (`StarXAdaptiveShell`, `StarXNavigationModel`, all 21 module shortcuts/aliases, dock polish, `1024×768` offset chrome, desktop PiP companion & Win32 snap/tray/geometry) | Compile check |
| **S2-03** | Core business modules (`Home`, `Inbox` + 24h Meta notice, `CRM` search/filter/sort/drawer, `Calendar`, `Orders` + `Billing` tab + 5-channel Single Platform, `Tasks` search/filter/sort) | Compile check |
| **S2-04** | AI & Intelligence modules (`Workforce` Topology + Directory + Config Inspector, `Autopilot` L1–L5 + readable copy + Policy matrix, `Intelligence Studio` Responsive Studio + safety tests, `Knowledge Studio` tabs + conflict diff + indexed vs dynamic banner, `SXIE` Live Execution) | Compile check |
| **S2-05** | Management modules (`Automation` Flow `Trigger → Channel → Action` + List + search, `Connect` Meta approved channels + separated Calendar/Creem cards + MCP gateway, `Analytics` reconciled `7d`/`30d` `W1–W4` + `13.4%` funnel + `171 threads`, `Notifications` filterable triage + mark read, `Settings` + `Channels & Meta` + `Personalization Studio` + 3-step `Onboarding` modal + `Device Pairing`) | Compile check |
| **S2-06** | Device adaptations (**Wear OS #12**, **Android TV #10** upgraded + preview mode, **Foldables #3** hinge-safe helper, **Apple #4/#5/#7/#11/#13** aligned source-ready SwiftUI) | `:wearApp:assembleDebug`, `:tvApp:assembleDebug`, `:composeApp:assembleDebug` |
| **S2-07** | Themes (8), states (14), accessibility (`1.3×`/`1.5×` phone `+12.4%` wrap fix, pure `#FFFFFF` HC Light, `OLED`, `RT`, `RM`) | `:design-system:desktopTest`, `:design-system:testDebugUnitTest` |
| **S2-08** | Regression tests (`:shared:desktopTest`, `:shared:testDebugUnitTest`, `:design-system:*Test`, Meta activation test where Node available) | Record exact outputs |
| **S2-09** | Fresh native evidence (Windows CPU full 21-module + themes + states + live `DIRECT3D` GPU MP4, Android AVD API 36 + Wear/TV renders + interaction MP4s, zero external taskbar/toast leaks) | Verify every PNG/MP4 directly |
| **S2-10** | Independent `gsd-ui-auditor` audit → remediate → recapture → re-audit → package `starx-flow-phase7-stage2-complete-native-rollout.zip` + SHA-256 → local commit → **STOP at Owner Gate** | Final Stage 2 SHA |
