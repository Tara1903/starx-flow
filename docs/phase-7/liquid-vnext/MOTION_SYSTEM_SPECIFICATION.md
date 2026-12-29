# StarX Liquid vNext — Motion System Specification

**Date:** 2026-12-26 | **Owner Motion Params (Normalized):** Speed `65%`, Elasticity `25%`, Spatial Depth `75%`, Liquid Morph `85%`, Strategy `Adaptive`, Environment `Reactive`, Refresh `Native when sustainable`.

## 1. Physics & Spring Calibration
All springs are **interruptible and velocity-preserving** (`animateTo` / `SpringSpec` with initial velocity forwarded — never snapping mid-gesture to restart from `0`).

| Preset Token | Stiffness (`k`) | Damping Ratio (`ζ`) | Approx Settle | Use |
|---|---:|---:|---:|---|
| `StarXMotion.Micro` | `520f` | `0.90f` | `60–100ms` | Press scale, checkbox, icon detent |
| `StarXMotion.Hover` | `380f` | `0.92f` | `90–140ms` | Card lift (`<=1.025x`), row focus |
| `StarXMotion.Selection` | `320f` | `0.86f` | `120–200ms` | Dock active pill slide + SDF morph |
| `StarXMotion.Menu` | `290f` | `0.85f` | `160–240ms` | Popovers, context menus, toolbar reveal |
| `StarXMotion.Sheet` | `240f` | `0.84f` | `240–360ms` | Command palette, App Launcher, Inbox inspector |
| `StarXMotion.Module` | `220f` | `0.86f` | `260–420ms` | Shared-origin module open / Bento reflow |
| `StarXMotion.Workspace` | `160f` | `0.92f` | `350–650ms` | Workspace switch, cold-entry settle (`<=700ms`) |
| `StarXMotion.Chart` | `260f` | `0.94f` | `150–300ms` | Period toggle (`7d`/`30d`), curve interpolation |

- **Speed scaler:** `effectiveStiffness = baseStiffness * lerp(0.55f, 1.55f, userMotionSpeed)` (default `0.65` → calm crisp pace, never sluggish or frantic).
- **Elasticity scaler:** `dampingRatio = lerp(1.00f, 0.80f, userElasticity)` (default `0.25` → **`ζ ≈ 0.95`**, almost critically damped — refined Apple-grade settle with barely perceptible organic give, zero cartoon bounce!).
- **Topbar Reveal Timing:** `100ms` dwell delay on `10dp` top-edge hover, `350ms` hide delay after pointer exits; **never hides while keyboard focus or open menu resides inside it.**

## 2. Core Choreography
- **Dock Magnification:** Gaussian falloff centered on pointer X, capped strictly at **`1.0 → 1.12`**. Disabled automatically on touch scroll, keyboard typing, Economy tier, TV, and Reduced Motion.
- **Shared-Origin Module Launch:** Clicking a dock/launcher icon scales & morphs from its icon center rect (`morph = 0.85`) into the active surface bounds; `Esc` / Back reverses velocity-preservingly back into the icon.
- **Liquid Morph & Merge:** SDF `smin` bridge interpolates dock indicator pill and quick-action splits without teleporting frames.
- **Ambient `Ask StarX` Orb:** Slow resting breathing cycle (low-power shader uniform `<=15 fps` throttled when idle, **completely paused** when window is unfocused/minimized/hidden/battery-saver!). Active streaming/thinking shifts smoothly to directional wave phase.
- **Drag/Resize Bento Physics:** Live ghost slot outline snaps to 12-column grid with soft tilt (`<=2°`) and undo toast on drop.
- **Zero Artificial Delay:** Never insert fake splash timers or artificial shimmer delays; first useful frame target `<=2000ms` cold / `<=1000ms` warm.

## 3. Accessibility, Battery & TV/Watch Overrides
- **`Reduced Motion` ON:** Replaces all scale/parallax/morph/spring travel with **`<=120ms` crisp opacity crossfades**; locks magnification to `1.0x`, parallax to `0dp`, ambient orb breathing to static.
- **`Battery Saver` / Unfocused Window:** Stops continuous decorative frames completely (strictly event-driven rendering so idle CPU/GPU = ~0%).
- **TV (10-foot):** Focus scale `<=1.03x` + crisp border highlight (`120ms`); zero parallax.
- **Watch (Wear OS):** Subtle rotary detent haptic + `120–180ms` fade/slide; minimal GPU draw.
- **Performance Guardrail:** Motion parameters run inside `Modifier.graphicsLayer {}` / draw phase so animations trigger **`0` unnecessary recompositions** (preserving `v7-final`'s `0` sweep recompositions standard).
