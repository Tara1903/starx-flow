# StarX Liquid vNext — Design System Architecture

**Date:** 2026-12-26 | **Module Topology:** Preserve existing KMP multi-module boundaries (zero architectural rewrite).

```
mobile/
  shared/          (UNCHANGED core: Ktor, Room KMP 2.7.2, DataStore 1.1.7, Koin, Auth, Sync, Billing)
  design-system/   (UPGRADE: StarX Liquid vNext tokens, 8 appearance modes, fonts, Lucide + layered icons,
                    motion physics, volumetric optical engine w/ Haze/Kyant benchmark comparison, core primitives)
  app-ui/          (REDESIGN: Three-layer adaptive shell, floating dock, App Launcher, Ctrl+K Command Palette,
                    Ask StarX companion orb, customizable asymmetric Bento home, 16 module-specific screens)
  desktopApp/      (UPGRADE Tier B: Immersive undecorated window, top-edge auto-reveal toolbar, Win32 Snap/
                    resize/drag/tray/multi-window/monitor memory, PROD default gate preserved)
  composeApp/      (UPGRADE Tier B: Edge-to-edge safe insets, foldable hinge posture, predictive back, haptics)
  tvApp/           (UPGRADE: Read-only 10-foot Mission Control, D-pad focus, burn-in mitigation, QR pairing)
  wearApp/         (UPGRADE: Glanceable round/square companion, rotary scroll, haptics, phone handoff)
  apple/           (UPDATE source-only: SwiftUI tokens/views aligned to vNext; Xcode compile deferred)
```

## 1. Three-Layer Compositing Architecture
1. **Layer 1 — Environment (`StarXEnvironmentLayer`):** Renders calm neutral canvas (`#0D1016` dark / `#EEF3F8` light / `#000000` OLED) + optional restrained radial depth or curated/custom wallpaper with mandatory contrast scrim. Recorded **once** into a bounded backdrop surface (`GraphicsLayer` on Android, cached `SkImage`/`SkShader` on Desktop). Never captures OS screen or cross-tenant views.
2. **Layer 2 — Content (`StarXContentLayer`):** Editorial typography, inline open KPI strip, asymmetric Bento grid (`Soft` neutral panels or borderless sections), readable solid tables/threads/forms (`Solid`). **Zero unnecessary stacked glass borders.**
3. **Layer 3 — Interaction (`StarXInteractionLayer`):** Strictly **selective** volumetric optical glass (max **2** concurrent focal optical layers by default: e.g., floating Dock + active Overlay/Toolbar/Companion). Foreground glyphs always composite **after** optical distortion in a separate layer so text stays 100% razor sharp.

## 2. Deterministic Appearance Precedence
1. OS / User Accessibility override (`High Contrast`, `Reduced Transparency`, `Reduced Motion`) — **always wins.**
2. Per-workspace theme override (if enabled & authorized for current `organizationId`).
3. Global user-selected mode (`Light`, `Dark`, `True OLED`, `Custom`).
4. `Scheduled` local time resolution or `System` OS setting.

## 3. State & Persistence Integration
- Theme mode, density, accent, dock edge, pinned module order, glass intensity (`0..100`), motion intensity (`0..100`), quality profile (`Economy/Balanced/High/Ultra/Custom`), and desktop window geometry stored in **DataStore (`StarXPreferencesStore`)**, scoped cleanly so logout purges tenant data while keeping non-PII device ergonomics if desired (or resetting per-workspace keys!).
- **Zero WebView / HTML embedding** anywhere in production or debug builds.
