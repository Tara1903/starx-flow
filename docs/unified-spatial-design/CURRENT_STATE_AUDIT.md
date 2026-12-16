# Current State Audit (`cfac205` Baseline)

## 1. Repository & Stack Verified
- **Root:** `C:\Web Apps\starx-flow` (`feat/unified-spatial-design-system` from `main` @ `cfac205`).
- **Web Stack:** Next.js `16.4.6` (`next build --webpack`), React `^19.0.1`, Tailwind CSS v4 (`@tailwindcss/postcss`), Three.js `^0.187.0`, `motion` `^12.23.24`, `lucide-react`, Supabase SSR + JS.
- **Mobile Stack:** Kotlin Multiplatform (`mobile/shared` + `mobile/composeApp`), Gradle `8.9`, JDK `17.0.20`, Compose Material 3.

## 2. Public Navigation Baseline Findings (`src/components/Navbar.tsx`)
- Uses genuine WebGL2 Snell-refraction glass (`OpticalScene`, `OpticalSurface`, `renderer.ts`, `domBackdrop.ts`, `shaders.ts`).
- **Gaps against Adaptive Optical Navigation 2.0:**
  - Desktop shows dropdown items with `ChevronDown` (`Product`, `Solutions`, `Resources`) and giant mega menus (`PRODUCT_MEGA_LEFT/MIDDLE`, `SOLUTIONS_OBJECTIVES`, `siteGroups`), violating `N03–N05`.
  - No dedicated `/company` parent hub linking `About`, `Security`, `Contact`, `Resources`, `Privacy`, `Terms`, and `Demo` cleanly (`src/app/company` missing).
  - Public mobile nav inside `Navbar.tsx` has only 4 buttons (`Home`, `Product`, `Pricing`, `Menu`); needs clean `Home`, `Product`, `Solutions`, `Pricing`, `More` 5-slot dock (`>=44×44px`) plus overlay yield and light/dark optical adaptability.

## 3. Authenticated Workspace Baseline Findings
- **Dark Theme Over-Tint:** `src/styles/liquid-emerald.css` sets `:root` canvas/surface/border tokens to `#010B06`, `#02110A`, `#071D13`, `#042515`, `#0C3A22`, `#0D4729`, and maps Tailwind `--color-zinc-*` and `--color-emerald-*` to these green surfaces.
- **Light Theme Missing:** `uiStore.ts` only toggles `html.dark` class without `html:not(.dark)` token overrides, and `layout.tsx` hardcodes `text-white` on `<body>` and `className="dark ..."` on `<html>` (risking flash & unreadable light-mode text).
- **Dashboard Architecture:** `DashboardLayout` + `DashboardSidebar` + `DashboardTopBar` + 19 lazy sections (`src/screens/dashboard/*`). Functional data bindings, stores, and API routes are mature and protected.
- **Console Primitives:** `GlassCard` includes 3D tilt/spotlight on hover (`hoverTilt`), and `consoleSurface.ts` + `ConsoleSidebar.tsx` reference hardcoded hex `#1c2420` / `#8e9992` in places.

## 4. KMP Mobile Baseline Findings
- `Color.kt` mirrors legacy green-tinted `LiquidEmerald` (`#010B06` ObsidianBlack, `#071D13` DeepEmerald, `#0D4729` DarkJade).
- `Theme.kt` supports `SYSTEM`, `DARK`, `LIGHT` modes via `StarXTheme` + `LocalStarXColors` across 11 Compose screens and shared `GlassSurface` components (`Components.kt`).
