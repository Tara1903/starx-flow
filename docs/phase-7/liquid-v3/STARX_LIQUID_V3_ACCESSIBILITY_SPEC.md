# StarX Liquid V3 — Accessibility & Semantic Safety Specification

## 1. Contrast Verification (WCAG 2.2 AA Targets)
| Token / Control | Dark Ratio | Light Ratio | Result |
|---|---|---|---|
| `--ink-primary` on `--surface-content` | `#F2F4F8` / `#0F1116` (`≥17:1`) | `#11151C` / `#FFFFFF` (`≥18:1`) | PASS |
| `--ink-muted` on hover surface | `#8490A2` / `#1C202A` (`5.03:1`) | `#5B6575` / `#ECEFF4` (`5.11:1`) | PASS |
| `.btn-err` (Pass 2 Fixed) | `#FFFFFF` / `#DC2626` (`4.83:1`) | `#FFFFFF` / `#B91C1C` (`6.47:1`) | PASS |
| `agentAvatar()` (Pass 2 Light Themed) | Pastel on dark (`≥6.5:1`) | `#066C51` `6.4:1`, `#A16207` `4.9:1`, `#0E7490` `5.4:1`, `#0369A1` `5.9:1`, `#334155` `10.3:1` | PASS |
| `intelligenceCore()` Light palette | Dark neon on dark | Deep mineral (`#066C51`, `#0369A1`, `#6D28D9`, `#B91C1C`) | PASS |
| Semantic pill badges on photo preview | Frosted pill backing | Solid/frosted white pill backing (`e-personalization-studio-light.png`) | PASS |
| Minimum UI font size | `10px` floor (except watermark) | `10px` floor (`20px` Y-axis on 10ft TV) | PASS |

## 2. Keyboard, Focus & Semantic HTML (Pass 2 Fixed)
- Global `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`.
- All interactive controls use `<button type="button">`, `<input type="range">` with `<label for>`, `<button role="switch" aria-checked>`, and explicit `aria-label` on icon-only controls (`window`, `bell`, `dock`, `accent swatches`).
- Hidden accessible `<label>` elements bind readonly preview inputs (`auth-email`, `studio-prompt`).
- Current dock route sets `aria-current="page"`.

## 3. OS Preference Media Queries (`starx-v3-core.css`)
- **`@media (prefers-reduced-motion: reduce)`:** Clamps **all** CSS animations and transitions (`0.01ms`) and suppresses waveform oscillation (`motion/starx-liquid-v3-reduced-motion.mp4` demonstrates instant skeleton→chart, sheet, and theme swaps).
- **`@media (prefers-reduced-transparency: reduce)`:** Removes `backdrop-filter` and switches floating `.mat-crystal` / `.mat-frost` to opaque `--surface-raised`.
- **`@media (prefers-contrast: more)`:** Boosts hairline and strong border tokens to crisp high-contrast values.

## 4. Non-Color State Encoding & Safety Guards
- Every status indicator pairs **color + text label + distinct shape/dot/dash** (`h-mod-states-14.png`, `g-intelligence-5x10-matrix.png`).
- **Companion Watch accidental-tap guard:** Both Wear OS and Apple Watch require `Hold to review` + `"Open Phone to approve"` — zero one-tap irreversible execution on wrist.
- **TV monitoring-only:** D-Pad / Siri Remote wallboards cannot execute destructive or payment actions.

## 5. Pending Post-Approval Native Accessibility Audits
- Full TalkBack (Android), VoiceOver (iOS/macOS/tvOS/watchOS — requires macOS host), NVDA & Windows Narrator traversal.
- True OS `200%` Dynamic Type / Font Scale wrapping across all 21 native Compose screens.
- Hardware D-Pad focus graph and rotary crown scrolling validation on physical/AVD devices.
