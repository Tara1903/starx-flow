# Workspace Architecture (`Spatial Workspace 2.0`)

## 1. Shell Structure (`src/screens/dashboard/DashboardLayout.tsx`)
- **Strict Boundary:** Zero public Liquid Glass navbar, zero custom cursor overrides, zero WebGL decorative canvases inside `/dashboard`, `/setup`, `/admin`, `/login`, `/signup`.
- **Left Operational Sidebar (`DashboardSidebar.tsx` + `ConsoleSidebar.tsx`):**
  - Neutral graphite surface (`#0D1117` dark / `#F0F2F5` light), subtle border (`#252D37` / `#E7EBEF`).
  - Expanded width `248px` (within `232–260px`), collapsed icon rail `68px` (within `64–72px`) with accessible tooltips and `aria-current="page"`.
  - Brand mark + Workspace switcher/badge at top; grouped modules (`Workspace`, `Intelligence`, `Customers`, `Operations`, `Insights`, `Administration`) filtered by actual authorization (`salesOpsEnabled`, role/billing permissions); compact footer (`Command Palette ⌘K`, `Light/Dark/System` theme switcher, user profile & sign out).
- **Contextual Header (`DashboardTopBar.tsx`):**
  - Compact `56px` bar (`48–64px`) displaying route breadcrumb/title, workspace context pill, Command Center (`⌘K`) trigger, notifications, theme toggle (`Light / Dark / System`), and contextual primary action without duplicating headers inside module bodies.
- **Main Content Region:** Full-width operational layout (`max-width: 1600px` for dense data modules, focused readable width for Settings/Team/Billing).
