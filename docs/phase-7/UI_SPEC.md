# StarX Flow Phase 7 — Native UI Design Contract (`UI_SPEC.md`)

**Methodology:** Synthesizes installed skills `frontend-design`, `design-system-starter`, `design-taste-frontend`, `accessibility`, `apple-design` (`liquid-glass.md` two-layer discipline), `gsd-ui-phase`, and `gsd-ui-review`. Zero cloning of proprietary Apple UI, SF Pro, or SF Symbols on non-Apple platforms.

## 1. Visual Thesis & Signature Element
- **Product & Audience:** StarX Flow — AI Business Operating System for customer-facing business owners, operators, and support teams managing conversations, CRM, calendar, orders, AI workforce, and autonomous operations across 13 device classes.
- **Single Point of View:** Quiet, razor-sharp operational clarity anchored by a **two-layer volumetric optical shell**:
  - **Functional layer (StarX Liquid Glass):** Reserved strictly for floating navigation capsule/rail/sidebar, top utility chrome, `Ctrl+K` / `Cmd+K` command palette, context menus, active segmented selector, and transient modal sheets. Uses rounded-rect SDF refraction (`sdRoundBox`), edge-localized RGB chromatic dispersion, Fresnel rim glow, directional specular highlight driven by pointer/interaction angle, and spring-physics morphing.
  - **Content layer (Opaque Precision Surfaces):** Dashboards, KPI tiles, Inbox transcripts, CRM tables, Knowledge Base documents, Orders/Creem Billing, and Settings forms render on calm, high-contrast solid surfaces (`#0F1412` Dark / `#FFFFFF` Light) — never muddying data inside translucent cards!
- **One Bold Signature:** Animated active navigation pill morphing seamlessly inside a floating StarX Liquid capsule/rail with live pointer-reactive lighting and subtle emerald-cyan edge caustic (disabled under Reduced Motion / Reduced Transparency).

## 2. Token Contract (WCAG 2.2 AA Verified in `StarXLiquidTokensTest`)
- **Dark Mode:** Canvas `#070A09` · Content `#0F1412` · Elevated `#171E1B` · Hairline `#24302B` · Text Primary `#F2F6F4` (`16.8:1`) · Secondary `#B8C6BF` (`10.2:1`) · Muted `#8EA197` (`6.4:1`) · Accent `#10B981` / `#34D399` (`onAccent #04261B`).
- **Light Mode:** Canvas `#F5F7F6` · Content `#FFFFFF` · Elevated `#ECF1EF` · Hairline `#D5DED9` · Text Primary `#0F1C16` (`16.9:1`) · Secondary `#384B42` (`8.9:1`) · Muted `#52665D` (`5.9:1`) · Accent `#047857` / `#06634A` (`onAccent #FFFFFF`).
- **Semantic Status (never color alone — always paired with icon + text label):** Success Emerald, Warning Amber, Error Coral, Info Spatial Cyan.
- **Typography:** Clean sans-serif stack (`Segoe UI`/`Inter` on Desktop, system sans on Android/iOS), strict hierarchy (`24sp` screen title, `16sp` section heading, `13–14sp` body, `11–12sp` metadata), **tabular numerals** for revenue/KPI/conversion figures, max line length `< 80` chars.
- **Spacing & Targets:** 4dp base grid (`4/8/12/16/24/32`), minimum `48dp` touch target on mobile/tablet, `32dp` minimum pointer target on desktop, visible emerald focus rings for keyboard/D-pad traversal.

## 3. Adaptive Five-Width-Class Shell
- **`COMPACT` (`< 600 dp`, Phone):** Top compact bar + scrollable content + floating StarX Liquid capsule bottom dock (5 primary destinations + expandable sheet).
- **`MEDIUM` (`600–839 dp`, Large Phone / Portrait Foldable):** Floating StarX Liquid navigation rail (left) + single primary pane with slide-over detail.
- **`DUAL_PANE` (`840–1199 dp`, Tablet / Unfolded Foldable):** Rail + primary list pane + detail pane (Inbox, CRM, Workforce, Knowledge).
- **`EXPANDED` (`1200–1599 dp`, Laptop / ChromeOS):** Collapsible StarX Liquid sidebar (grouped: Operations, Intelligence, Growth, System) + global `Ctrl+K` command bar + multi-pane workspace.
- **`DESKTOP_PRO` (`>= 1600 dp`, Desktop Monitor):** Full sidebar + workspace + optional contextual inspector panel.

## 4. Mandatory States Per Vertical
Every Business OS destination explicitly renders and handles: **Loading** (skeleton/shimmer respecting reduced motion), **Populated** (live backend contract), **Empty** (actionable guidance + primary CTA), **Error** (actionable message without blaming the user + retry), **Offline** (cached timestamp badge + allowlisted outbox indicator), **Permission/Entitlement Gated** (RBAC / Creem plan upgrade prompt via system browser), and **Accessible Semantics** (role, state, live announcements, keyboard shortcuts).

## 5. Copy & Micro-Interaction Discipline
- Active verb + object buttons (`"Open checkout"`, `"Approve challenge"`, `"Revoke device"`, `"Retry sync"`).
- No template clichés, no decorative `01/02/03` on non-sequences, no violet/lavender accents, no `"Polar"` references (`Creem` is sole MoR).
- Spring physics (`80–160ms` press, `250–380ms` pill morph, `180–280ms` palette/menu) suspended when idle, offscreen, or under Reduced Motion.
