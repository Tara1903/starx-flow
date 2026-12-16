# Native Mobile Design System (`mobile/`)

## 1. Neutral Graphite + Crisp Light Palette (`Color.kt`, `Theme.kt`)
- Dark Palette: Canvas `#090B0F`, Secondary `#0D1117`, Primary Surface `#11151C`, Elevated Surface `#191F28`, Subtle Border `#252D37`, Active Border `#394554`, Primary Text `#F1F5F9`, Secondary Text `#9CA9B8`, Muted Text `#778494`, Brand Emerald `#34D399` / Bright `#00F5A0` (retained strictly for primary actions, active nav selection, positive status, and AI accent).
- Light Palette: Canvas `#F7F8FA`, Secondary `#F0F2F5`, Primary/Elevated Surface `#FFFFFF`, Subtle Border `#E7EBEF`, Active Border `#DDE3E9`, Primary Text `#111827`, Secondary Text `#64748B`, Muted Text `#8491A0`, Action Emerald `#087F5B`, Selected Surface `#DDF4EA`.
- Preserves `StarXThemeMode` (`SYSTEM`, `DARK`, `LIGHT`) and Material 3 `ColorScheme` mapping.

## 2. Navigation & Screen Architecture
- Keep native Material / Compose navigation (`App.kt`: Dashboard, Inbox, Calendar, CRM, More sheet + deep links), edge-to-edge system bars, `navigationBarsPadding()`, and `statusBarsPadding()`.
- Refine `GlassSurface` tiers in `Components.kt` to calm neutral borders (`1.dp`) with emerald accent reserved for selected/focal interactions.
- Verify Android compilation + unit/contract tests via `./gradlew.bat` (iOS runtime remains unverified on Windows host and will be explicitly reported as unverified on Windows).
