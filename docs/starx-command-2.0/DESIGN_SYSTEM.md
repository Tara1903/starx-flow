# StarX Command 2.0 — Spatial Command Design System

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
**Creative Identity:** **Spatial Command** — StarX Flow's neutral graphite + emerald spatial operating environment reconciled with `src/styles/liquid-emerald.css` and `src/lib/consoleSurface.ts` (never a conflicting second design system!).

---

## 1. Typography & Color Reconciliation

| Element | Definitive Spec | Repo Current State (`src/app/layout.tsx:2`, `liquid-emerald.css`) | Resolution |
|---|---|---|---|
| Sans Font | Geist | `Inter_Tight` (`--font-sx-sans`), `Inter` (`--font-inter`) loaded; **`Geist` sans NOT imported** | Load `Geist` (`next/font/google`, scoped to `/command`) **OR** retain `--font-sx-sans` (`Inter_Tight`) to avoid extra font weight — explicitly flagged for founder choice in `ADR-003`. |
| Mono Font | Geist Mono | **`Geist_Mono` (`--font-sx-mono`) already loaded!** | Reuse `var(--font-sx-mono)` + `.tabular-nums` for all metrics, IDs, logs, timestamps, versions, diagnostics. |
| Dark Foundation | Neutral graphite | `--sx-canvas #090B0F`, `--sx-canvas-alt #0D1117`, `--sx-surface #11151C`, `--sx-raised #191F28`, `--sx-border #252D37` | Authoritative shared tokens (`CONSOLE_*`). |
| Light Theme | Supported parity | `html:not(.dark)`: `#F7F8FA` / `#FFFFFF` / `#111827` | Preserve light/dark parity using semantic tokens (no hardcoded `text-white`/`bg-[#...]`). |
| Emerald Accent | `#10B981` / `#34D399` | `--sx-action #10B981`, `--sx-selected #34D399` | Exact match! |
| Semantic Status | Warning / Error / Info | `--warning #F59E0B`, `--error #EF4444`, `--information #38BDF8` | Reuse `CONSOLE_BADGE_{LIVE,WARN,DANGER,INFO,MUTED}`. |

**Design Consistency Gate (`scripts/audit-design-consistency.ts` inside `npm run lint`):** Zero banned dark hexes, zero `blur-[>=100px]` blobs, paired `-webkit-backdrop-filter` / `WebkitBackdropFilter`, `tabular-nums` everywhere numeric. Zero WebGL on operational screens; flagship 3D public website remains strictly untouched!

---

## 2. Exact Twelve-Division Navigation Shell (`CommandShell.tsx`)

Extends existing `src/components/shared/ConsoleSidebar.tsx` (`68px` ↔ `252px` + mobile drawer), showing **only** items the caller holds `*.read` permission for. Zero omitted or merged divisions:

1. **Global Command Center** (`/command`)
2. **Intelligence Control** (`/command/intelligence-control`)
3. **Secure Credential Vault** (`/command/vault`)
4. **Website & Content** (`/command/website`)
5. **Commercial & Financial** (`/command/commercial`)
6. **Customer & Workspace** (`/command/customers`)
7. **Growth, Sales & Marketing** (`/command/growth`)
8. **Infrastructure & Reliability** (`/command/infrastructure`)
9. **Integration & Developer Platform** (`/command/integrations`)
10. **Platform Configuration & Automation** (`/command/platform-config`)
11. **Security, Governance & Compliance** (`/command/security`)
12. **StarX Executive Intelligence** (`/command/executive`)

### Top Bar Controls
- Breadcrumbs + Environment Pill (`PROD` / `PREVIEW` / `LOCAL`)
- Unified **Global Search / Command Palette (`Ctrl/Cmd+K`)** — fixes `AdminToolbar.tsx:60-69` collision with `CommandCenter.tsx`!
- **Founder Context Switcher** (`Platform Command` ↔ `Command Workspace` ↔ authorized `Workspace` ↔ active `Support Grant` w/ countdown TTL)
- Real **Notification Center** (`/api/command/notifications`, replacing static `"Database sync verified"`)
- **Step-Up Status** + Operator Profile / Security Menu + Light/Dark toggle

### Unmistakable Context Banners
- **Platform Command:** 2px emerald top edge accent + `"Platform Command"` pill.
- **Command Workspace (Domain A internal):** Standard workspace shell + `"Return to Command"` switcher.
- **Support Access:** Persistent amber banner naming target workspace, reason, TTL countdown, `"End Session"`.
- **Read-Only / Auditor:** Info pill + disabled mutation triggers with explanatory tooltips.
- **Elevated / Step-Up Active:** Red-tinted countdown `"Elevated · 8m left"` + `"Lock Now"`.

---

## 3. Spatial Work Surfaces (Task-Matched, Anti-Template)

| Task Complexity | Required Surface | Example |
|---|---|---|
| Executive monitoring | Spatial Overview Canvas | Div 01 Command Center, Div 08 Infra Overview |
| High-density records | Solid-surface `CommandDataTable` (`ResponsiveDataTable` + saved views + formula-safe CSV) | Customers, Subscriptions, Audit, Fleet Jobs, Webhooks |
| Quick inspection | Slide-over `GlassSheet` drawer | Audit diff, Job summary, Webhook metadata, Customer snapshot |
| Multi-step workflows | Full-page dedicated workspace | Div 03 Credential Rotation, Div 04 Page Editor, Div 05 Price Publish, Div 08 Incident Detail |
| Side-by-side comparison | Split Comparison / Diff View | Config versions, Website drafts vs published, Pricing impact preview |
| Chronological events | Vertical `Timeline` (`SpatialPrimitives`) | Incident events, Fleet attempts, Support grant history |
| AI reasoning & approval | Glass-accented Executive Console + Sealed Approval Card | Div 12 Executive Intelligence (Facts/Estimates/Inferences/Missing/Actions) |

**Liquid Glass Restraint:** Reserve translucency for navigation, overlays, `Ctrl/Cmd+K` palette, context switcher, and selected Executive surfaces. Keep **solid readable surfaces** for dense tables, code/JSON diffs, and logs.

---

## 4. Honest States, Motion & Responsive Priorities
- **Required States on Every View:** `Loading` (`GlassSkeleton`), `Empty` (`EmptyState`), `Unavailable` (explicit dashed surface + reason — **never `0`**!), `Degraded` (stale/partial warning), `Error` (sanitized + `correlationId` + retry), `Forbidden` (required permission key).
- **Motion:** Reuse `src/lib/motionVariants.ts` (text opacity `>= 0.90`, `<MotionConfig reducedMotion="user">`, honors `prefers-reduced-transparency` / `prefers-contrast: more` / `forced-colors`).
- **Responsive:** Desktop primary; laptop compact; tablet icon rail; **mobile** prioritizes Alerts, Incidents, Monitoring, Approvals, **Executive Intelligence**, Global Search, Record Inspection, and essential emergency actions.
- **Visual Acceptance:** Actual Playwright browser screenshots inspected across all 12 divisions (desktop, laptop, mobile) rejecting excessive card nesting, fake charts, placeholder buttons, unreadable glass, or broken alignment.
