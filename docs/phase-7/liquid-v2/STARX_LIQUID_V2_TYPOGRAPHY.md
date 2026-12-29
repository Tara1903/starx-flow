# StarX Liquid V2 — Typography System

**Status:** Design Approval Gate (`awaiting-owner-approval`) | **Updated:** 2026-12-27 | **Baseline Code Checkpoint:** `f99e8568ecdf91be623ae3fcf911ef44626d0721`

## 1. Type Families (100% Offline Bundled SIL OFL 1.1)
| Role | Family | Static Weights Bundled | Source in Repo | License |
|---|---|---|---|---|
| **Display & Headings** | `Space Grotesk` | `400`, `500`, `600`, `700` | `mobile/design-system/src/commonMain/composeResources/font/space_grotesk_*.ttf` | SIL OFL 1.1 |
| **UI Body & Controls** | `Geist Sans` | `400`, `500`, `600`, `700` | `.../geist_sans_*.ttf` | SIL OFL 1.1 |
| **Technical / Codes / Logs** | `Geist Mono` | `400`, `500` | `.../geist_mono_*.ttf` | SIL OFL 1.1 |

Total static bundle weight: ~280 KB (10 files; old variable TTFs removed in V5). Zero runtime CDN fetches.

## 2. Why V2 Calms V5 Display Weights
V5 swung from flat `400` weights in V4 to aggressive `600/700` display slams that felt loud next to quiet optical glass. V2 adopts Leica/Dieter Rams editorial restraint:
- **Hero Display / KPI Monument / Page Titles / Section Titles:** `Space Grotesk 500` (with `400` allowed on editorial subtitles and `600` reserved exclusively for tiny high-legibility badges or active state labels where contrast benefits).
- **Tight optical tracking** (`-0.028em` at 38–42px, `-0.022em` at 28px, `-0.012em` at 15px) keeps wide geometric forms crisp and architectural.
- **Tabular lining numerals (`tnum`)** are mandatory on every KPI, currency, timestamp, latency, table column, and countdown badge.

## 3. Canonical Scale Table
| Token | Family | Size | Line Height | Weight | Tracking | Notes |
|---|---|---|---|---|---|---|
| `heroDisplay` | Space Grotesk | `40px` (`38–42px` fluid) | `1.08` | `500` | `-0.028em` | Auth hero, splash, marketing-free greeting |
| `kpiMonument` | Space Grotesk | `42–48px` (`84px` TV) | `1.00–1.05` | `500` | `-0.028em` | `tnum`; single focal metric per horizon |
| `pageTitle` | Space Grotesk | `28px` (`22–24px` phone) | `1.12` | `500` | `-0.022em` | Module titles |
| `sectionTitle` | Space Grotesk | `15px` | `1.25` | `500` | `-0.012em` | Zone headings (`AI Workforce`, `Upcoming`) |
| `kpiInline` | Space Grotesk | `22–26px` | `1.15` | `500` | `-0.020em` | `tnum`; hairline ledger metrics |
| `body` | Geist Sans | `13.5px` (`13–14px`) | `1.50` | `400` | `0em` | Threads, briefs, descriptions |
| `uiControl` | Geist Sans | `12px` | `1.00–1.20` | `500` | `0em` | Buttons, dock tooltips, pills |
| `label` | Geist Sans | `11.5px` | `1.35` | `500` | `0em` | Metric labels, secondary metadata |
| `eyebrow` | Geist Sans | `10px` | `1.20` | `500` | `+0.080em` | ALL CAPS section cues only |
| `mono` | Geist Mono | `11.5px` | `1.40` | `400` | `0em` | Order IDs (`SX-4093`), 8-char codes, timezones, shortcuts |

## 4. Density Multipliers
- **Compact (`0.88x`):** Spacing tightens (`gap: 10px`, `pad: 9px`), font sizes keep **minimum `11px` floor** on readable labels (never shrink below `10px` eyebrow).
- **Comfortable (`1.00x` default):** Standard table above; touch controls `>= 48dp` on touchscreens.
- **Spacious (`1.14x`):** Generous padding (`gap: 20px`, `pad: 17px`) for executive reading and tablet/laptop viewing.
- **Dynamic Font Scaling:** Supports OS `fontScale` from `0.85x` to `2.0x` using flexible wrapping rows (never fixed pixel heights on text cards!).

## 5. Glyph Safety & Multilingual Fallback
- **Subset Defect Caught & Prevented:** The bundled Fontsource Latin subset omits `→` (`U+2192`) and select geometric arrows/boxes (`□`, `↗`). V2 forbids raw Unicode arrow glyphs in UI chrome; all directional arrows, chevrons, checkmarks, and window-control glyphs (`—`, `□`, `×`) render as **crisp inline vectors** (`SVG` in prototype; Compose `ImageVector` / `SF Symbols` in native).
- **Multilingual Fallback:** Non-Latin scripts (Devanagari, Arabic RTL, CJK, Cyrillic) fall back seamlessly to platform system UI faces (`Noto Sans` / `SF Pro` / `Segoe UI Variable`) with matching optical weight and baseline metrics.
- **Reference Sheet:** `renders/system-typography-scale.png` (`Interactive design prototype — NOT native app`).
