# StarX Flow Phase 7 Stage 2 — Test & Acceptance Plan

## Automated Tests & Builds (One Heavy Workload at a Time)
- `:shared:desktopTest` / `:shared:testDebugUnitTest` (OTP, PKCE, auth refresh, offline sync, API contracts, Realtime, isolation)
- `:design-system:desktopTest` / `:design-system:testDebugUnitTest` (all 6 accents × 5 palettes WCAG contrast, optical tier policy)
- `:desktopApp:compileKotlinDesktop`
- `:composeApp:assembleDebug`
- `:wearApp:assembleDebug`
- `:tvApp:assembleDebug`
- `npx tsx tests/test-meta-activation.ts` (reconciled Meta activation test, if Node/tsx present)

## Visual Evidence Matrix (Fresh from Stage 2 Checkpoint)
- **Desktop Windows (CPU `ImageComposeScene`):** All 21 modules (Home Dark/Light/OLED/HC Dark/HC Light, `1920×1080`, `1440×900`, `1280×720`, `1024×768` + revealed toolbar, `840×900`, `673×841`, `460×820`, `390×844`, `1.3×`/`1.5×` font scale, Inbox, CRM Kanban/Table, Calendar, Orders, Billing Creem 5-channel, Tasks, Workforce Topology & Directory, Autopilot L1–L5 & Security, Intelligence Studio 3-col + Injection, Knowledge Studio + Retrieval/Diff, SXIE Overview & Live Execution, Automation DAG, Connect Meta + MCP, Analytics reconciled, Notifications triage, Settings Channels & Meta, Personalization Studio, 3-step Onboarding, Device Pairing, Auth, 14 Interaction States, 5-Way Optics Lab Dark/Light).
- **Desktop Windows Live `DIRECT3D` GPU:** Clean `(0,0)` `1280×720` stills + smooth interaction MP4 (zero OS toasts or taskbar thumbnails).
- **Android `Pixel_10_Pro_XL` AVD API 36 (`-no-window -no-snapshot-load -gpu swiftshader_indirect`):** Native phone Dark/Light/Scrolled/Approval/Inbox/CRM/Workforce/Knowledge/Playground/Connect/Billing/Onboarding + `wm size`/`density` compact/tablet/foldable simulations + zero-splash interaction MP4.
- **Wear OS & Android TV:** Fresh `:wearApp` & `:tvApp` debug APKs built; 10-ft TV monitoring & Wear companion screenshots rendered via native preview/desktop-mirror or AVD clearly labeled by renderer.
- **Apple (#4, #5, #7, #11, #13):** Source-level alignment audit only — zero claims of Xcode compile, Metal shaders, or runtime tests.

## Acceptance Rubric (10-Dimension §22, Zero Inflation)
Originality `12%` · Volumetric `15%` · Product glass `12%` · Spatial `10%` · AI-native `12%` · Typography/assets `8%` · Nav/shell `8%` · Motion `10%` · Responsiveness `8%` · Accessibility `5%`. Target `9.7/10`; honest independent scoring, never `10/10`.
