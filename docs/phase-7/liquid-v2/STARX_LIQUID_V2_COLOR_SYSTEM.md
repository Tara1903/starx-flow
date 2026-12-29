# StarX Liquid V2 — Color System, 8 Theme Modes & 5 Accents

**Status:** Design Approval Gate (`awaiting-owner-approval`) | **Updated:** 2026-12-27 | **Baseline Code Checkpoint:** `f99e8568ecdf91be623ae3fcf911ef44626d0721`

## 1. Critical Fix Over V5
V5 Light mode carried an unmistakable **saturated blue-green gradient wash** across the workspace background, fighting text legibility and diluting the brand accent. V2 replaces it with **StarX Porcelain (`#F2F3F6` neutral mineral paper + crisp `#FFFFFF` content)**, restricting ambient daylight warmth to subtle studio key lighting (`<= 3.2%` alpha brand bounce only near the bottom edge). Dark mode stays pure **neutral carbon Obsidian (`#090A0D` / `#101217`)** with zero neon green canvas wash.

## 2. Core Theme Surface Tokens
| Role | Obsidian Dark (Default) | Porcelain Light (Default) | Void OLED | HC Dark | HC Light |
|---|---|---|---|---|---|
| Canvas | `#090A0D` | `#F2F3F6` | `#000000` | `#000000` | `#FFFFFF` |
| Content Surface | `#101217` | `#FFFFFF` | `#090A0D` | `#070707` | `#FFFFFF` |
| Raised Surface | `#151820` | `#F8F9FB` | `#0F1116` | `#121212` | `#F3F4F6` |
| Hover Surface | `#1C202A` | `#ECEFF4` | `#171A22` | `#222222` | `#E5E7EB` |
| Hairline Divider | `rgba(255,255,255,0.078)` | `rgba(17,24,39,0.085)` | `rgba(255,255,255,0.11)` | `#B8B8B8` | `#444444` |
| Strong Border | `rgba(255,255,255,0.14)` | `rgba(17,24,39,0.15)` | `rgba(255,255,255,0.22)` | `#FFFFFF` | `#000000` |
| Primary Ink | `#F2F4F8` | `#11151C` | `#F2F4F8` | `#FFFFFF` | `#000000` |
| Secondary Ink | `#A6B0BF` | `#485261` | `#A6B0BF` | `#EFEFEF` | `#111111` |
| Muted Ink | `#8490A2` | `#5B6575` | `#8490A2` | `#D4D4D4` | `#2A2A2A` |

## 3. All 8 Theme Modes
1. **Obsidian (Dark Default):** Calm neutral carbon studio; selective Crystal glass.
2. **Porcelain (Light Default):** Neutral mineral paper; studio daylight key light; zero blue-green wash.
3. **Void (True OLED):** Pure `#000000` pixel-off savings for OLED phones and 10-ft TV.
4. **High Contrast Dark:** Pure `#000000`, `#FFFFFF` ink & borders, `#72FFD3` accent, zero translucent blur (`>= 11:1` primary contrast).
5. **High Contrast Light:** Pure `#FFFFFF`, `#000000` ink & borders, `#00553A` accent, zero translucent blur.
6. **System Auto:** Follows OS light/dark schedule seamlessly with 240ms surface luminance cross-fade.
7. **Reduced Transparency Dark:** Matte solid `#151820` replaces Crystal/Frost refraction for users disabling transparency.
8. **Reduced Transparency Light:** Matte solid `#FFFFFF` with crisp `1px` rules replaces Crystal/Frost refraction.

## 4. Five Approved Accent Palettes (Dark / Light Verified Pairs)
| Accent | Dark Fill | On-Dark-Fill Ink | Light Fill | On-Light-Fill Ink | Role |
|---|---|---|---|---|---|
| **Emerald** *(Default Brand — D-L05)* | `#4ADEA5` | `#04110B` | `#067659` | `#FFFFFF` | Primary StarX brand accent |
| **Ocean** | `#22D3EE` | `#04161A` | `#0E7490` | `#FFFFFF` | Optional workspace theme |
| **Sky** | `#38BDF8` | `#04141F` | `#0369A1` | `#FFFFFF` | Optional workspace theme |
| **Violet** | `#A78BFA` | `#140B29` | `#6D28D9` | `#FFFFFF` | Optional workspace theme |
| **Titanium** | `#CBD5E1` | `#090D14` | `#334155` | `#FFFFFF` | Minimal monochrome workspace |

## 5. Semantic Status Colors (Paired with Shape/Label — Never Color Alone)
| Meaning | Dark | Light | Companion Cue |
|---|---|---|---|
| Success / Synced / Active | `#4ADEA5` | `#067659` | Solid dot + `"Active"` / `"Paid"` / `"Synced"` |
| Warning / Approval Gate | `#F2C067` (ink `#1C1300`) | `#A16207` (ink `#FFFFFF`) | Dashed ring / amber left rail + `"Approval"` / `"Unpaid"` |
| Error / Failed | `#F87171` | `#B91C1C` | Exclamation vector + `"Failed"` / retry CTA |
| Info / Queued / Simulation | `#7CC4FA` | `#0369A1` | Info dot + `"Queued"` / `"Human approval required"` |
| Disabled / Not Enabled | `#8490A2` | `#5B6575` | Neutral pill + `"Not enabled"` |

## 6. Contrast Calculations (Primary Text on Core Surfaces)
*(Calculated analytically from sRGB relative luminance — native rendering must re-verify composited pixels post-implementation)*
- Dark primary `#F2F4F8` on `#101217`: **~16.9:1** (AAA).
- Dark secondary `#A6B0BF` on `#101217`: **~8.5:1** (AAA).
- Dark muted `#8490A2` on `#101217`: **~5.7:1**; on `#1C202A` hover: **~4.9:1** (AA pass).
- Light primary `#11151C` on `#FFFFFF`: **~18.2:1** (AAA).
- Light secondary `#485261` on `#FFFFFF`: **~7.9:1** (AAA).
- Light muted `#5B6575` on `#FFFFFF`: **~5.9:1**; on `#ECEFF4` hover: **~5.0:1** (AA pass).
- Dark primary button `#04110B` on `#4ADEA5`: **~11.6:1** (AAA).
- Light primary button `#FFFFFF` on `#067659`: **~5.6:1** (AA pass).
- Reference Sheet: `renders/system-themes-8-and-5-accents.png`, `renders/v5-vs-v6-light-mode.png`.
