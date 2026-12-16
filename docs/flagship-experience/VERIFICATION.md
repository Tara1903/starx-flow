# StarX Flow — Verification Matrix (Living Ledger)

## Takeover matrix, 2026-12-15

This snapshot describes evidence at takeover. The visual IDs in the master handover supersede the older list below.

| Requirement | Implementation state | Verification state | Evidence | Remaining work |
|---|---|---|---|---|
| E01–E04 Worktree, recovery and compilation | Partial | Worktree and ZIP verified; TypeScript failed | Branch `feat/external-site-redesign`, base `1429071`, `RECOVERY.md` | Repair compile errors and render the homepage |
| E05–E06 Shared fixtures and plan rules | Implemented | Unit tests verified | `tests/test-flagship-experience.ts`, provider in `ClientShell.tsx` | Verify synchronization and isolation in a browser |
| V01–V07 Opening, brain, dive, network, scattering | Partial | Unverified | `HeroParticleBrain.tsx`, `NeuralDetailPanel.tsx`, anatomical and alien-neuron data | Compile, inspect framing and confirm all 11 interactions |
| V08–V11 Fibres and Command Centre | Partial | TypeScript failed | `EnergyFibresBlueprint.tsx` reads fields absent from the current fixture types | Map to existing scenario model and verify real assets and navigation |
| V12 Configurator | Not started | Unverified | Fixture catalog and navigation destination exist | Implement controls and shared preview |
| V13–V15 AI knowledge, handover and Product Laboratory | Partial | Unverified | Liquid Glass and Glassmorphic feature components exist | Connect local knowledge and takeover, use authentic interactive previews |
| V16 Industry theatre and workbench | Partial | Unverified | Homepage static tabs, industry directory and shared scenario catalog | Add shared workflow playback, inspection and resets |
| V17 Android showcase | Not started on home | Unverified | Three Android captures and existing `/app` route | Add dedicated interactive device stage using captures |
| V18–V20 Ecosystem, security, recommendation | Partial | Recommender unit-tested | Secondary page implementations and plan recommender source | Integrate and verify homepage controls |
| V21–V22 Liquid Glass CTA and Spectrum Footer | Implemented | Unverified | Existing CTA and footer components | Measure current rendering and refine |
| V23–V26, V28 Secondary, responsive, access and continuity | Partial | Unverified | Existing public routes and styles | Instrument browser walkthrough, verify responsive and keyboard interactions |
| V27, V29–V30 Product truth, provenance and fidelity | Partial | Unverified | Existing truth and asset manifests | Audit displayed claims and selected assets |
| E07–E20 Preservation, fallback, performance and release gates | Partial | Unverified | Repository inspection, fixture commands and immutable audit baseline | Run actual route, browser, performance and build checks |

Status legend: `PASSED` | `FAILED` | `BLOCKED` | `UNVERIFIED`

## 1. Visual Acceptance Matrix (Part 30.4)
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| V01 | Hero immediately explains product & brain sits non-overlapping right full-height | UNVERIFIED | Pending Phase 2 implementation |
| V02 | Anatomical Brain recognizable & emerald-led multispectral | UNVERIFIED | Pending Phase 2 |
| V03 | Brain dive provides 3 sequential contextual annotations | UNVERIFIED | Pending Phase 2 |
| V04 | Neural sculpture organically connected | UNVERIFIED | Pending Phase 2 |
| V05 | Eleven capability detail experiences distinct & interactive | UNVERIFIED | Pending Phase 2 |
| V06 | Scattering communicates fragmented info with floating labels | UNVERIFIED | Pending Phase 3 |
| V07 | Energy Fibres explain 8-step operational inquiry flow | UNVERIFIED | Pending Phase 3 |
| V08 | Particle-to-fibre transition continuous | UNVERIFIED | Pending Phase 3 |
| V09 | Workspace reveal presents upright interactive command centre | UNVERIFIED | Pending Phase 3 |
| V10 | Product preview & Lab (6 modules) support meaningful interaction | UNVERIFIED | Pending Phase 4 |
| V11 | Business configurator reacts dynamically to visitor selections | UNVERIFIED | Pending Phase 4 |
| V12 | AI Workforce alternating optical scenes clearly explain KB grounding | UNVERIFIED | Pending Phase 4 |
| V13 | Human takeover demonstration clearly functional | UNVERIFIED | Pending Phase 4 |
| V14 | Industry scenarios visually differentiated on warm editorial stage | UNVERIFIED | Pending Phase 5 |
| V15 | Mobile 3D phone & Android showcase prominent | UNVERIFIED | Pending Phase 5 |
| V16 | Connected ecosystem interactive with honest Meta statuses | UNVERIFIED | Pending Phase 5 |
| V17 | Security architecture 5 boundary layers interactive | UNVERIFIED | Pending Phase 5 |
| V18 | Pricing recommender evaluates actual verified plan rules | UNVERIFIED | Pending Phase 5 |
| V19 | Liquid Glass CTA optimized & readable | UNVERIFIED | Pending Phase 5 |
| V20 | Spectrum footer interactive, optimized & honest email draft | UNVERIFIED | Pending Phase 5 |
| V21 | No sustained empty scroll intervals (reduced continuum timeline) | UNVERIFIED | Phase 0 baseline recorded (`25,978px`); awaiting post-update audit |
| V22 | Desktop & mobile intentionally designed (`<=0px` overflow) | UNVERIFIED | Pending Phase 8 |
| V23 | Secondary 7 pages preserve distinct personalities & upgraded interactions | UNVERIFIED | Pending Phase 6 |
| V24 | Colourful Chromatic Spatial Intelligence coherent | UNVERIFIED | Pending Phase 8 |
| V25 | Actual product functionality truthfully represented | UNVERIFIED | Pending Phase 10 |

## 2. Engineering Acceptance Matrix (Part 30.5)
| ID | Requirement | Status | Notes |
|---|---|---|---|
| E01 | Correct worktree (`C:\Web Apps\starx-flow-redesign`) preserved | PASSED | Branch `feat/external-site-redesign` verified |
| E02 | Persistent 13 planning/recovery docs in `docs/flagship-experience/` | PASSED | Created in Phase 0 |
| E03–E15 | Shared demo determinism, no prod mutations, a11y, reduced-motion, no-WebGL, perf, disposal, SEO, test gates | UNVERIFIED | Scheduled for Phases 1–10 |

## Production acceptance ledger, 2026-12-15

The IDs below follow the master engineering handover. Pass describes the local evidence for the listed gate. Founder artistic acceptance and physical-device verification remain separate.

### Visual gates

| ID | Status | Evidence and boundary |
|---|---|---|
| V01 | Passed | Hero headline, workspace summary and trial action are visible at desktop and touch widths. |
| V02 | Passed | Original anatomical particles, folds and brainstem remain recognizable in the rendered hero. |
| V03 | Passed | Triangular particles use the existing emerald-led multispectral material system. |
| V04 | Passed | The dive shows three selectable business, customer and next-action annotations. |
| V05 | Passed | Original organic geometry rendered with editorial capability selection. |
| V06 | Passed | All eleven capability panels opened with labels and distinct visual layouts. A separate interaction sweep changed state in each of the eleven panels. [Capability controls](evidence/neural-interactions.json) |
| V07 | Passed | The desktop recording shows scattering and a continuous handoff to the fibre stage. |
| V08 | Passed | Connected strands held their spectral palette through fan, brush, beam, hourglass, tube and iris samples. |
| V09 | Passed | Stage inspector follows the selected synthetic workspace and narrates the inquiry-to-work progression. |
| V10 | Passed | The perspective reveal settles on an authentic workspace capture with a route to a full-size view. |
| V11 | Passed | Workspace module selection and a representative calendar detail were exercised at desktop and touch widths. |
| V12 | Passed | Industry, channel and business objectives update the linked sample content. |
| V13 | Passed | Knowledge sources and deterministic sample replies appear in the dedicated section. |
| V14 | Passed | Staff takes control in the shared sample thread and the history stays visible. |
| V15 | Passed | Six modules include distinct local controls. Browser exercises inbox, automation and task completion. |
| V16 | Passed | Four authored industry variants use the same workbench for workflow playback, review and reset. |
| V17 | Passed | Android stage uses three verified device screenshots, with an upright mode. |
| V18 | Passed | Integrations selection exposes use, status and prerequisites. The test verifies the WhatsApp approval label. |
| V19 | Passed | Five selectable security layers share the public controls catalog. Credential layer inspected in the browser. |
| V20 | Passed | Canonical entitlement unit tests and preview controls cover standard and excess-capacity inputs. |
| V21 | Passed | Existing CTA renders and holds legible copy with recorded local animation-frame cadence. |
| V22 | Passed | Spectrum curtain, LED identity and footer navigation appear in both viewport recordings. |
| V23 | Passed | The staged walkthrough shows changes from the anatomical entry to product reveal, with narrative content and native document flow afterward. |
| V24 | Passed | Designed 390px Chromium touch layout supports the featured interactive flow. All eight live opening layouts passed the above-fold and unobstructed action checks. [Live layout receipt](evidence/live-layout.json) |
| V25 | Passed | Seven primary secondary pages returned 200 with distinct compositions and browser captures. |
| V26 | Passed | The rendered sequence includes spectral cinematic scenes, light industry/security surfaces and cobalt and violet accents. |
| V27 | Passed | Channel and purchase readiness in the demonstrations was aligned with the repository’s availability and entitlement configuration. Live third-party approvals were not recertified. |
| V28 | Passed | Main content remains freely scrollable and conversion links are directly accessible. |
| V29 | Passed | The real overview, web module and Android captures are recorded in the asset manifest. |
| V30 | Passed | The five protected signature visuals were preserved. Supporting presentation choices are recorded in the engineering report. |

### Engineering gates

| ID | Status | Evidence |
|---|---|---|
| E01 | Passed | Redesign checkout and branch resolved to the authorized worktree. |
| E02 | Passed | Verified pre-continuation ZIP and preservation of existing Antigravity work. |
| E03 | Passed | Repaired both takeover TypeScript failures and exercised the integrated demos. |
| E04 | Passed | Progress, recovery, roadmap, evidence and engineering report updated. |
| E05 | Passed | Fixture tests cover deterministic mapping over the complete 153-type registry and representative canonical plan inputs. |
| E06 | Passed | Browser checks denied external and protected API calls. The demonstration request test fulfilled a synthetic response. |
| E07 | Passed | Public claims checked against plan, demo, integration and industry evidence. |
| E08 | Passed | Protected application routes, stores, dashboard source, native app and audit baseline have no working-tree diff. |
| E09 | Passed | Canonical commercial entitlements and billing implementation have no diff. |
| E10 | Passed | No provider settings were changed or activated. |
| E11 | Passed | Captures use synthetic web fixtures or the existing approved Android captures. |
| E12 | Passed | Keyboard dismissal, touch menu, local controls and fixture form validation were exercised. Manual assistive-technology testing remains outstanding. |
| E13 | Passed | Six additional viewport profiles exercised reduced-motion fallbacks and configurator behavior. |
| E14 | Passed | A Chromium touch profile with WebGL disabled verified functional neural details and cookie consent. |
| E15 | Passed | Eight live opening layouts passed horizontal overflow and CTA clearance. Six additional sizes were exercised in reduced motion. Physical-device behavior remains unverified. |
| E16 | Passed | Nine clean performance samples per viewport profile with frame-time percentiles in the receipt. |
| E17 | Passed | DOM scene renderers retain cleanup, the footer and CTA suspend work out of view, and the mobile scene avoids an extra WebGL context. |
| E18 | Passed | Current dependency install, typecheck, lint, design, build, SEO and integrity gates succeeded. |
| E19 | Passed | Asset provenance documented and the existing terms credits retained. |
| E20 | Passed | Changes and preview remain local on the authorized branch. |

[Browser receipt](evidence/browser-report.json) · [Performance receipt](evidence/performance.json) · [Engineering report](FINAL_ENGINEERING_REPORT.md)

### Adaptive viewport, colour-balance and performance verification, 2026-12-15

| Check | Status | Observed evidence |
|---|---|---|
| Static, unit, build & integrity gates | Passed | `npm run lint` (0 TS errors, 456 UI files clean), `tsx tests/test-flagship-experience.ts` (19 categories / 153 types, `planRecommender`, `adaptiveExperience`), `npm run build` (215/215 routes), `npm run test:seo:build` (28/28 checks, 788 files + 392 `.next/` artifacts clean), `npm run test:integrity` (10/10 passed). |
| 15-viewport adaptive layout & live resize | Passed | Verified `2560×1080`, `1920×1080`, `1536×864`, `1440×900`, `1440×750`, `1366×768`, `1280×720`, `1280×650`, `1024×768`, `768×1024`, `844×390`, `412×915`, `390×844`, `360×800`, and `320×700` at `http://127.0.0.1:3100/`: `0px` horizontal overflow, `0` page errors, nav/H1 clearance verified, live desktop->tablet->landscape resize preserved `Real estate` selection and advanced workflow state. |
| Compact viewport scene containment (`1440×750`, `1280×650`, `125%` zoom) | Passed | At `1440×750` (`662px` usable height): `Configurator` `599px` (actions bottom `586px`), `ProductLab` `643px` (`618px`), `IndustryTheatre` `671px` (playback bottom `649px`), `MobileShowcase` `554px`, `Ecosystem` `504px`, `Trust` `537px`, `Plan` `523px`, `Explorer` peak `[194..613]`, `DetailPanel` `[74..734]` (`height: 660px`, fits). `125%` zoom (`1229×691 @ 1.25 DPR`): `0px` overflow, `IndustryTheatre` actions bottom `625px`. |
| Flagship polish config & emerald-led art checks | Passed | `node scripts/verify-flagship-polish.mjs --config-only` (`1319×656`, pointer specular `0.59s` light transform) and `--art-only` (`polish-browser.json`): emerald/green exceeds blue across all 16 desktop and mobile Energy Fibres formations (`fan` through `iris`); `braided-tube` brightNeutral dropped `32,845 -> 421` (desktop) and `99,054 -> 3,215` (mobile). |
| Clean-GPU RAF FPS & secondary routes | Passed | Measured `60.0 FPS` at Hero, Dive, Explorer, CTA, Footer; `58.0 FPS` Handoff; `57.9 FPS` Command Centre; `41.4 FPS` Fibres Hourglass (`avgMs: 24.2`). All 9 routes (`/`, `/about`, `/pricing`, `/integrations`, `/industries`, `/security`, `/contact`, `/demo`, `/app`) returned `HTTP 200` with `0px` overflow and `0` errors on both desktop (`1440×750`) and mobile (`390×844`). |

### Hero spatial composition, Wall alignment & lazy WebGL verification, 2026-12-16

| Check | Status | Observed evidence |
|---|---|---|
| Static, unit, build & integrity gates | Passed | `npm run lint` (`0` TS errors, `456` UI files), `tsx tests/test-flagship-experience.ts` (`19` categories / `153` types, `planRecommender`, `adaptiveExperience` + `resolveHeroStageGeometry` bounds assertions), `npm run build` (`215/215` static routes), `npm run test:seo:build` (`28/28`, `788` source/public/mobile files + `392` `.next/` artifacts clean), `npm run test:integrity` (`10/10`). |
| Hero 10-viewport bounds & optical center | Passed | Verified actual screenshot PNG Brain pixel bounds vs DOM content at `2560×1080`, `1920×1080`, `1440×900`, `1440×750`, `1366×768`, `1280×720`, `1280×650`, `1024×768`, `768×1024`, and `390×844`: `2` H1 lines everywhere, `0px` overflow, Brain `widthPct` `47.2%–48.4%` and `rightEdgeMarginPx` `27–28px` on desktop/tablet landscape, `top >= navB + 10px`, `gapToBrainPx` `44–110px`, optical center delta `-9px..-19px` (`<= 1920×1080`). |
| Live resize, pointer, Dive & `02/08 · Wall` parity | Passed | Live resizing (`1920×1080` → `1440×750` → `1280×720` → `1024×768` → `768×1024` → `390×844` → `1440×750`) maintained `0px` overflow and selected capability pill state; Dive close-up visible (`opacity: 1`); Wall (`02/08`) aligned to Hero margin (`heroLeft === wallLeft === 69px`) with bright legible CTAs (`rgb(239, 248, 243)`). |
| Steady-state FPS, zoom, config & art checks | Passed | After `EnergyFibresBlueprint` scroll-gated preparation and `LiquidGlassCTA` lazy `IntersectionObserver` GL init: `60.0 FPS` (`16.7ms` avg) across Hero, Dive, Explorer, Handoff, Fibres Hourglass, Command Centre, CTA, and Footer; `125%` zoom (`1229×691 @ 1.25`) `0px` overflow (`IndustryTheatre` `556px`, actions `535px`); `--art-only` exited `0`; `18/18` route checks passed (`HTTP 200`, `0` errors). |
