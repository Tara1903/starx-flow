# StarX Flow — Authoritative Homepage Scene Timeline

## 1. Phase 0 Baseline Diagnosis (`http://localhost:3100/`, `1440×900`)
- Total baseline document height: `25,978px` (`28.86vh`), of which `.bp-continuum-band` alone occupied `19,800px` (`22.0vh`).
- Measured empty / under-annotated scroll intervals:
  - `1.75vh`: hero exited (`0`), dive not yet entered (`0`).
  - `2.00vh..7.00vh` (`5.0vh`): single static one-line caption (`"Intelligence beneath every interaction."`), zero interaction.
  - `7.75vh`: dead handoff before Explorer (`8.5vh`).
  - `19.00vh`: gap between Fibres Section C and Workspace materialization.

## 2. Target Desktop Continuum Budget (~11.4vh Total Continuum)
Allocates `.bp-continuum-band` to **`1140svh`** (`scrollable = 1040svh` = ~`9,360px` at `900px` viewport height; mobile compact **`820svh`**) with **`HERO_CONTINUUM_RANGE = [0.0, 0.62]`** (`~6.45vh`) and **`FIBRES_CONTINUUM_RANGE = [0.555, 1.0]`** (`~4.63vh`, seamless `0.68vh` overlap):

| Global Range | Local Range | Scene & Story Beat | Approx Desktop Span |
|---|---|---|---|
| `0.000..0.056` | Hero `0.000..0.090` | **Scene 01:** Opening Hero + Product Identity Strip (Immediate response at `p > 0.005`) | `0.58vh` + `0.42vh` overlap (`1.0vh` hold/exit) |
| `0.056..0.180` | Hero `0.090..0.290` | **Scene 02:** Anatomical Dive (`cortex parting -> core -> tracts -> hubs`) + 3 Sequential Interactive Annotations (`01 Business`, `02 Customers`, `03 Next Action`) | `1.30vh` |
| `0.180..0.260` | Hero `0.290..0.420` | **Scene 02 -> 03:** Curved Camera Sweep + Full Branch Expansion (`sideSwitch` + `expand`) | `0.83vh` |
| `0.260..0.465` | Hero `0.420..0.750` | **Scene 03:** Settled Connected Operating System (11 Interactive Capabilities) | `2.13vh` |
| `0.465..0.585` | Hero `0.750..0.945` | **Scene 04A:** Spiral Scattering + `"Less fragmentation. More flow."` + 5 Floating Spatial Tags (`Messages`, `Customers`, `Knowledge`, `Calendars`, `Workflows`) | `1.25vh` |
| `0.555..0.880` | Fibres `0.000..0.730` | **Scene 04B:** Energy Fibres 8-Stage Inquiry Journey (`Fan -> Wall -> Convergence -> Brush -> Beam -> Hourglass -> Braided Tube -> Iris`) | `3.38vh` |
| `0.880..1.000` | Fibres `0.730..1.000` | **Scene 05:** Command Centre Materialization (`18°` spatial reveal settling flat upright at `0.86..1.00`) | `1.25vh` |

- Zero sustained empty intervals (`<= 0.35vh` transition anywhere without active copy, annotation, or interactive stage).
- Below `.bp-continuum-band`, Scenes **06–15** run cleanly in natural document flow (`88–128px` section padding, no excessive spacer margins).
- Phase-locked scroll physics (`k = 32/s`, camera `36/s` / `16/s`, zero CSS `opacity` transitions fighting JS per-frame updates).
