# StarX Flow — Product Asset Manifest

Direct visual inspection and source audit of every image, video, document, and 3D HDR asset in `C:\Web Apps\starx-flow-redesign\public\`.

---

## 1. Web Workspace Captures (`public/motion-v3/` & `public/prototype-v2/`)

| Asset Path | Visual Inspection Finding | Privacy & Accuracy Status | Action |
|---|---|---|---|
| `/motion-v3/workforce.webp` | Genuine StarX Flow AI workforce UI (`Customer support`, `Scheduling assistant`), synthetic label top-right. | Clean — zero PII, zero deferred channels, zero fake vanity metrics. | **KEEP** |
| `/motion-v3/receptionist.webp` | Genuine AI receptionist conversation with `Jamie Lee (Web)`, `AI auto-reply active`, `Take over` button. | Clean — synthetic conversation, realistic Web channel badge. | **KEEP** |
| `/motion-v3/crm.webp` | Real CRM Kanban (`Jamie Lee`, `Robin Taylor`, `Morgan Park`, `Casey Jordan`, `web chat` & `email` badges). | Clean — synthetic sample data. | **KEEP** |
| `/motion-v3/analytics.webp` | Real CRM analytics (`Weighted forecast`, `Pipeline stage funnel`, `Web Chat`, `Email` sources). | Clean — synthetic sample data. | **KEEP** |
| `/motion-v3/calendar.webp` | Real Bookings & Schedule with Google sync banner (`team@example.test`), synthetic contacts. Note minor EN/DE date mix (`18. Dez. 2026`). | Clean (no PII, synthetic); acceptable with `Sample` label, or optionally refresh locale to EN-US. | **KEEP (Label Sample)** |
| `/motion-v3/appointments.webp` | Real Bookings & Schedule (`Connect Google Calendar` state), synthetic contacts. | Clean — note EN/DE date formatting (`18. Dez. 2026`). | **KEEP (Label Sample)** |
| `/motion-v3/automation.webp` | Real Automation cards (`Consultation confirmation`, `Inquiry follow-up`, `Review request` on `Web` & `Email`). Card metrics show `100% Success / 1h Saved`. | Genuine component render with synthetic cards; keep `Sample` qualification in surrounding copy. | **KEEP (Qualify as Sample)** |
| `/motion-v3/orders.webp` | Real Orders table (`SX-101..104`, `Unpaid`, explicitly notes `"Payment settlement is not verified here"`). | Clean & truthful! Matches scope (no verified booking payments in Orders). | **KEEP** |
| `/motion-v3/inbox.webp` | **ISSUE FOUND:** Channel filter bar shows `SMS` tab pill (`All | WhatsApp | Instagram | Messenger | SMS | Email | Web`). | **MISLEADING (`SMS` is DEFERRED per `APPROVED-1.0-SCOPE.md`)**. | **REGENERATE / REPAIR** without `SMS` pill using isolated synthetic fixture render. |
| `/prototype-v2/inbox-desktop.png` | **ISSUE FOUND:** Channel filter bar shows `SMS` tab pill (`Jamie Lee · Manual operator active` is great otherwise). | **MISLEADING (`SMS` tab pill visible)**. | **REGENERATE / REPAIR** without `SMS` pill (keep `Manual operator active` takeover story). |
| `/prototype-v2/inbox-mobile.png` | Genuine thread view showing `Jamie Lee`, `Manual operator active`, and `AI auto-replies paused while manual reply mode is active`. No `SMS` tab pill visible. | Clean — synthetic data, zero deferred channels shown. | **KEEP** |
| `/motion-v3/hero-poster.webp` | **OUTDATED PROTOTYPE:** Depicts Motion Study / 02 star prism prototype with developer HUD (`01 Origin .. 08 Explore`). | Outdated visual identity — does NOT represent Particle Brain hero or product. | **DO NOT USE PUBLICLY** (Retain untouched only if prototype fallback references nothing, or verify zero public refs). |
| `/prototype-v2/scene-0..7.jpg` | Legacy V2 isolated prototype stills (`/motion-prototype`). | Prototype-only (`/motion-prototype`). | **KEEP IN PROTOTYPE ONLY** (never surface on commercial pages). |

---

## 2. Mobile & Brand Assets

| Asset Path | Visual Inspection Finding | Privacy & Accuracy Status | Action |
|---|---|---|---|
| `/android-dashboard.webp` | Real Kotlin Multiplatform Android app screenshot (`StarX Flow Mobile QA`, `Mobile QA Owner`, `Active Leads: 2`). | Authentic KMP Android screenshot, QA fixture only. | **KEEP** |
| `/android-calendar.webp` | Real KMP Android `Calendar & Bookings` (`Asha Mehta`, `Asia/Kolkata`, `New Slot`). | Clean synthetic QA fixture. | **KEEP** |
| `/android-leads.webp` | Real KMP Android `Customer CRM & Leads` (`Eli Navarro`, `Asha Mehta`). | Clean synthetic QA fixture. | **KEEP** |
| `/android-sign-in.webp` | **TYPO FOUND:** Footer inside image reads `"Supabse RLS"` (missing `a`). Unused on public routes currently. | Unused / contains typo. | **DO NOT SURFACE PUBLICLY** |
| `/og-image.png` | Clean dark star-circuit brand graphic reading `StarX Flow — AI Business Operating System`. | Clean, timeless, zero false claims. | **KEEP** |
| `/brand/starx-mark*.svg`, `/logo.svg`, `/header-logo.svg` | Official protected StarX Flow vector marks. | Protected — preserve unchanged. | **KEEP** |

---

## 3. Outdated Resource Covers & Promo Assets (Critical Findings)

| Asset Path | Visual Inspection Finding | Problem | Action |
|---|---|---|---|
| `/receptionist-cover.png` | **FABRICATED AI GRAPHIC:** Laptop showing `PROJECT CHAT: INNOVATION TEAM`, `"Q3 REVENUE $4.5M (+28%)"`, `"240K Users (+15%)"`, `"Ad Conversion 6.1% Rate"`. | Violates §38 (invented SaaS vanity charts & fake metrics completely unrelated to StarX Flow!). | **STOP REFERENCING IN `/resources` & `/resources/[deckId]`** — replace with authentic `/motion-v3/receptionist.webp` + framed product badge (keep legacy file untouched on disk only if needed for compat, or update all `src/` refs). |
| `/playbook-cover.png` | **STALE AI MOCKUP:** Generic phone showing `Alex Rider (Oniine)` [sic], WhatsApp `Calls` tab, and `OCTOBER 2024` green hologram calendar. | Typo (`Oniine`), stale date (`2024`), implied WhatsApp `Calls` (calling is permanently removed!). | **STOP REFERENCING IN `/resources` & `/resources/[deckId]`** — replace with authentic `/motion-v3/calendar.webp` or `/motion-v3/automation.webp`. |
| `/videos/starx-flow-promo-poster.png` | **STALE PROMO:** Old green star UI reading `"Bookings on Autopilot — WhatsApp, Instagram & Google Calendar synced in real time — Under 2s AI Replies"`. | Violates Meta pending honesty + `<2s` speed ban + outdated star style. | Unused in live public pages (`PromoVideoModal.tsx` has zero callers); update `PromoVideoModal.tsx` subtitle so even unmounted modal code contains zero false claims. |
| `/ai-receptionist-setup.{pdf,pptx}`, `/whatsapp-booking-playbook.{pdf,pptx}`, `*-checklist.pdf`, `*-templates.pdf` | Binary downloadable slide decks/checklists on `/resources`. | Check download button labels so they accurately clarify Meta pending channel requirements on WhatsApp templates. | **KEEP BINARY FILES** (add honest advisory note around downloads on `/resources`). |
| `/env/studio_small_02_1k.hdr`, `/motion-v3/studio-small-02-512.hdr` | CC0 Poly Haven HDRIs for WebGL glass/transmission. | Properly attributed on `/terms#credits`. | **KEEP** |
