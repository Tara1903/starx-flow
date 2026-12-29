# StarX Liquid V2 — Motion Choreography Specification (All 20 Patterns)

**Status:** Design Approval Gate (`awaiting-owner-approval`) | **Updated:** 2026-12-27
**Owner Preferences (Preserved):** Motion speed **`65%`** · Elasticity **`25%`** (crisp, restrained overshoot) · Spatial depth **`75%`** · Liquid morph **`85%`**
**Curves:** `--ease-spring: cubic-bezier(0.22, 1, 0.36, 1)` (damped spring approx `stiffness: 340, damping: 32`) · `--ease-liquid: cubic-bezier(0.16, 1, 0.3, 1)` (`stiffness: 260, damping: 28`).
**Recorded Motion Evidence:** `motion/starx-liquid-v2-motion.webm`, `.mp4`, `.gif` (`Interactive design prototype — NOT native app`).

## Complete 20-Pattern Choreography Matrix
| # | Pattern | Trigger | Initial -> Final | Origin & Direction | Duration & Spring | Interruption | Reverse | Reduced Motion |
|---|---|---|---|---|---|---|---|---|
| **1** | Top-Edge Window Reveal | Pointer top `8px` dwell / `Alt+Shift+T` / touch swipe | `translateY(-56px), α=0` -> `translateY(0), α=1` | Top center, downward (`0px` layout reflow) | `260ms`, `--ease-spring` | Mid-flight snaps smoothly to new target | Slide up `220ms` | Instant opacity fade `120ms` |
| **2** | Dock Hover Magnification Wave | Pointer hover / focus along Split Crystal Dock | `scale(1.0), y=0` -> `scale(1.18–1.24), y=-10px` (neighbors `1.08, y=-4px`) | Bottom anchor, upward | `200–280ms`, `--ease-spring` | Tracks live pointer index immediately | Settles back `180ms` | Scale locked `1.0`; subtle background highlight |
| **3** | Dock Label Tooltip Pill | Hover / focus-visible dock item | `α=0, y=+4px` -> `α=1, y=0` | Above hovered icon | `150ms α / 180ms y`, `--ease-spring` | Cross-fades label text in place | Fade down `120ms` | Instant show/hide |
| **4** | Active Dock Pip Slide | Module route switch | `w=0, α=0` -> `w=12px, α=1` | Center of icon bottom edge | `220ms`, `--ease-spring` | Cancels previous target seamlessly | Contracts to `0` | Instant swap |
| **5** | Intelligence Bridge Pulse | Tap / click / hover on center Crystal Prism | `scale(1.0)` -> `scale(1.09), y=-3px` | Center dock bridge | `240ms`, `--ease-spring` | Opens sheet cleanly mid-hover | Returns `180ms` | Instant ring focus |
| **6** | Intelligence Core State Morph | Real backend/sim state change (10 states) | Previous geometry/palette -> target state ring & glow | Core centroid `(50,50)` | `440ms`, `--ease-liquid` | Transitions cleanly from current interpolated hue | Always bidirectional | Static color + distinct ring dash pattern |
| **7** | Intelligence Core Ambient Breath | Active listening / processing / idle alive | `scale(0.98), α=0.72` -> `scale(1.03), α=1.0` | Core centroid | `4200ms` infinite ease-in-out | Pauses cleanly when window hidden/minimized | Symmetric | Static calm frame (`α=1`) |
| **8** | Core Rim Rotation | `processing`, `executing`, `collaborating` only | `0°` -> `360°` (inner reverse) | Core centroid | `18–26s` linear continuous | Halts smoothly on `interrupted`/`completed` | N/A | Static dashed ring |
| **9** | Decision Card Approve Transition | Click/tap `Approve` | Left rail accent, pending copy -> `ok` rail, `y=-4px` lift + check badge | Card left rail & top edge | `340–400ms`, `--ease-spring` | Undo keeps state reversible | `Undo` reverts rail & copy | Instant state flip `100ms` |
| **10** | Frost Command Palette Expand | `Ctrl+K` / search pill click | `scale(0.92), y=+12px, α=0` -> `scale(1), y=0, α=1` | Viewport center | `320–420ms`, `--ease-liquid` | `Esc` immediately reverses mid-flight | Shrink `220ms` | `120ms` opacity fade |
| **11** | Categorized App Launcher Open | `Shift+A` / `Apps` grid button | `scale(0.94), α=0` -> `scale(1), α=1` | Bottom-right dock icon anchor | `340ms`, `--ease-liquid` | Outside tap / `Esc` reverses immediately | Scale down `220ms` | Instant fade |
| **12** | Mobile Bottom Sheet Drag | Swipe up / tap `Expand` | `y=100%` -> detent (`50%` or `92%`) | Bottom safe edge upward | `340ms`, `--ease-liquid` | Velocity-aware gesture cancellation | Swipe down dismisses | Slide-free fade swap |
| **13** | Inspector Side Drawer Slide | Select thread / agent / CRM row | `x=+28px, α=0` -> `x=0, α=1` | Right content edge leftward | `260ms`, `--ease-spring` | Re-targets instantly on rapid row switching | Slide out `190ms` | Instant content swap |
| **14** | Segmented Control Active Pill | Tap `7d / 30d / 90d` or `Map / Directory` | Active pill position -> target slot width | Horizontal within pill track | `220ms`, `--ease-spring` | Re-targets mid-slide | Bidirectional | Instant jump |
| **15** | Toggle Switch Thumb | Click / Space toggle | `x=0` -> `x=16px` + track accent fill | Left to right inside pill | `180ms`, `--ease-spring` | Instant reversal on double-tap | Right to left | Instant snap |
| **16** | Routing Flow Dash Pulse | Active Workforce / Automation edge | `stroke-dashoffset: 24 -> 0` | Inbound channel -> Router -> Agent | `1800ms` linear (paused if hidden) | Pauses on `interrupted` or Approval Gate | N/A | Static directional dashed line |
| **17** | Revenue Area Curve Reveal | Timeframe switch (`7d -> 30d`) | Old bezier path -> new curve path | Left to right path interpolation | `380ms`, `--ease-liquid` | Interrupts smoothly to latest data | Bidirectional | Instant redraw |
| **18** | Theme Luminance Cross-Fade | Toggle Obsidian Dark <-> Porcelain Light | Dark tokens -> Light tokens | Global canvas (simultaneous) | `240ms` ease-out | Instant flip on rapid repeat toggle | Bidirectional | Instant switch |
| **19** | Toast / Sync Pill Slide | Offline draft queued / sync complete | `y=+18px, α=0` -> `y=0, α=1` | Bottom-center above dock | `240ms`, `--ease-spring` | Swipe dismiss or new toast replaces | Fade down `180ms` | `120ms` fade |
| **20** | TV D-Pad Focus Ring Drift + Burn-In | TV remote arrows / 5m idle timer | Focus border `1.0` -> `1.03` scale + glow; whole layout drifts `2px/5m` | Focused tile center | `180ms` focus / `5m` drift | Immediate response to rapid D-Pad holds | Instant shrink on blur | Border thickens only (zero scale/drift animation) |

## Power & Idle Discipline (Design Contract for Future Native Implementation)
- Continuous loops (`#7`, `#8`, `#16`) **must suspend completely** when the window is minimized, occluded, backgrounded, or when `prefers-reduced-motion` / Battery Saver is active.
- Zero perpetual blur recalculation on static frames; Crystal refraction shader caches backdrop passes when content beneath is unchanged.
