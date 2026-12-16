# StarX Flow — Blueprint Execution Roadmap

## Phase 1 — Planning, Audit, Backup & Documentation (COMPLETE)
- **Scope:** Full local inspection, hardware-GPU baseline screenshots (`phase0_audit/`), disk backup (`scratch/pre_blueprint_backup/`), Git checkpoint (`1429071ea7943ee2b0674dceb148aed33fd9d03f`), and creation of `docs/blueprint-finalization/*`.
- **Verification:** Backup verified on disk; baseline report `report.json` (`0` console/page errors, `0` HTTP failures across 18 desktop routes and 8 mobile views).
- **Status:** Complete.

## Phase 2 — Reconstruct Energy Fibres & Workspace Reveal (Section 02)
- **Scope:** `src/components/blueprint/EnergyFibresBlueprint.tsx`, `src/styles/final-blueprint.css`.
- **Source Reference:** Ambrel Grid / Energy Fibres (`references/StarX_Flow_Final_Design_Blueprint/02-Landing-Energy-Fibres/energy-fibres-ambrel.prompt.md`).
- **Existing State:** Flat 2D WebGL2 `TRIANGLE_STRIP`, missing camera depth trajectory, beads/bokeh, 16-pt satin tube, 720-fibre iris, scramble typography, and obscured Section B copy.
- **Required Changes:**
  - Upgrade WebGL2 engine to genuine 3D perspective camera (`fov 30°`, Z travel `6.6 -> 2.45 -> 7.4`, camera banking), arc-integrated golden silk ribbons (`#f7e6c4`, `#e7bd64`, `#a56e36`) with Gaussian + hot-core profile + DoF softening.
  - Add 300 glowing particle wall beads (`W1`/`W2`) + 30 bokeh discs + convergence focus point, 72-strand twisted hourglass waist, 16-pt Catmull-Rom 3D looping tube, and 720-strand radial iris.
  - Add subtle radial dark gradient scrims behind Chapter A/B/C text so foreground white display typography achieves clear contrast against glowing fibres, plus `0.028s/glyph` scramble reveal transitions.
  - Keep `48° -> 0°` rising `#151210` operational dashboard panel crisp, centered, and unobstructed.
- **Acceptance Criteria:** Distinct depth choreography across `0..1` scroll range, readable Section A/B/C text without optical blowout, smooth 60fps/steady frame loop, clean fallback under WebGL disabled & `prefers-reduced-motion`.
- **Risks:** Shader compilation or excessive GPU overdraw on integrated GPUs -> keep uniform/draw-call budgets bounded and reuse framebuffer attachments without reallocating each frame.
- **Status:** Next.

## Phase 3 — Refine Capabilities & Feature Tabs (Sections 04 & 05)
- **Scope:** `src/components/blueprint/CapabilitiesLiquidGlass.tsx`, `src/components/blueprint/GlassmorphicFeatureTabs.tsx`, `src/styles/final-blueprint.css`.
- **Source Reference:** Lumora Liquid Glass Features (`04`), Glassmorphic Feature Tabs (`05`).
- **Required Changes:**
  - `CapabilitiesLiquidGlass`: Enrich Row 1 ("Grow") & Row 2 ("Your Vision") inner UI frames with multi-layered telemetry/optical visuals + smooth scroll stagger reveals.
  - `GlassmorphicFeatureTabs`: Clear sticky header spacing (`scroll-margin-top` / generous padding so top pill never clips navbar), add SVG `feTurbulence` forest grain (`0.06` overlay) + atmospheric forest silhouettes, active sidebar pill animation, rich real StarX Flow interface visuals across all 4 tabs (`Unified Inbox`, `AI Orchestration`, `Calendar Sync`, `Workflow Automation`), and hide decorative arrow cursor on real pointer hover.
- **Status:** Pending.

## Phase 4 — Commercial Discovery Band, CTA Polish, Navigation & Footer (Sections 03, 06, 13, 14)
- **Scope:** `src/components/blueprint/SupportingCommercialBand.tsx`, `src/components/blueprint/LiquidGlassCTA.tsx`, `src/components/blueprint/NimbusSpectrumFooter.tsx`, `src/components/Navbar.tsx`, `src/styles/final-blueprint.css`.
- **Required Changes:**
  - Remove `"ARCHITECTURE INDEX · PAGES 06–12"` and all developer reference metadata (`Anthropic`, `Linear`, `Glean`, etc.) from `SupportingCommercialBand.tsx`; replace with commercial discovery showcase (Industry workflows, Connected Channels, Security/Company links, Pricing/Demo calls to action).
  - Polish `LiquidGlassCTA.tsx` optical highlight & boundary blend into obsidian footer top.
  - Refine `NimbusSpectrumFooter.tsx`: remove `"System architecture · Release status"` copy; upgrade canvas curtain to continuous sine-pleated smooth rainbow spectrum + soft circular LED dot-matrix rain (`5040ms` periodic loop) + geometric architectural StarX Flow wordmark treatment; clean mobile accordion accessibility (no hidden duplicate tab stops).
- **Status:** Pending.

## Phase 5 — Finalize All 7 Secondary Pages (`06–12`) & Public Routes
- **Scope:** `src/app/{about,pricing,integrations,industries,security,contact,demo}/*` + verification of remaining sitemap routes.
- **Required Changes:**
  - `/about`: Spatial workspace diagram + cohesive Anthropic + Mercury composition.
  - `/pricing`: Animated Monthly/Annual numbers, expandable feature allowances, mobile `<768px` plan comparison cards.
  - `/integrations`: Connected hub hero illustration, keyword search + filter, clickable detail inspector modal/drawer preserving `Available` vs `Subject to Meta approval`.
  - `/industries` & `/industries/[industryId]`: Interactive vertical workflow simulator on `/industries` + step inspector & accordion FAQ on detail views.
  - `/security`: Interactive workspace isolation architecture diagram (strictly honest boundaries, no fabricated compliance seals).
  - `/contact`: Tight Linear split-screen hero (`42%` left / `54%` right).
  - `/demo`: Interactive walkthrough preview + mobile bottom dock spacing fix (`pb-28`).
- **Status:** Pending.

## Phase 6 — Full Build & Release Gate Verification
- **Scope:** `npm run lint`, `npm run build`, `npm run test:seo:build`, `npm run test:integrity`.
- **Verification:** Zero lint errors/warnings, clean Next.js production build, passing SEO & integrity test suites.
- **Status:** Pending.

## Phase 7 — Hardware-GPU Visual, Interactive, Mobile & Fallback QA + Final Update
- **Scope:** Live preview server on `http://localhost:3100/`, hardware Playwright sweep capturing desktop (`1600×900`, `1440×900`, `1280×720`) + mobile (`360×800`, `390×844`, `768×1024`), interactive Junction/Tab/Search/Toggle/Form tests, WebGL-disabled & reduced-motion tests, representative scroll recording, visual PNG inspection, final updates to `PROGRESS.md` / `VERIFICATION.md` / `REFERENCE_FIDELITY_AUDIT.md`.
- **Status:** Complete (Baseline Cycle).

---

## Final Blueprint Artistic Refinement & Cinematic Fidelity Pass (`A01–A16`, `2026-12-14`)

- **Artistic Phase 0 (Baseline & Docs):** Complete (`pre_artistic_pass_backup` + `baseline-brain-to-fibres-seam.png` + `baseline-mobile-412.png`).
- **Artistic Phase 1 (`A01–A04`, `§105`):** Brain Catmull-Rom 3-layer spatial dive, volumetric Z-distributed neural topology + tertiary dendrites, editorial 11-variant Neural Explorer & DOM hero-first ordering (**In Progress**).
- **Artistic Phase 2 (`A05–A08`):** Periphery-first curved triangle scatter, shared sticky Particle-to-Fibre continuum viewport, normalized linear bloom on Energy Fibres, 3D perspective workspace materialization.
- **Artistic Phase 3 (`A09–A10`):** Physical refractive multi-layer optical glass in Capabilities & layered sharp-UI Feature Tabs.
- **Artistic Phase 4 (`A11–A14`):** Asymmetric SVG-driven commercial band, sculpted SDF optical glass shader in Liquid Glass CTA, unified Footer bridge, refractive Nav parity.
- **Artistic Phase 5 (`A15`):** Targeted visual polish on `/integrations`, `/industries`, `/security`, `/pricing`, `/about`, `/contact`, `/demo`.
- **Artistic Phase 6–7 (`A16`):** Complete (`task-57552`, `task-57566` —homepage gates & 60 FPS hardware WebGL2 verified).

---

## Secondary Page Blueprint Finalization (`SECONDARY_PAGES_FINALIZATION.md`)

- **Secondary Phase 0 (Audit & Plan):** Complete (`secondary_baseline/`, `pre_secondary_pass_backup/`, `SECONDARY_PAGES_FINALIZATION.md`).
- **Secondary Phase 1 (Attribution & Freeze):** Add discreet `Credits` footer link -> `/terms#credits` + update manifests; freeze homepage.
- **Secondary Phase 2 (`/industries` & `[industryId]`):** Fix duplicate title, remove dev jargon (`blueprint`), split hero workbench + 4 bespoke vertical scenarios + 13-route category families.
- **Secondary Phase 3 (`/integrations`):** Synchronized Glean SVG ecosystem hub + Raycast drawer & factual provider states.
- **Secondary Phase 4 (`/about`):** Anthropic + Mercury editorial hero visual + 4-stage pipeline + 3 distinct principles + price-free About copy.
- **Secondary Phase 5 (`/pricing`):** Equalized tier rhythm, grouped comparison matrix, categorized collapsible 92-addon catalog & sticky simulator.
- **Secondary Phase 6 (`/security`):** Vercel grid + hero boundary SVG + non-linear nested boundary planes + qualified Drata AI training disclosure.
- **Secondary Phase 7 (`/contact` & `/demo`):** Linear editorial Contact + Ramp/Linear Demo (`consent: false`, live default goal, conditional phone indicator, deduplicated footer).
- **Secondary Phases 8–10 (Cross-Page QA & Gates):** Multi-viewport checks (`1600/1440/1280/768/412/390/360`), mocked form QA, walkthrough videos, `typecheck`/`lint`/`build`/`test:seo:build`/`test:integrity`.
