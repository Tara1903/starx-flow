# StarX Liquid V3 — Original Icon & Visual Asset Guide

**Master Visual Boards:** `renders/g-assets-master-dark.png` & `renders/g-intelligence-5x10-matrix.png`

## 1. Asset Inventory (100% Original · Zero Emojis · Zero Copied Packs)
1. **StarX Brand Mark (`brandMark`):** 4-point hyperbolic optical star (`#4ADEA5` dark / `#067659` light). Strictly reserved for brand identity — never reused as Autopilot or Settings icon.
2. **17 Bespoke Freeform Module Icons (`ICON_DEFS`):** `Home`, `Inbox`, `CRM`, `Cal` (`Calendar`), `Orders`, `Tasks`, `Fleet` (`Workforce`), `Auto` (`Autopilot`), `SXIE`, `Docs` (`Knowledge`), `Intel` (`Intelligence`), `Flows` (`Automation`), `Link` (`Connect`), `Data` (`Analytics`), `Alerts`, `Prefs` (`Settings`), `Lab` (`Design Lab`). Each renders in **4 verified variants**: `color-dark`, `color-light` (Porcelain chip preview), `mono`, and `hc` (high-contrast white/black).
3. **6 Volumetric Layered App / Launcher Icons (`volumetricAppIcon`):** `StarX`, `Inbox`, `Intel`, `Fleet`, `Analytics`, `Settings`. Pass 2 fixed `gradientUnits="userSpaceOnUse"` on all three `<linearGradient>` defs and replaced `Math.random()` with deterministic IDs so bevel lighting and depth render cleanly across browsers and SVGs.
4. **5 AI Agent Hexagonal Avatars (`agentAvatar`):** `Clara` (Reception), `Atlas` (Follow-up), `Nova` (Billing), `Iris` (Research), `Router`. Theme-aware Light palette passes WCAG AA (`4.9:1–10.3:1` on `#FFFFFF`).
5. **5×10 Intelligence Core System (`intelligenceCore`):** 50 distinct static-readable SVG cores (`Prism`, `Lattice`, `Field`, `Symbol`, `Agent` × `10` states) with Light-mode palette (`STATE_COLORS_LIGHT`) and Light `lattice` disc.
6. **6 Optical State Illustrations (`stateIllustration`):** `Empty`, `Error`, `Success`, `Offline`, `Gated`, `Maintenance`.
7. **2 Macro Architectural Optical Plates (`assets/artwork/`):** `starx-crystal-dark-study.jpg` & `starx-porcelain-light-study.jpg`.
8. **10 Static SIL OFL 1.1 Fonts (`fonts/` + `fonts/licenses/`):** `Space Grotesk` (`400, 500, 600, 700`), `Geist Sans` (`400, 500, 600, 700`), `Geist Mono` (`400, 500`) — all 3 OFL license texts bundled offline.

## 2. Export Note for Native KMP Handoff
Convert SVGs to Compose `ImageVector` / Android VectorDrawable / SwiftUI vector assets during V6 implementation — never rely on missing Unicode arrows (`→`, `↗`) in font subsets.
