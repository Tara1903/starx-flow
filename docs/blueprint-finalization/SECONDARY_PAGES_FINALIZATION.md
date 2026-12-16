# StarX Flow — Secondary Page Blueprint Finalization Plan

**Target Repository:** `C:\Web Apps\starx-flow-redesign` (`feat/external-site-redesign`)  
**Local Preview:** `http://localhost:3100/`  
**Pre-Edit Backup Snapshot:** `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\pre_secondary_pass_backup\`  
**Phase 0 Baseline Evidence:** `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\secondary_baseline\` (`baseline_report.json` + desktop/mobile captures across all 7 secondary pages, `/industries/beauty-salons`, `/terms`, `/privacy`)

---

## Phase 1 — Public Model Attribution & Homepage Freeze

### Scope
- Freeze all homepage sections (`HeroParticleBrain`, `EnergyFibresBlueprint`, `CapabilitiesLiquidGlass`, `GlassmorphicFeatureTabs`, `SupportingCommercialBand`, `LiquidGlassCTA`) after adding public asset attribution.
- `src/components/blueprint/NimbusSpectrumFooter.tsx`: Add discreet `Credits` link beside `Privacy policy`, `Terms of service`, `Security`, and `Admin sign in` (`bp-nimbus-legal`), pointing to `/terms#credits`.
- `src/app/terms/TermsClient.tsx`: Append `<section id="credits">` containing required attribution:
  - **"Alien neuron network core"** by **3dhdscan** (`https://sketchfab.com/3d-models/alien-neuron-network-core-9b1af8411cf94819af3c60fef1ab6c36`, author `https://sketchfab.com/3dhdscan`), licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)** (`https://creativecommons.org/licenses/by/4.0/`), with clear modification statement (normalized around biological soma centroid, stratified across 4 anatomical layers & 11 regions, quantized into offline triangular particle buffers).
  - **"Anatomical Human Brain"** via **mint.gg** (`https://mint.gg/free-3d-models/anatomical-human-brain`), **CC0 1.0 Universal (Public Domain)**, pre-sampled offline into normalized surface particle arrays.
  - **"Studio Small 02" HDRI** by **Greg Zaal** via **Poly Haven**, **CC0 1.0 Universal (Public Domain)**, used locally under `/public/env/studio_small_02_1k.hdr`.
- `references/StarX_Flow_Final_Design_Blueprint/ASSET_MANIFEST.md` & `LICENSE_MANIFEST.md`: Record `alienNeuronData.ts`, `anatomicalBrainData.ts`, and `studio_small_02_1k.hdr` entries accurately.

---

## Phase 2 — Industry Solutions (`/industries` & `/industries/[industryId]`) [Highest Priority]

### Approved References
- Primary: **Intercom** (`#faf9f6`, `#ffffff`, `#111111`, Saans/Editorial Serif + clean sans hierarchy, 38–44% / 50–58% hero editorial + interactive product preview split)
- Secondary: **ElevenLabs** (`#fdfcfc`, `#000000`, `#777169`, interactive solution switcher, workflow scenario showcase, structured accordion FAQs)

### Phase 0 Audit Findings
- `/industries` `<title>` renders `"Industry Solutions | StarX Flow | StarX Flow"` due to root `layout.tsx` `title.template: "%s | StarX Flow"` combining with `metadata.title: "Industry Solutions | StarX Flow"` (`baseline_report.json:66`).
- Public UI exposes developer jargon: `"Vertical Blueprint"` (`industries/page.tsx:86`), `"Open blueprint"` (`industries/page.tsx:110`), `"industry blueprint"` (`industries/page.tsx:53`), `"Open complete ... blueprint"` (`IndustriesInteractiveSwitcher.tsx:168`).
- Hero (`industries_desktop_hero.png`) displays only left-aligned headline text over empty stone backdrop; the interactive switcher sits below a horizontal border divider with uniform pill/text layout rather than custom vertical workflow compositions.
- All 13 routes (`gyms-fitness`, `beauty-salons`, `dental-clinics`, `wellness-therapy`, `real-estate`, `hospitality`, `restaurants`, `education`, `dentist`, `barber`, `med-spa`, `personal-trainer`, `plumber`) render cleanly via `industryData.ts` and `IndustryPageClient.tsx`, and must all remain live.

### Target Reconstruction & Acceptance
1. **Fix Metadata Title:** Set `metadata.title = "Industry Solutions"` in `src/app/industries/page.tsx` so Next emits `"Industry Solutions | StarX Flow"`.
2. **Eliminate Dev Jargon:** Replace all `"blueprint"` strings with customer-facing terminology (`"Industry Workflow"`, `"Explore solution"`, `"industry configuration"`, `"View full solution"`).
3. **Asymmetric Hero Workbench (`38–44%` / `50–58%`):** Place editorial headline/CTA left and interactive **Industry Scenario Workbench** directly beside it in the opening desktop viewport (`1440×900`).
4. **4 Bespoke Vertical Scenario Visuals (`0–700ms` transitions + static reduced-motion parity):**
   - `Hair Salons & Beauty Studios`: Stylist calendar slot timeline (`Aria · 90m Balayage`) + 20% deposit guardrail chip + chair lock status.
   - `Dental & Medical Clinics`: Non-clinical hygiene rescheduling card + strict clinical safety boundary callout + front-desk handoff indicator.
   - `Gyms & Fitness Studios`: Evening group class capacity timetable (`6:00 PM / 7:30 PM Kettlebell`) + pre-visit digital waiver dispatch state + trial lead badge.
   - `Real Estate Agencies`: Property fact-sheet lookup (`Oakridge #402`) + listing agent viewing slot lock + CRM qualification stage bar.
5. **Family-Grouped Directory for All 13 Routes:** Organize links cleanly into business category families (`Beauty & Personal Care`, `Healthcare & Wellness`, `Fitness & Coaching`, `Hospitality & Dining`, `Property, Education & Field Services`) with quick category filter tabs so every one of the 13 routes stays discoverable with concise cards.
6. **Detail Page Variants (`/industries/[industryId]`):** Upgrade `IndustryPageClient.tsx` with a category-aware right-side hero operational preview card matching each vertical family while preserving SEO schemas, step inspector, scope disclosures, and FAQ accordion.

---

## Phase 3 — Integrations (`/integrations`)

### Approved References
- Primary: **Glean** (`#ffffff`, `#fbf6f4`, `#343ced`, clean bright ecosystem hub & architecture diagram)
- Secondary: **Raycast** (`#07080a`, `#130d0e`, dark command/search directory & crisp inspector detail surface)

### Phase 0 Audit Findings & Provider Truth
- Hero hub diagram (`integrations_desktop_hero.png`) uses a plain HTML grid (`Web Chat`, `Business Email`, `StarX Flow`, `Google Calendar`, `Outlook Sync`) without showing `AI (Gemini + NVIDIA)`, `Billing (Creem)`, or visually differentiating live vs Meta-pending paths, and does not react when filtering/hovering providers.
- Provider truth checked against backend adapters & `docs/product-finalization/06-INTEGRATION-STRATEGY.md`:
  - `Website Chat Widget`: Available (workspace origin allowlist + script key).
  - `Business Email (Resend)`: Available when workspace configures verified DNS DKIM/SPF & inbound Svix webhook (`/api/integrations/email/webhook`).
  - `Google Calendar`: Available (`calendar.events`, `calendar.calendarlist.readonly`, AES-256-GCM tokens, Google OAuth verified).
  - `Microsoft Outlook Calendar`: Available OAuth adapter (`/api/integrations/microsoft/oauth/authorize`), subject to tenant OAuth consent & Microsoft Graph throttling/env config.
  - `Google Gemini & NVIDIA AI`: Implemented multi-provider server orchestrator (`src/lib/ai/provider.ts`), governed by workspace credit allowances & KB grounding.
  - `Creem Subscriptions`: Merchant of Record checkout/portal infrastructure for paid tiers/add-ons; test mode / merchant account setup applies to workspace billing.
  - `WhatsApp Business Cloud API` & `Instagram Direct & Messenger`: **Subject to Meta approval** (`Meta App Review pending`).
  - `Twilio SMS & PSTN Voice`: Disabled in production / not offered on active plans.

### Target Reconstruction & Acceptance
1. **Interactive Glean SVG Ecosystem Diagram:** True spatial radial/layered SVG hub with `StarX Flow Core` center, satellite groups (`Channels`, `Calendars`, `AI & Billing`), gentle animated packet pulses on live pathways (static under `prefers-reduced-motion`), visually interrupted/dashed amber paths for Meta pending connectors, and synchronized highlight on tab/search/card focus or hover.
2. **Raycast Directory & Inspector Drawer:** Synchronize keyword search + category tabs + provider cards with keyboard-accessible specification drawer (`Escape` closes & restores focus to trigger button; clean mobile presentation).

---

## Phase 4 — About Us (`/about`)

### Approved References
- Primary: **Anthropic** (`#f0eee6`, `#faf9f5`, `#141413`, editorial serif + calm thesis narrative)
- Secondary: **Mercury** (`#ededf3`, `#f4f5f9`, `#5266eb`, crisp governance/company directory grid)

### Phase 0 Audit Findings
- Hero has massive right-side empty beige space (`about_desktop_hero.png`); `01–03` principles render as uniform stacked divider rows; Mercury bottom card mixes company narrative with pricing list (`$19, $29, $59, and $99/mo · 7-day free trial`).
- `tests/test-brand-separation-and-seo-output.ts` requires `AboutClient.tsx` to preserve visible `"Tara Singh"`, `"AI-powered Business Operating System"`, and `"business.starxflow@gmail.com"`.

### Target Reconstruction & Acceptance
1. **Asymmetric Hero (`44–48%` / `46–50%`):** Left Anthropic editorial typography; right original bespoke SVG schematic representing human-guided intelligence orchestration across service channels (strictly NOT the homepage particle brain).
2. **Problem -> Operating System Narrative & Interactive 4-Stage Pipeline:** Show how fragmented channels consolidate into `01 Channel Intake -> 02 Grounded Knowledge -> 03 Slot Arbitration -> 04 Operator Takeover` with interactive stage selection and animated signal flow (`prefers-reduced-motion` static parity).
3. **3 Distinct Principle Compositions:** Replace repetitive row structure with three tailored editorial blocks: (1) Full-bleed serif thesis statement, (2) Human-in-the-loop takeover threshold visual, and (3) Framed Playground & honest scope ledger.
4. **Separated Company Directory (Mercury):** Preserve founder `Tara Singh`, `"AI-powered Business Operating System"`, `"business.starxflow@gmail.com"`, and platform links (`/product`, `/security`, `/pricing`, `/demo`, `/contact`), removing raw tier prices (`$19/$29/$59/$99`) from About copy.

---

## Phase 5 — Pricing (`/pricing`)

### Approved References
- Primary: **Linear** (`#08090a`, `#0f1011`, `#f7f8f8`, crisp monochrome tier hierarchy)
- Secondary: **Supabase** (`#010022`, `#72e3ad`, deep indigo capacity comparison & structured add-on configuration)

### Phase 0 Audit Findings
- All 4 plans (`Single Platform $19`, `Starter $29`, `Growth $59`, `Pro $99`, Annual 2-months-free `$190/$290/$590/$990`, `7-day free trial`) and Creem + `addonsCatalog.ts` math (`checkAddonEligibility`, `quoteAddonCart`, `92` products) are authoritative and must stay exact.
- `Single Platform` card embeds a multi-line 5-button grid (`WhatsApp • Meta pending` wrapping onto two lines), inflating internal card height compared to `Starter/Growth/Pro`.
- Comparison section renders duplicate mobile tabs vs desktop table; 92 add-ons dump inside a fixed `max-h-[460px]` scroll box without category collapsing or sticky simulator total visibility.

### Target Reconstruction & Acceptance
1. **Equal-Height Tier Cards & Touch-Accessible Single-Platform Selector:** Align header, price, bullet list, expandable `Plan limits summary`, and CTA baseline across all 4 cards (`Single Platform` uses clean compact single-line chips / drawer row with explicit live vs Meta-pending indicators, zero hover-only info).
2. **Progressive Grouped Comparison:** Add expandable/filterable capacity groups (`Core Quotas & Team`, `AI Credits & Knowledge`, `Channels & Automation`, `Storage & API`) plus `7-Day Trial` baseline note using a responsive single table/card layout without duplicate navigation stops.
3. **Categorized Collapsible Add-on Marketplace (`92` Products) & Sticky Simulator:** Group `Usage Packs` and `Capacity Upgrades` into clear collapsible families (`AI & Knowledge`, `Messaging & Email`, `Storage & Bandwidth`, `CRM, Bookings & Forms`, `Workspaces & Automation`), add `Available now` filter toggle + live search, and provide a responsive sticky/bottom-safe simulator quote card (Base + Recurring `/mo` + One-Time + recommendation/error state + clear cart) respecting mobile bottom dock clearance.

---

## Phase 6 — Security & Trust (`/security`)

### Approved References
- Primary: **Vercel** (`#fafafa`, `#171717`, `#0070f3`, precision technical surface + structural grid)
- Secondary: **Drata** (`#09090a`, `#1b1c1d`, trust center governance matrix)

### Phase 0 Audit Findings & Security Truth
- Hero left-aligns with blank right space (`security_desktop_hero.png`); `01..05` boundaries are drawn as a linear horizontal chain despite representing nested tenant boundaries & orthogonal controls.
- `governanceRows` previously claimed `"Zero external training"` broadly (`SecurityClient.tsx:69`). Per `PrivacyClient.tsx:50, 102`, StarX Flow strictly does not use customer conversations or Google user data to train or fine-tune generalized models, while inference runs via server APIs (Gemini/NVIDIA) subject to provider terms. We must avoid overbroad unverified `"Zero external retention"` claims and avoid unverified SOC2/ISO/HIPAA seals.

### Target Reconstruction & Acceptance
1. **Vercel Structural Grid + Hero Isolation Diagram:** Subtle architectural coordinate grid behind the Vercel hero paired with an abstract right-hand SVG schematic of nested tenant workspace isolation (no cliché padlock/shield illustrations).
2. **Non-Linear Architectural Plane Explorer:** Interactive nested spatial boundary diagram allowing selection across the 5 control planes (`Workspace Scope`, `PostgreSQL RLS`, `Encrypted Token Vault`, `Human AI Override`, `Audit & GDPR Portability`), accurately illustrating containment and server enforcement rather than sequential steps.
3. **Drata Governance Matrix (Factual Scope):** Align every governance row to verified repository facts (`PostgreSQL RLS active`, `AES-256-GCM OAuth token vault`, `No generalized AI model training on merchant/Google data`, `Self-serve GDPR export/deletion + signed Meta deletion callback`).

---

## Phase 7 — Contact (`/contact`) & Demo Booking (`/demo`)

### Approved References
- Contact: **Linear** (`#08090a`, `#0f1011`, crisp split composition, hairline rules)
- Demo Booking: **Ramp + Linear** (`#090100 -> #2a0404 -> #030001` hero rail + `#0f1011` grouped form)

### Phase 0 Audit Findings
- **Contact (`/contact`):** `<title>` renders `"Contact StarX Flow | StarX Flow"`; left rail stacks two heavy boxed cards above footer links; form lacks explicit sending/network-ready state feedback (`ContactClient.tsx` validates locally & offers direct `mailto:` fallback) and presents an unqualified `"1 business day"` SLA.
- **Demo (`/demo`):** `consent` defaults to `true` (`DemoPageClient.tsx:38`); `primaryNeed` defaults to `"WhatsApp AI Booking"` (`DemoPageClient.tsx:33`, Meta-pending); `"15-minute walkthrough · No credit card required"` duplicates in both left and right columns; `phone` field shows no visual required badge when `whatsapp`/`phone` is chosen; post-submit heading says `"Demonstration Request Confirmed"` (`DemoPageClient.tsx:67`) despite creating a request awaiting coordination; `IndustrySelector` emerald border stands out awkwardly against Linear monochrome fields.

### Target Reconstruction & Acceptance
1. **Contact Polish:** Set `metadata.title = "Contact"` (`Contact | StarX Flow`), replace heavy left boxes with Linear hairline-divided contact rows + direct links (`/demo`, `/pricing`, `/security`, `mailto:business.starxflow@gmail.com`), qualify expected response language truthfully (`"Target response within 1 business day (Mon–Fri); urgent active-workspace support via email"`), and ensure accessible invalid/loading/confirmed/error states + reset action.
2. **Demo Booking Polish:** Default `consent` to `false` (explicit unchecked opt-in), default `primaryNeed` to `"Web Chat & Booking Automation"` (keeping Meta WhatsApp option clearly labeled as Meta-pending), dynamically show `*` / required helper on `Phone / WhatsApp` when `whatsapp` or `phone` is selected, remove duplicated footer text under Submit, unify `IndustrySelector` monochrome dark container styling via wrapper classes/styles without altering internal component behavior, group fields clearly (`Your details`, `Workspace & goal`, `Consent & submit`), and rename confirmation heading to `"Demonstration Request Received"`.
