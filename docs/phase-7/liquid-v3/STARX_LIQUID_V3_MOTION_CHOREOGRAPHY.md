# StarX Liquid V3 — Motion Choreography Specification

**Recordings (Under `motion/`):**
1. **`starx-liquid-v3-integrated-48s.{mp4,webm}`** — Complete 12-chapter choreography (`48s` timeline, `1280×720`, zero collisions).
2. **`starx-liquid-v3-optics-merge.{mp4,webm,gif}`** — Live real-time WebGL `smin` liquid droplet merge/separation + Snell refraction cycle (GIF optimized at `8 fps`, `560px`, `96` colors).
3. **`starx-liquid-v3-reduced-motion.{mp4,webm}`** — WCAG Reduced-Motion demo (`9.5s`, 4 chapters: instant skeleton, chart swap, command sheet, Porcelain Light swap with zero spring bounce).

## 1. Owner Motion Profile (Approved Baseline)
| Parameter | Default | Role in Choreography |
|---|---|---|
| **Speed** | `65%` | Crisp executive responsiveness without sluggish drag |
| **Elasticity** | `25%` | Subtle spring settle (`cubic-bezier(0.22, 1, 0.36, 1)`); zero cartoon wobble |
| **Spatial Depth** | `75%` | Layered parallax lift & depth scrim behind modal sheets |
| **Liquid Morph** | `85%` | Smooth `smin` meniscus transitions & dock magnification curve |

## 2. Duration Scale
- Micro interactions (press, toggle, pip expand): **`120ms`**
- Hover lift / tooltip: **`170ms`**
- Menu / reveal window pill (`win-reveal`): **`230ms`**
- Command Palette / modal Frost sheet: **`330ms`**
- Bento widget swap / liquid morph: **`440–480ms`**

## 3. Integrated 12-Chapter Timeline (`prototypes/motion-v3.html`)
1. `01 / 12` (`0.0s`): Startup & Skeleton Loading
2. `02 / 12` (`3.5s`): Skeleton → Reconciled `€48,920` Chart
3. `03 / 12` (`7.5s`): Top-Edge Window Controls Reveal (`— □ ×`)
4. `04 / 12` (`11.0s`): Split Dock Hover Magnification Wave
5. `05 / 12` (`17.0s`): Bento Widget Swap (`Decision ↔ Inspector`)
6. `06 / 12` (`21.0s`): Decision Approval Spring + Undo Toast *(updates subtitle to `"Paused by owner · reversible undo"`)*
7. `07 / 12` (`25.5s`): Streaming AI Response & Grounded Evidence
8. `08 / 12` (`31.0s`): Simulated Voice Waveform *(fixed-height `#w-ai` clears `#w-stream` cleanly!)*
9. `09 / 12` (`35.5s`): Frost Command Palette Expand (`Ctrl+K`)
10. `10 / 12` (`40.0s`): Theme Cross-Fade → Porcelain Light *(`€48,920` stays reconciled & constant!)*
11. `11 / 12` (`43.0s`): Predictive Back Edge-Swipe Scrim → Restore Dark
12. `12 / 12` (`45.8s`): Calm Restored State · Ready

## 4. Reduced Motion Rule
When `prefers-reduced-motion: reduce` (or `.rm` mode) is active, **all** CSS animations and transitions clamp to `0.01ms` / `0.001s`, dock magnification transforms are disabled, and Intelligence Core states communicate via crisp static rings/slashes instead of rotation.
