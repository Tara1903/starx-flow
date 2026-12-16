# Adaptive Optical Navigation 2.0 Specification (`src/components/Navbar.tsx`)

## 1. Information Architecture (Zero Dropdowns / Zero Mega Menus on Desktop)
- Brand Logo (`/`): Original StarX Flow mark + wordmark (`StarXBrandMark`).
- Primary Desktop Direct Links (no chevrons, no arrows, no dropdown panels):
  1. `Product` -> `/product` (parent hub linking Business OS, AI Workforce, Unified Inbox, CRM, Calendar/Bookings, Automation, Orders/Tasks, Analytics, Knowledge, Mobile App `/app`, How It Works)
  2. `Solutions` -> `/industries` (parent hub exposing all 19 categories / 153 types and dedicated industry pages)
  3. `Integrations` -> `/integrations` (truthful live vs pending approval integrations directory)
  4. `Pricing` -> `/pricing` (canonical plans, Single Platform, add-ons, allowances, FAQ)
  5. `Company` -> `/company` (parent hub connecting About `/about`, Security & Trust `/security`, Contact `/contact`, Resources `/resources`, Interactive Demo `/demo`, Privacy `/privacy`, Terms `/terms`)
- Right Account Region:
  - Logged out: `Sign in` (`/login`) + `Start free trial` (`/signup`)
  - Logged in: `Workspace` (`/dashboard`, with no duplicate auth actions)

## 2. Mobile Public Navigation
- Top compact brand header (`StarX Flow` + compact `Sign in` / `Trial` or `Workspace` action).
- Bottom dock (`sx-nav-mobile`): 5 direct touch-friendly items (`>=44x44px`):
  - `Home` (`/`), `Product` (`/product`), `Solutions` (`/industries`), `Pricing` (`/pricing`), `More` (opens full accessible sheet for Integrations, Company, About, Security, Contact, Resources, Demo, Sign in / Trial).
- Safe-area bottom padding + automatic yield when modals/drawers or consent banners require focus.

## 3. Optical Glass Material & Adaptive Contrast
- Preserves WebGL2 `OpticalScene` + `OpticalSurface` Snell refraction (`renderer.ts`, `domBackdrop.ts`, `optical.css`) with scene-responsive translucency (clear refractive depth without heavy opaque green tint).
- Context-aware contrast detection (`light` vs `dark` underlying surface) smoothly adjusts foreground ink opacity/contrast ratios >= 4.5:1 without expensive continuous full-DOM polling.
- Clean CSS glass fallback when WebGL2 is unavailable or `prefers-reduced-motion` is enabled.
