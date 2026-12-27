# StarX Liquid V5 — Visual Critique & Defect Ledger

**Updated:** 2026-12-27 | **Baseline Audit:** Independent `gsd-ui-auditor` (`5bc8fa77`) on `liquid-vnext-v4/` → **`3.90 / 10`**

## V4 Defect Closure Tracker (Targeted for V5.1–V5.6)

| ID | Area | V4 Defect | Severity | Target Fix | Status |
|---|---|---|---|---|---|
| V5-D01 | Typography | Variable TTFs collapsed all weights to `400` in CMP 1.7.3 | High | 10 static OFL TTFs (`Geist`, `Space Grotesk`, `Geist Mono`) | In Progress (V5.1) |
| V5-D02 | Glyphs | Fontsource Latin lacks `→` (`U+2192`) | Medium | Replace inline `→` with Compose vector icons | Queued (V5.2/V5.5) |
| V5-D03 | Optical Glass | Radial `normalize(p)`, `11–22px` metallic rim, `coreMix=0.74`, 6-tap fetch | Critical | Analytical `sdRoundBox` normal, `6–14px` Snell lip, 3-tap dispersion, `0.5dp` rim | In Progress (V5.1) |
| V5-D04 | Light Mode | Flat hospital white + muddy dark dock shadow | High | Glacial Porcelain `#E4ECF4` w/ atmospheric depth planes + soft translucent shadow | In Progress (V5.1) |
| V5-D05 | Design Lab | `blur-only-control` falsely shows `● Live Refraction` | High | Tie badge strictly to `env.qualityTier.supportsRefraction && backend.supportsLiveRefraction` | Queued (V5.1) |
| V5-D06 | Home | Box-soup SaaS clone; weak AI presence; `1280x720` & `390x844` dock clipping | High | Open editorial masthead, live briefing strip, borderless chart, timeline, 3 distinct modules, Bento customize | Queued (V5.2) |
| V5-D07 | Chrome | Permanent `"Alt+Shift+T ×"` hint pill + unlabeled dock + `Design Lab` visible | Medium | Hidden hint by default (hover/shortcut reveal), hover labels/tooltips, clean glossary | Queued (V5.2) |
| V5-D08 | Icons | Flat glyphs in macOS colored boxes + `Autopilot` collides with StarX logo | High | Original layered procedural StarX Canvas icons (`StarXSculptedAssets.kt`), unified dock/phone language | In Progress (V5.1) |
| V5-D09 | AI / Workforce | Tiny marble orb; empty 3-line Workforce detail; 70% blank Playground | High | 5-form × 10-state `StarXIntelligenceCore`, `Topology`/`Directory` Mission Control, rich AI Workspace | Queued (V5.3) |
| V5-D10 | Modules | 9 clones of stacked-row cards; Calendar 0 event dots; Inbox missing cross-module context; Orders raw `HTTP 503` | High | Distinct domain UIs: Inbox 3-pane context, Kanban+Table CRM, Month/Week/Day/Agenda Calendar w/ dots, Automation flow DAG, Creem Orders | Queued (V5.5) |
| V5-D11 | Settings | Single-column button stack; no swatches/previews/4 sliders/wallpaper/scrim/search | High | Categorized searchable OS Settings window w/ live glass preview + all optical/wallpaper/dock controls | Queued (V5.5) |
| V5-D12 | Auth & States | Stark void Auth; empty void CRM; dual-state Gated; unclear Offline; grey primary CTAs | High | Split atmospheric Auth, sculpted state illustrations, single clean Gated banner, offline delta + retry | Queued (V5.5) |
| V5-D13 | Perf | Cold `3–9s`, backdrop `238–3709ms`, Dash `18–26ms`, Stress `22–82ms` | Critical | `<15ms` calm backdrop, 3-tap shader, quantized light cache, lighter static fonts, Win32 JNA opt-in | In Progress (V5.1/V5.7) |
| V5-D14 | Runtime / Motion | 0 video clips, 0 real V4 Android/TV/Wear/Foldable captures | Critical | Recover `Pixel_10_Pro_XL`, install & capture real TV + Wear AVDs, record actual motion clips | Queued (V5.4/V5.6/V5.7) |
