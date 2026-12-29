# StarX Liquid V3 — Theme & Personalization System

## 1. Seven Built-In Theme Modes
| Mode (`data-theme`) | Canvas | Content Surface | Primary Ink | Muted Ink (Hover Safe) | Use Case |
|---|---|---|---|---|---|
| `dark` *(Default)* | `#08090C` | `#0F1116` | `#F2F4F8` | `#8490A2` (`≥5.03:1`) | Flagship Obsidian Dark |
| `light` | `#F1F2F5` | `#FFFFFF` | `#11151C` | `#5B6575` (`≥5.11:1`) | Flagship Porcelain Light |
| `oled` | `#000000` | `#090A0D` | `#F2F4F8` | `#8490A2` | Void OLED (TV 10ft & battery saving) |
| `hc-dark` | `#000000` | `#060606` | `#FFFFFF` | `#D8D8D8` | High-Contrast Dark (personal accents blocked) |
| `hc-light` | `#FFFFFF` | `#FFFFFF` | `#000000` | `#2A2A2A` | High-Contrast Light (personal accents blocked) |
| `rt-dark` | `#08090C` | `#0F1116` | `#F2F4F8` | `#8490A2` | Reduced-Transparency Dark (opaque floating chrome) |
| `rt-light` | `#F1F2F5` | `#FFFFFF` | `#11151C` | `#5B6575` | Reduced-Transparency Light (opaque floating chrome) |

## 2. Locked Semantic Colors vs Personal Accents
- **Personal Accents (`5`):** `Emerald` (default), `Ocean Cyan`, `Sky`, `Amber`, `Titanium`. Each overrides `--accent`, `--accent-ink`, `--accent-text`, `--accent-soft`, and `--accent-line` in **both** Dark and Light modes.
- **High-Contrast Protection:** `html:not([data-theme="hc-dark"]):not([data-theme="hc-light"])` blocks personal accents in HC modes so mandatory HC palettes stay untouched.
- **Semantic Status Lock:** `--ok`, `--warn`, `--err`, `--err-bg`, and `--info` are **never** overridden by personal accents (`OK` stays green, `Warn` stays amber, `Error/Destructive` stays crimson).

## 3. All 15 Personalization Studio Controls (`e-personalization-studio-{dark,light}`)
1. Theme mode selector (`Light Porcelain`, `Dark Obsidian`, `System Auto`, `True OLED`, `HC Dark`, `HC Light`, `Reduced Transp.`, `Custom Theme`).
2. Scheduled theme switch (`19:00 → Dark`, semantic `role="switch"` toggle).
3. 5 personal accent swatches with explicit locked-semantic note.
4. Layout Density (`Compact` / `Comfortable` / `Spacious`).
5. Icon Theme (`Color` / `Mono` / `Tinted`).
6. Optical Material (`Frosted` default / `Crystal` / `Solid`).
7. Transparency intensity (`100%` owner default) & Apparent Thickness (`57%` owner default).
8. Snell Refraction slider (`70%` owner default, semantic `<input type="range">`).
9. Animation Speed slider (`65%`).
10. Elasticity / Bounce slider (`25%`).
11. Spatial Depth slider (`75%`).
12. Liquid Morph slider (`85%`).
13. Font Scale (`100%` default, target range `90%–125%`, native OS up to `200%`).
14. Dock Position (`Bottom` / `Left` / `Right`) & Wallpaper Source (`Mineral` / `Solid` / `Upload`).
15. Per-workspace preset persistence + `Export JSON` + `Reset defaults` + Live glass preview with theme-aware backdrop (`starx-porcelain-light-study.jpg` on Light / `starx-crystal-dark-study.jpg` on Dark) and frosted semantic badge pill.
