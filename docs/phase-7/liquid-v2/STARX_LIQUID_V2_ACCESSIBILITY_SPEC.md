# StarX Liquid V2 — Accessibility Specification (WCAG 2.2 AA Target)

**Status:** Design Approval Gate (`awaiting-owner-approval`) | **Updated:** 2026-12-27 | **Baseline Note:** Native runtime accessibility audits remain scheduled post-approval during native implementation.

## 1. Visual Contrast & Optical Safety
- **Primary text:** `>= 16.9:1` dark (`#F2F4F8` on `#101217`), `>= 18.2:1` light (`#11151C` on `#FFFFFF`).
- **Secondary & muted text:** Dark muted `#8490A2` (`~5.7:1` on `#101217`, `~4.9:1` on `#1C202A` hover), Light muted `#5B6575` (`~5.9:1` on `#FFFFFF`, `~5.0:1` on `#ECEFF4` hover) — all meet **WCAG 2.2 AA** normal-text `4.5:1` across resting AND hover surfaces.
- **Glass Foreground Protection:** Text never sits directly on un-dimmed complex wallpaper or bright refraction ridges; StarX Frost (`72–78%` matte fill) guarantees high legibility on menus, dialogs, palettes, and sheets.
- **High Contrast Themes:** Dedicated `HC Dark` (`#000000` / `#FFFFFF` / `#72FFD3`) and `HC Light` (`#FFFFFF` / `#000000` / `#00553A`) remove all blur/translucency and enforce solid `1px` borders.
- **Reduced Transparency Modes:** Themes `#7` and `#8` swap every Crystal/Frost surface to opaque Obsidian/Porcelain while retaining full hierarchy.

## 2. Target Sizes & Ergonomics
- **Touch devices (Phone, Tablet, Foldable, Chromebook touch):** Minimum interactive target **`48×48dp`** (`44×44pt` on iOS/watchOS) with `>= 8dp` spacing between destructive and primary actions.
- **Desktop pointer controls:** Minimum `30–34px` visible pill (`24px` compact window button sits inside `34px` capsule hover strip with generous horizontal padding); full keyboard alternative always present.
- **Zero-Truncation Rule:** Approval cards, notifications, and escalation summaries wrap cleanly across `320px`, `390px`, `700px`, and `1440px` — never ellipsis-clipped on actionable decisions!

## 3. Keyboard, Focus & Non-Visual Parity
- **Full Keyboard Access:**
  - `Ctrl+K` / `⌘K` — Command Palette
  - `Shift+A` — Categorized App Launcher *(disabled automatically while focus is inside any text input or editor — WCAG 2.1.4!)*
  - `Ctrl+1..7` / `⌘1..7` — Jump to primary dock modules
  - `Alt+Shift+T` — Reveal/hide top-edge window control capsule (never traps users in fullscreen!)
  - `Esc` — Always closes active modal, drawer, palette, or reveal bar and restores prior focus
- **Visible Focus Indicator:** `2px` solid accent outline with `2px` offset (`>= 3:1` non-text contrast against surrounding canvas). Never `outline: none` without replacement.
- **Workforce Routing Map Fallback:** `Flagship E1` Bezier routing map **always** provides an adjacent **`E2` Accessible Directory Table** toggle exposing identical inspect/approve actions via standard keyboard table semantics.
- **Chart Data Fallback:** Every canvas chart includes a `Table` toggle exposing exact tabular numbers.

## 4. Color-Blind Safety & Non-Color Cues
- Every status badge combines **distinct label text + shape/position cue + color** (e.g., emerald solid dot `Active`, amber dashed ring + left rail `Approval`, red exclamation `Failed`, neutral pill `Not enabled`).
- Never communicate risk level, sync status, or connection health by hue alone.

## 5. Motion & Vestibular Safety
- Honors OS `prefers-reduced-motion` / Android `ANIMATOR_DURATION_SCALE = 0` / iOS `Reduce Motion`.
- Suspends all continuous ambient loops (Core breath, ring spin, routing dash pulse, TV drift) and swaps spring/liquid transitions for `100–120ms` opacity fades.

## 6. Screen Reader Semantics & Dynamic Type
- Semantic roles: `navigation` (dock), `tablist`/`tab` (segmented controls), `switch` (toggles), `dialog` (Frost modals), `table` (CRM, Orders, Directory), `aria-live="polite"` (sync/toast), `aria-live="assertive"` (critical errors).
- Mandatory labels on all 17 module icons, center Intelligence Core bridge (announcing live observable state, e.g. `"StarX Intelligence — awaiting approval"`), and window-control icons.
- Dynamic font scaling (`0.85x–2.0x`) tested structurally in prototype with wrapping flex/grid layouts (native TalkBack/VoiceOver/Narrator runtime audits required post-approval).
