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
- **Desktop Windows (CPU `ImageComposeScene`):** All 21 modules (Home Dark/Light/OLED/HC Dark/HC Light, `1920×1080`, `1440×900`, `1280×720`, `1024×768` + revealed toolbar, `840×900`, `673×841` portrait, `840×700` synthetic hinge-split, `460×820`, `390×844`, `1.3×`/`1.5×` font scale, Inbox, CRM Kanban/Table, Calendar, Orders, Billing Creem 5-channel, Tasks, Workforce Topology & Directory, Autopilot L1–L5 & Security, Intelligence Studio + Injection, Knowledge Studio + Tabs/Diff, SXIE Live Execution, Automation Flow, Connect Meta + MCP, Analytics reconciled `7d`/`30d`, Notifications triage, Settings Channels & Meta, Personalization Studio, 3-step Onboarding, Device Pairing, Auth, 14 Interaction States, 5-Way Optics Lab Dark/Light).
- **Desktop Windows Live `DIRECT3D` GPU:** Clean `(0,0)` `1280×720` stills + smooth interaction MP4 (zero OS toasts or taskbar thumbnails).
- **Android `Pixel_10_Pro_XL` AVD API 36 (`-no-window -no-snapshot-load -gpu swiftshader_indirect`):** Native phone Dark/Light/Scrolled/Approval/Inbox/CRM/Workforce/Knowledge/Playground/Connect/Billing/Onboarding + `wm size`/`density` compact/tablet/foldable simulations + zero-splash interaction MP4.
- **Wear OS & Android TV:** Fresh `:wearApp` & `:tvApp` debug APKs built; 10-ft TV monitoring & Wear companion screenshots rendered via native preview/desktop-mirror or AVD clearly labeled by renderer.
- **Apple (#4, #5, #7, #11, #13):** Source-level alignment audit only — zero claims of Xcode compile, Metal shaders, or runtime tests.

## Acceptance Rubric (Equal-Weight 10-Dimension Independent Audit, Zero Inflation)
Ten equally weighted dimensions (10% each):
1. Complete 21-Module Rollout & Discoverability
2. Visual Craft, Hierarchy & StarX Originality
3. Real-Content Optical Materiality & Liquid Glass
4. 13-Device Adaptation & Breakpoints
5. Accessibility, Scaling & High Contrast
6. AI-Native Experience & Core Coherence
7. Meta Release & Commercial Honesty
8. Backend, Offline & Security Honesty
9. Interaction States, Edge Cases & Polish
10. Stage 2 Readiness vs V3.1 Baseline

Target `9.7 / 10.0`; honest independent `gsd-ui-auditor` scoring, never `10/10`.
