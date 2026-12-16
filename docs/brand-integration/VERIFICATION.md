# StarX Flow — Brand Integration Verification Ledger

## Phase 0 Pre-Brand Baseline (`task-58278`, `http://127.0.0.1:3100/`)

- **Hardware Renderer:** `ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A1) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- **Before-State Visual Archive:** `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\brand_before\` (`18` desktop captures, `8` mobile captures including consent banner).
- **Pre-Brand 10-Stage Performance Baseline (`brand_before/report.json`):**
  - `01 Opening Brain Idle` (immediately post initial load): `4.1 fps`, `p95 33.3ms`, `max 14633.1ms`, `4 LoAF` (initial load spike under diagnosis)
  - `02 Spatial Dive`: `60.0 fps`, `p95 16.9ms`, `0 LoAF`
  - `03 Neural Explorer Idle`: `60.0 fps`, `p95 16.9ms`, `0 LoAF`
  - `04 Neural Interaction Open`: `60.0 fps`, `p95 16.9ms`, `0 LoAF`
  - `05 Scattering`: `60.0 fps`, `p95 17.0ms`, `0 LoAF`
  - `06 Particle-to-Fibre Handoff`: `56.5 fps`, `p95 17.7ms`, `2 LoAF`
  - `07 Energy Fibres`: `55.7 fps`, `p95 33.3ms`, `0 LoAF`
  - `08 Workspace Reveal`: `60.0 fps`, `p95 16.9ms`, `0 LoAF`
  - `09 Liquid Glass CTA`: `42.2 fps`, `p95 33.5ms`, `1 LoAF`
  - `10 Spectrum + Nimbus Footer`: `48.0 fps`, `p95 33.6ms`, `0 LoAF`

## Final Chromatic Spatial Intelligence Verification (`task-59046` + `task-59057`, `http://127.0.0.1:3100/`)

- **Static & Governance Suites (`task-59046`, exit code `0`):**
  - `npm run typecheck`: passed
  - `npm run lint`: passed
  - `npm run audit:design`: passed (`444` UI source files audited, `0` violations)
  - `npm run build`: passed (`215` routes compiled & generated cleanly)
  - `npm run test:seo:build`: passed (`28 passed, 0 failed`; brand separation audited `770` source/public/mobile files & `389` built `.next/` artifacts with `0` violations)
  - `npm run test:integrity`: passed (`10 passed, 0 failed`)
- **Hardware Renderer & Runtime Errors (`task-59057` / `brand_chromatic/report.json`):**
  - **Renderer:** `ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A1) Direct3D11 vs_5_0 ps_5_0, D3D11)`
  - **Browser Errors / Failed Responses:** `0` (`errors: []`)
- **Final 11-Window Performance Sample (`brand_chromatic/report.json`):**
  - `00 Opening Brain Startup (0.9s after load)`: `3.2 fps`, `p95 16.9ms`, `1 LoAF`
  - `01 Opening Brain Idle (settled)`: `60.0 fps`, `p95 16.8ms`, `0 LoAF`
  - `02 Spatial Dive`: `60.0 fps`, `p95 16.9ms`, `0 LoAF`
  - `03 Neural Explorer Idle`: `60.0 fps`, `p95 16.9ms`, `0 LoAF`
  - `04 Neural Interaction Open`: `60.0 fps`, `p95 16.9ms`, `0 LoAF`
  - `05 Scattering`: `60.0 fps`, `p95 17.0ms`, `0 LoAF`
  - `06 Particle-to-Fibre Handoff`: `55.7 fps`, `p95 17.0ms`, `2 LoAF`
  - `07 Energy Fibres`: `56.5 fps`, `p95 33.3ms`, `0 LoAF`
  - `08 Workspace Reveal`: `60.0 fps`, `p95 16.8ms`, `0 LoAF`
  - `09 Liquid Glass CTA`: `39.2 fps`, `p95 33.5ms`, `0 LoAF`
  - `10 Spectrum + Nimbus Footer`: `41.3 fps`, `p95 33.4ms`, `0 LoAF`
- **Coverage & Interaction Assertions (`brand_chromatic/report.json`):**
  - `desktopScenes`: `29` PNGs covering Hero Brain, Spatial Dive, Neural Explorer + Core Detail, Scattering, Particle-to-Fibre Handoff, all 8 Energy Fibres formations, Workspace Reveal, Capabilities, Feature Tabs, Commercial Band, CTA, Footer, and all 7 secondary pages.
  - `mobileScenes`: `8` PNGs (`390x844`) + mobile Consent Banner clearance check (`bannerHeight: 82px`, `bannerBottom: 766px`, `navTop: 776px`).
  - `routesChecked`: All `27` tested routes (`/`, `/about`, `/pricing`, `/integrations`, `/industries`, `/security`, `/contact`, `/demo`, `/product`, `/features`, `/ai-agents`, `/how-it-works`, `/terms`, `/privacy`, and all `13` `/industries/[id]` routes) returned HTTP `200` with `0px` horizontal overflow.
  - `viewportMatrix`: `32/32` checks (`360x800`, `390x844`, `412x915`, `768x1024` across `8` core routes) recorded `0px` horizontal overflow.
  - Interactive checks passed: `explorer.junctions === 11` (`allOpenedWithVisuals: true`), `workspaceTabSwitched: true`, `featureTabSwitched: true`, `commercialVerticalSwitched: true`, `pricingAnnualOk: true`, `integrationsDrawerOk: true`, `demoPreviewOk: true`, `demoConsentDefaultFalse: true`, `demoMockedSubmitOk: true`, `contactDraftOk: true`, dynamic navbar surfaces (`light` on `/about`, `/integrations`, `/industries`, `/security`; `dark` on `/pricing`, `/contact`, `/demo`), reduced-motion fallback (`fallback_reduced_motion.png`), and disabled-WebGL fallback (`fallback_no_webgl.png`).
- **Walkthrough MP4 Recordings (`scratch/brand_chromatic/video/`):**
  - Desktop (`1280x800`, `36.84s`): `desktop_chromatic_walkthrough.mp4` (`12,596,872` bytes)
  - Mobile (`390x844`, `23.32s`): `mobile_chromatic_walkthrough.mp4` (`2,439,587` bytes)
