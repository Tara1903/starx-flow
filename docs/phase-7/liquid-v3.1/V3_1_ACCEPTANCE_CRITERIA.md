# StarX Liquid V3.1 — Acceptance Criteria & Audit Rubric

**Target:** Evidence-supported **`9.7 / 10`** (never inflated, never `10 / 10`).  
**Independent Auditor:** Fresh `gsd-ui-auditor` evaluating actual V3.1 native pixels, recordings, and code against the exact **10-dimension §18 rubric**:

| Design Dimension | Weight | Concrete V3.1 Pass Evidence |
|---|---:|---|
| Originality and StarX identity | 12% | Recognizable StarX open-canvas spatial OS, unified sculptural `PRISM` core across Auth/Home/Dock/Studio, Split Crystal Horizon Dock — zero macOS/iOS cloning or SaaS template feel. |
| Volumetric material quality | 15% | Soft frosted glass without glossy plastic/metallic glare or heavy dark rims in both Dark and Light; Snell `IOR 1.50` dispersion, Gaussian frost, and meniscus merge verified in Optics Lab & chrome. |
| Actual product glass integration | 12% | **Real rendered dashboard content** visibly refracted & softly blurred behind Command Palette, Dock, Launcher, and Reveal Toolbar (verified over real UI cards/charts, not blank gradients!). |
| Spatial composition and hierarchy | 10% | Open-canvas Hero narrative, clear visual rhythm (zero 9-box SaaS grid), `1280×720` AND `1440×900` show complete content above dock without mid-card slicing. |
| AI-native experience | 12% | Cohesive native pilot views for AI Workforce, Knowledge Studio, Live Execution/Observability, Agent Playground (with Prompt Injection presets), and Security & Policy — honestly tagged per §9 backend table. |
| Typography and visual assets | 8% | Crisp static OFL weights (`Geist Sans`, `Space Grotesk`, `Geist Mono`), `tnum` metrics, unified sculpted monochrome dock icons, zero mixed icon packs. |
| Navigation and desktop shell | 8% | Refined Split Dock with sliding emerald pill, tooltips, immersive `Alt+Shift+T` / top-edge reveal pill, windowed/maximized/fullscreen indicator, intelligent Command Palette. |
| Motion and interactivity | 10% | Fresh 15–20s Android `screenrecord` MP4 + smooth multi-scene Windows live recording demonstrating startup, reveal, dock, interactions, glass refraction, merge, 11 AI states, palette, theme switch, responsive reflow & reduced motion. |
| Responsiveness | 8% | Unclipped Windows `1920×1080`, `1440×900`, `1280×720`, `1024×768`, compact resize; Android Pixel AVD, compact phone, tablet & foldable `wm size` captures; dynamic font scaling (`1.3×`/`1.5×`). |
| Visual accessibility | 5% | Programmatic AA contrast tests passing, OLED & High Contrast, Reduced Transparency & Reduced Motion, **zero truncated sensitive approval text** + full Approval Detail Sheet, correct Android Dark/Light system bars. |

## Hard Gates (Non-Negotiable)
1. Zero Critical visual/material defects (`A-01`–`A-04`) open after final re-audit.
2. Zero truncated sensitive approval titles/descriptions on mobile or desktop.
3. Zero stale evidence reused from V3 pilot (every PNG & MP4 freshly regenerated after V3.1 build).
4. Zero fake backend claims or Apple runtime fabrication.
5. Exact 13-device categorization (§15) intact.
6. All unit tests (`:design-system:desktopTest`, `:design-system:testDebugUnitTest`), `:desktopApp:compileKotlinDesktop`, and `:composeApp:assembleDebug` green.
7. Package ZIP built, SHA-256 verified, and local commit created — **STOP at Owner Final Gate**.
