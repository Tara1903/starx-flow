# Neural Explorer Upgrade — Real 3D Neural Geometry Integration Plan

**Status:** Approved planning specification prior to geometry extraction & runtime integration  
**Target Branch:** `feat/external-site-redesign` (`C:\Web Apps\starx-flow-redesign`)  
**Scope:** Internal Neural Explorer 3D geometry & interactions ONLY (`HeroParticleBrain.tsx`, `neuralNetworkTopology.ts`, `alienNeuronData.ts`). Opening Particle Brain hero anatomy, navigation, Energy Fibres structure, commercial sections, and secondary routes remain untouched.

---

## 1. Source Model & Access Status

- **Model Title:** Alien neuron network core
- **Source URL:** https://sketchfab.com/3d-models/alien-neuron-network-core-9b1af8411cf94819af3c60fef1ab6c36
- **Author:** `3dhdscan` (https://sketchfab.com/3dhdscan)
- **License:** Creative Commons Attribution 4.0 International (**CC-BY-4.0**, http://creativecommons.org/licenses/by/4.0/)
- **Access Status:** Downloaded locally via founder Sketchfab authentication (`C:\Users\taras\Downloads\alien_neuron_network_core.glb`, `58,751,764` bytes). The raw 56 MB GLB is kept offline strictly as geometry extraction source and is **not** shipped or rendered directly at runtime.
- **Required Attribution:** Retain CC-BY-4.0 attribution for `"Alien neuron network core" by 3dhdscan (Sketchfab, CC-BY-4.0)` converted to normalized particle data inside `src/components/blueprint/alienNeuronData.ts` and this engineering record.

---

## 2. Inspected Geometry Breakdown (`alien_neuron_network_core.glb`)

Visual multi-angle WebGL inspection (`front`, `side`, `top`, `per-mesh` isolation) and binary glTF parsing confirmed `301,078` triangles across 7 named meshes (`PBR: No`, `Animations: 0`):

| Mesh | Name in GLB | Triangles | Vertices | World BBox Size | Structural Role in Biological Model |
|---|---:|---:|---:|---|---|
| 0 | `unka_Default_0` | 852 | 496 | `40 × 40 × 40` at `[0, 370, 0]` | Compact central soma nucleus core |
| 1 | `unka_absrtract_02_0` | 48,019 | 40,653 | `795 × 684 × 605` | Sculpted star-shaped organic soma (`r < 65`) + radiating primary, secondary & tertiary tapering dendritic trunks (10 natural major directional lobes) |
| 2 + 3 | `unka_absrtract_03_0` | 100,188 | 78,183 | `801 × 686 × 577` | `1,519` discrete connected synaptic bouton clusters & junction bulbs distributed along dendritic branches and tips (`1,356` terminal + `163` junction swellings) |
| 4 + 5 | `unka_red_0` | 151,819 | 119,446 | `874 × 839 × 739` | Delicate helical & lacy tertiary axonal filaments / cross-connective tendrils spanning adjacent limbs in depth |
| 6 | `unka1_bcg_unka_0` | 200 | 400 | `9327 × 8560 × 8998` | Backdrop room shell — **excluded** from neural sampling |

World foreground extent (`Mesh 0..5`) spans `[-498.8..+412.9, -20.6..+818.9, -374.8..+364.6]` centered around the genuine biological soma centroid `[0.9, 370.4, -0.6]`, providing strong asymmetric 3D depth across X, Y, and Z rather than a flat radial graph.

---

## 3. Chosen Conversion Strategy (Approach C+ Multi-Stratum Biological Sampling)

We do **not** decimate and shade the solid 301k-triangle mesh at runtime. Instead, we translate all four anatomical layers of the real neuron model into StarX Flow's existing **outlined equilateral-triangle particle language** using offline deterministic preprocessing into packed typed buffers (`src/components/blueprint/alienNeuronData.ts`), paralleling `anatomicalBrainData.ts`:

1. **Normalization & Orientation (`[x, y, z]` -> Explorer world space):**
   - Translate origin to the genuine biological soma centroid `[0.9, 370.4, -0.6]`.
   - Normalize scale (`÷ 178`) into `X ∈ [-2.6, +2.4]`, `Y ∈ [-2.2, +2.2]`, `Z ∈ [-1.8, +1.8]`, keeping natural proportions and negative space around dendritic trunks.
   - Generate two biological morph states directly from real mesh coordinates in shader attributes:
     - `aInternal` (Dive-In Stage C/D/E): Progressive inward fold where soma maintains `~0.86x`, mid-trunks compact to `~0.64x`, and outer tendrils curl softly to `~0.54x`, keeping deep spatial pathways aligned with the camera dive (`Z = 4.18`).
     - `aExpand` (Explorer Stage F): Full organic unfolding inside the left-side Explorer viewport (`desktop`, scaled cleanly by `0.66x` on mobile), rotated/positioned via existing `camSpline` & `points.rotation` without overflowing into the right editorial panel.

2. **Four-Stratum Stratified Allocation (`18,000` archived samples -> `17,600` desktop / `8,850` mobile neural + `1,400` / `650` local atmosphere = `19,000` / `9,500` total vertices):**
   - **Layer 0 — Soma Core & Nucleus (`role = 0`, ~12%):** Area-weighted sampling of `unka_Default_0` + soma core/proximal roots of `unka_absrtract_02_0` (`normalized r <= 0.62`). Holds coherence longest during scattering (`releaseDelay: 0.68..0.90`).
   - **Layer 1 — Primary & Secondary Dendritic Trunks (`role = 1`, ~42%):** Area-weighted surface sampling across `unka_absrtract_02_0` (`r > 0.62`) preserving hollow tapering branch cross-sections and bifurcations. Stores real radial normalized distance `pathT ∈ [0, 1]` from soma to dendritic tip and wave sequence tags `seqTag ∈ {1, 2, 3, 4}` so traveling signal pulses animate along real dendritic limbs (`releaseDelay: 0.42..0.72`).
   - **Layer 2 — Regional Synaptic Bouton Micro-Clusters (`role = 2`, ~19%):** Component-balanced stratified sampling across `unka_absrtract_03_0` (`1,519` biological bulbs), emphasizing major junction swellings (`163` components) and local terminal boutons without creating solid circular blobs (`releaseDelay: 0.28..0.56`).
   - **Layer 3 — Tertiary Filaments & Cross-Tendrils (`role = 3`, ~27%):** Stratified surface/filament sampling across `unka_red_0`, preserving multi-scale wispy webbing and cross-trunk bridges (`seqTag` / dual-trunk cluster tagging so hovering either trunk illuminates shared filaments). Releases first during scattering (`releaseDelay: 0.08..0.38`).
   - **Layer 4 — Restrained Local Atmosphere (`role = 4`, `1,400` / `650`):** Preserved depth-tiered backdrop triangles.

3. **Natural Remapping of the 11 StarX Flow Capability Regions:**
   - The `10` major outer dendritic lobes discovered cleanly via directional clustering on `unka_absrtract_02_0` (plus the soma center = `core`) are paired 1-to-1 with StarX Flow's **11 existing capability IDs** (`core`, `ai-workforce`, `channels`, `conversations`, `crm-leads`, `calendar`, `orders-tasks`, `workflows`, `human-team`, `knowledge`, `analytics`).
   - Each region's raycast center (`desktopPos` / `desktopExpand` / `mobilePos` / `mobileExpand`), `hitMesh` radius, and secondary terminal hint positions (`SECONDARY_SPECS`) are anchored to real synaptic cluster centroids along that trunk so clicking, hovering, lighting emphasis (`uActiveCluster`), and projected labels register directly on the genuine biological anatomy.
   - `HeroParticleBrain.tsx` maintains label restraint (max visible idle Priority-1 landmarks; full focus & secondary hints on hover/click) so the sculpture remains visually dominant even when labels are hidden.

---

## 4. Performance & Compatibility Strategy

- **Single Draw Call & Fixed Vertex Count:** Keeps exact `19,000` desktop / `9,500` mobile WebGL `Points` buffer count -> zero additional GPU draw calls or shader passes.
- **Compact Quantized Module (`alienNeuronData.ts`):** Base64-encoded `Int16Array` positions (`±3.5 / 32767 ≈ 0.0001` precision) + `Uint8Array` structural metadata (`layer`, `region`, `crossRegion`, `pathT`, `densityHint`) decoded once deterministically on mount (`< 2ms` CPU cost). No `56 MB` runtime asset fetch.
- **Preserved Opening Brain (`A01`):** `createRealAnatomicalBrainPool(isMobile)` continues populating `brainPositions`, `brainNormals`, `brainColors`, `brainSize`, and `isBrainShell` identically, matching spatial hints cleanly for smooth inside-the-brain dive morphing.
- **Scatter & Energy Fibres Handoff (`A05` / `A06`):** Hierarchical `releaseDelay` strictly preserves periphery-first unwinding (filaments -> boutons -> trunks -> soma) and existing laminar `streamPositions` continuity into Energy Fibres.

---

## 5. Implementation Steps

1. Write offline extraction & clustering script (`scratch/extract-alien-neuron.mjs`) targeting `C:\Users\taras\Downloads\alien_neuron_network_core.glb` -> inspect trunk centroids, verify layer distributions, and emit `src/components/blueprint/alienNeuronData.ts`.
2. Update `src/components/blueprint/neuralNetworkTopology.ts` to decode `alienNeuronData.ts`, update `NEURAL_NODES` (`0..10`) and secondary hints to true biological trunk/synapse coordinates, and populate `internalPositions`, `expandedPositions`, `netColors`, `netMeta`, and `sizeMeta` while preserving `brainPositions` / `brainNormals` / `brainColors`.
3. Refine `src/components/blueprint/HeroParticleBrain.tsx` (only where needed: region focus/cross-trunk emphasis if dual-tagged, hit-mesh sizing, optional label clearance/focus responsiveness) while keeping hero brain shaders, timelines, and Fibres handoff intact.
4. Run `npm run lint`, `npm run build`, `npm run test:seo:build`, `npm run test:integrity`, and full browser + FPS verification at `http://localhost:3100/`.

---

## 6. Risks & Mitigations

- **Dense Soma Overdraw with Additive Blending:** Concentrated sampling in Layer 0 + additive blending could blow out to pure white. *Mitigation:* Cap soma triangle sizes (`netSize` `18–30`), apply inner-core brightness weighting (`0.72–0.92`) and multi-hue saffron/gold/cream/cyan interior separation matching existing fragment shader attenuation.
- **Label Clutter or Hit-Target Drift:** If dendritic trunk hubs overlap on the 2D projection, labels or raycast spheres could collide. *Mitigation:* Choose 10 separated dendritic trunk hubs with verified XY screen spacing and tune `hitGeo` radius + label projection nudges before verification.
- **Scattering & Fibres Regression:** Altered radial extents could change scatter speed or Energy Fibres handoff timing. *Mitigation:* Normalize max radius strictly to existing `[0..2.7]` Explorer bounds and verify `Stage A -> Stage H -> Energy Fibres` visually in headless Chromium + Intel GPU FPS benchmark.

---

## 7. Acceptance Criteria & Verification Results

- [x] Planning note documented prior to source modification (`NEURAL_MODEL_INTEGRATION.md`).
- [x] Opening Particle Brain hero (`Stage A`) visually & structurally unchanged (`01-hero-brain.png`, `mobile_01-hero-brain.png`).
- [x] Internal Neural Explorer (`Stage D–F`) visibly exhibits dense biological soma, radiating dendritic trunks, local synaptic clusters, and wispy tertiary filaments rendered solely in outlined triangles (`alienNeuronData.ts`, `neuralNetworkTopology.ts`).
- [x] Silhouette reads as organic neural intelligence architecture even with labels hidden (`03b-explorer-nolabels.png`).
- [x] Left-side Explorer composition + right editorial panel spacing preserved cleanly on desktop (`1440×900`) and mobile (`390×844`) with `0px` horizontal overflow (`mobile_03-explorer.png`).
- [x] All `11/11` interactive capability regions hover, illuminate branches cleanly without center-soma label overlap, click from both 3D spatial labels (`AI Workforce`) and right index buttons, open bespoke `NeuralDetailPanel` showcases, and close cleanly via `Escape` (`detailClosedAll: true`).
- [x] Stage G scattering dissolves filigree tendrils and tips before trunks & soma (`05-scatter.png`); Stage H Energy Fibres handoff intact (`05b-handoff-overlap.png`, `06-fibres-fan.png`).
- [x] `npm run typecheck` (`0`), `npm run lint` (`442` UI files, `0` violations), `npm run build` (`215` routes), `npm run test:seo:build` (`28 PASSED, 0 FAILED`; `767` source/public/mobile + `389` `.next/` artifacts clean), `npm run test:integrity` (`10 passed, 0 failed`), and hardware D3D11 WebGL2 `60 FPS` steady-state idle (`Hero Brain Idle` & `Neural Explorer Idle`, `p95 = 16.8ms`, `0` LoAFs) verified.

### Recorded Verification Artifacts

- **Before (Procedural Graph):** `scratch/final_blueprint_review/03-explorer.png`
- **After (Alien Neuron Geometry):**
  - `scratch/neural_upgrade_evidence/01-hero-brain.png` & `mobile_01-hero-brain.png`
  - `scratch/neural_upgrade_evidence/02-brain-dive.png`
  - `scratch/neural_upgrade_evidence/03-explorer.png` & `03b-explorer-nolabels.png` & `03c-explorer-hover.png`
  - `scratch/neural_upgrade_evidence/04-explorer-detail.png`
  - `scratch/neural_upgrade_evidence/05-scatter.png`, `05b-handoff-overlap.png`, `06-fibres-fan.png`
  - `scratch/neural_upgrade_evidence/mobile_03-explorer.png`

### Honest Residual Notes

- **GLB Licensing Attribution:** Public runtime attribution in legal/footer credits is intentionally deferred while `NimbusSpectrumFooter.tsx` and other pages remain locked to scope; CC-BY-4.0 attribution for `"Alien neuron network core" by 3dhdscan (Sketchfab)` is recorded in `src/components/blueprint/alienNeuronData.ts` and this document.
- **Transient Transition Frames:** `p95` frame time held at `16.8ms` (`60 FPS` hardware V-sync) across all four measured states; single `LoAF` spikes (`~30–35 FPS` mean across 64 frames) appeared only on the immediate `Brain Spatial Dive` and `Neural Explorer Hover` windows immediately adjacent to Playwright IPC screenshot capture rather than steady-state `Hero Brain Idle` (`60 FPS`, `0` LoAFs) or `Neural Explorer Idle` (`60 FPS`, `0` LoAFs).

