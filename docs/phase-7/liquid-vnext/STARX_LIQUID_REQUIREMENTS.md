# StarX Liquid vNext — Requirements Specification

**Date:** 2026-12-26 | **Owner:** Tara Singh | **Branch:** `feat/phase-7-native-kmp` | **Status:** Planning complete (Stage C); awaiting Stage E owner approval before Stage F implementation.

## 1. Mission & Precedence
Transform the existing StarX Flow Kotlin Multiplatform application (`C:\Web Apps\starx-flow-phase7`) from its current sidebar-based dashboard shell (`v7-final`) into the approved **StarX Liquid vNext** AI-native Business Operating System across 13 device categories, without rewriting verified KMP architecture, backend contracts, security controls, Room KMP, DataStore, Ktor, Koin, or offline/realtime reliability.

**Document precedence:**
1. Owner-approved directives & `STARX_LIQUID_DESIGN_BLUEPRINT_VNEXT.md` (§1–§12).
2. `STARX_LIQUID_DESIGN_TOKENS.json` (semantic baseline, subject to runtime contrast verification).
3. Existing Phase 7 functional/security/API contracts (`docs/phase-7/03_FEATURE_API_COVERAGE_MATRIX.md`, `06_SECURITY_PRIVACY_AND_THREAT_MODEL.md`, `07_OFFLINE_SYNC_PROTOCOL.md`).
4. `STARX_LIQUID_CONCEPT.html` (visual composition/interaction study ONLY — never WebView/HTML in shipped code).

## 2. Locked Creative & Functional Parameters (25 Categories Consolidated)
- **Identity:** Apple-inspired optical sophistication + futuristic AI-native interaction + original StarX identity (zero proprietary Apple artwork, SF Pro, or SF Symbols on non-Apple targets).
- **Typography:** Bundled SIL OFL 1.1 **Geist Sans** (UI/controls/proportional metrics with `tnum` when aligned), **Space Grotesk** (restrained editorial headings/focal KPI), **Geist Mono** (code/trace IDs/technical logs only); native system fallback for Indic/Arabic/CJK; full dynamic font scaling.
- **Appearance (8 Modes):** Light (`#EEF3F8`/`#F8FAFC`), Dark (`#0D1016`/`#171C24`), System, True OLED (`#000000`/`#0D1016`), Custom, Scheduled, Per-workspace, High Contrast. Default brand seed: Emerald `#10B981`, Sky `#38BDF8`, Violet `#A78BFA` (optional accents; neutral canvases, zero green-tinted wash).
- **Three-Layer Visual Architecture:** Layer 1 Environment (calm personalized/reactive backdrop) → Layer 2 Content (editorial asymmetric Bento, borderless/soft neutral surfaces, solid data tables/threads) → Layer 3 Interaction (selective volumetric Liquid Glass dock, toolbar, command palette, menus, AI companion).
- **Volumetric Liquid Glass (Normalized Owner Parameters):** Transparency `100%` (high transmission w/ controllable frosting), Thickness `57%`, Refraction `70%`, Reflection `35%`, Curvature `adaptive`, Material `frosted`, Placement `selective`, Lighting `living`. All 13 optical effects (refraction, morph, Fresnel, subtle dispersion, surface tension, spatial depth, pointer/touch reaction, optical shadows, stylized caustics, opt-in parallax, merge/separate, adaptive tint, user intensity). **Max 2 concurrent focal optical layers by default.**
- **Immersive Desktop Shell (16 Capabilities):** Borderless immersive maximized/fullscreen default (zero classic Windows title bar); 10dp top-edge hover reveal (100ms delay, 350ms hide, `Alt+Shift+T` keyboard alternative, focus holds visible); OS-appropriate controls (right on Windows, left on macOS, DE-adaptive Linux); native snapping, resizing, dragging, multi-window, detachable panels, split workspace, PiP AI, remembered coords clamped to monitors, multi-monitor DPI, custom toolbars, named presets, always-on-top (opt-in), global shortcuts (opt-in), system tray, cross-window drag/drop, authorized layout sync.
- **Hybrid Intelligent Navigation (18 Capabilities):** Floating bottom-center Liquid Glass dock (52–64dp height, 7–9 pinned max, 1.0→1.12 magnification cap, configurable dock edge) + compact rail/drawer option + OS-style app launcher + `Ctrl/Cmd+K` universal command palette (max 640dp centered desktop / safe sheet mobile) + natural-language nav + folders, recents, history, live previews, badges, drag/drop reorder, keyboard alternatives, voice (capability-gated), per-workspace layout, cross-device pref sync.
- **Asymmetric Bento Dashboard (22 Capabilities):** 12-column desktop grid (`7/5` row 1: Revenue Pulse + Needs Your Attention; `5/4/3` row 2: AI Workforce + Unified Inbox + Today), customizable drag/drop & resize w/ snap/undo/reset, real-time data, role/industry templates, saved presets, chart expand, honest unavailable states for Tier C items (no fake metrics/forecasts/3D bar distortion).
- **StarX Intelligence (28 Capabilities):** Adaptive identity (orb / neural network / energy field / symbol), ambient floating companion (`Ask StarX`), multimodal (text/voice/files/images where backend exists), streaming, citations/evidence, confidence/uncertainty, pause/interrupt/redirect, human approvals, configurable autonomy, multi-agent views. Zero fabricated reasoning or unconfirmed execution claims.
- **Icons & Visual Assets (28 Capabilities):** Original layered rounded-square module icon family + Lucide ISC 18–20dp outline utility icons (`1.75–2dp` stroke); light/dark/mono/tinted/high-contrast variants; no emoji UI glyphs; keep authorized StarX brand emblem.
- **Motion (32 Capabilities):** Speed `65%`, Elasticity `25%`, Spatial Depth `75%`, Liquid Morph `85%`, mass `1`, damping `0.8–1.0`, interruptible velocity-preserving springs, native refresh when sustainable, pause when hidden/idle, honor reduced motion & user intensity `0–100%`.
- **13 Device Categories:** Full OS (9): Android phone/tablet/foldable, iPhone, iPad, Windows, macOS, Linux, Chromebook; Monitoring only (2): Android TV, Apple TV (no editing/financials/approvals); Companions (2): Wear OS, Apple Watch (eligible approvals & handoff only). Apple targets remain **source-ready only** until macOS/Xcode access exists.

## 3. Tiered Capability Gating (Preserves Zero-Spend & Honest-State Discipline)
- **Tier A (Visual & UX Redesign — existing backend contracts):** Tokens, 8 appearance modes, fonts, icons, 3-layer shell, volumetric glass upgrade, immersive desktop chrome, floating dock + launcher + palette, asymmetric Bento dashboard (existing APIs), module-by-module redesign, motion system, accessibility, responsive 6-breakpoint layouts.
- **Tier B (Native Platform Interop — local OS verification):** Win32 undecorated window snapping/caption/tray/multi-monitor/drag-drop, Android foldable hinge posture/predictive back/haptics/IME, Wear OS tiles/rotary, Android TV D-pad Mission Control/burn-in mitigation.
- **Tier C (Backend-Dependent — feature-flagged w/ honest unavailable state until API approved):** AI-generated UI/forms/layouts/wallpapers, predictive ML forecasts, historical timeline playback beyond retained series, realtime voice streaming, governed agent memory editor, cross-device layout sync endpoints, custom schema widget query builder.

## 4. Non-Negotiable Constraints
- `₹0` additional spend; zero prod mutations/merges/pushes/deploys.
- Active billing MoR: **Creem** (system browser only); **Polar permanently retired (`HTTP 410`)**.
- **8-character unambiguous alphanumeric OTP (`31^8`)** + PKCE S256 system browser; **zero embedded WebViews**.
- **Zero fake business data, fake AI reasoning, or fake runtime verification claims.**
- Stage E owner approval gate MUST pass before any Stage F native UI rewrite begins.
