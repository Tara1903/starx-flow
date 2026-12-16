# StarX Flow — Page Content Specifications

Planned commercial copy, narrative progression, and truthfulness updates across the homepage, 7 primary secondary pages, and all remaining public marketing routes.

---

## 1. Homepage (`/` — `src/components/blueprint/**`)

1. **Opening Hero (`HeroParticleBrain.tsx`):**
   - Eyebrow: `AI Business Operating System`
   - `<h1>`: `Your business.` / `In sync.`
   - Body: `Connect customer conversations, grounded AI workers, calendar bookings, CRM, and human teams in one operational system.`
   - Primary CTA: `Explore StarX Flow` -> `/product`
   - Secondary text link (inline/clean if layout stays spacious): `Book a demo` -> `/demo`
2. **Spatial Dive / Shell Opening (`HeroParticleBrain.tsx` Stages B–D):**
   - Subtle viewport whisper (opacity fades in/out cleanly between `0.16..0.37` scroll progress, `pointer-events: none`, zero occlusion over brain aperture): `Intelligence beneath every interaction.`
3. **Neural Explorer Stage (`HeroParticleBrain.tsx` + `neuralExplorerCatalog.ts` + `NeuralDetailPanel.tsx`):**
   - Kicker: `Inside the system`
   - Heading: `Everything connected.`
   - Subheading: `Explore the 11 connected capabilities powering intake, knowledge grounding, scheduling, CRM, and human override.`
   - All 11 junctions retain distinct UI preview variants and truthful boundaries per `NEURAL_CAPABILITY_CONTENT.md`.
4. **Particle Scattering (`HeroParticleBrain.tsx` Stage G):**
   - Statement line 1: `Less fragmentation. More flow.`
   - Statement line 2: `Scattered channels and manual follow-ups converge into one coordinated workspace.`
5. **Energy Fibres Story (`EnergyFibresBlueprint.tsx` Stages A–C):**
   - Stage A (`Conversations converge`): *Incoming Web Chat and Email requests enter one shared workspace instead of scattered tools.* + primary link `Explore Unified Inbox` (`/ai-customer-support`), secondary `View integrations` (`/integrations`).
   - Stage B (`Grounded industry intelligence`): *19 industry categories and 153 business types shape AI receptionist knowledge, tone, and booking rules automatically.*
   - Stage C (`Controlled operational action`): *Availability checks lock Google or Outlook slots, CRM pipeline updates stay synced, and humans can step in at any turn.*
6. **Workspace Materialization (`EnergyFibresBlueprint.tsx` Stage D):**
   - Header note explicitly clarifies `Sample workspace preview`.
   - Four interactive tabs (`Overview`, `Inbox Queue`, `Calendar Sync`, `AI Trace & Audit`) use realistic qualitative/sample indicators rather than fabricated high-volume stats (`1,482`, `94.6%`, `1.8s`, `4,920`, `97.1%` removed/replaced with truthful sample operational labels like `Active`, `Web + Email`, `Google & Outlook`, `Logged per turn`).
7. **Liquid Glass Capabilities (`CapabilitiesLiquidGlass.tsx`):**
   - Eyebrow: `Core capabilities · Sample workflows`
   - Heading: `Operational precision.` `Clear human control.` (replaces `"Pro features. Zero complexity."`)
   - Left Sapphire Card: *Two-Way Calendar & Channel Sync* — replaces `"+38% throughput"` and `"1.8s median"` with `"Web Chat & Verified Email"` and `"Google & Outlook Sync"`. Link: `Explore capabilities` -> `/features`.
   - Right Violet Card: Replaces `"Your Vision / Our Digital Reality"` watermark and label with `"Grounded Intelligence / Workspace Control"`. Explains policy-restricted replies, multilingual adaptation, and 1-click human pause. Link: `Meet AI Workforce` -> `/ai-agents`.
8. **Feature Tabs (`GlassmorphicFeatureTabs.tsx`):**
   - Tab 1 (`Unified Inbox`): Clean repaired `/motion-v3/inbox.webp` (no `SMS` pill), remove `"1.8s median response · sample"`, use `"Active channels · Web & Email"`.
   - Tab 2 (`AI Receptionist & Knowledge`): `/motion-v3/receptionist.webp`, replace `"100% policy-checked · sample"` with `"Policy-grounded · workspace KB"`, highlight 19 categories / 153 business types, website extraction, gap detection, and sandbox testing.
   - Tab 3 (`Calendar & Bookings`): `/motion-v3/calendar.webp`, replace `"0 double bookings"` with `"Conflict-protected sync"`, specify Google Calendar approved & Microsoft Outlook OAuth configurable.
   - Tab 4 (`Workflow Automation`): `/motion-v3/automation.webp`, `"Scheduled & reactive execution"`, highlight industry templates, recovery retries, and plan-metered quota clarity.
9. **Commercial Ecosystem Continuation (`SupportingCommercialBand.tsx`):**
   - Band A (Industries): 3 interactive preview scenarios (`Salons & Studios`, `Dental & Medical`, `Real Estate & Field`) plus accurate mention of **19 industry categories & 153 business types** inside the product and **13 vertical playbooks** online.
   - Band B (Connected Ecosystem): Visual separation of **Live (`Web Chat Widget`, `Business Email`, `Google Calendar`, `Gemini + NVIDIA`)**, **Configurable (`Outlook Sync`)**, **Pending Meta Approval (`WhatsApp Cloud API`, `Instagram Direct & Messenger`)**, and note excluding deferred SMS/POS.
   - Band C (About + Security + Pricing lead-in): Truthful `7-day trial` (`$0`, no card, 100 credits/contacts/runs/MB), `$19 Single Platform`, `$29 Starter`, `$59 Growth`, `$99 Pro`, zero commissions, Android companion preview on `/app`.
10. **Conversion Band (`LiquidGlassCTA.tsx`) & Footer (`NimbusSpectrumFooter.tsx`):**
    - CTA Headline: `Let your business flow.`
    - Primary CTA: `Start your 7-day trial` -> `/signup`
    - Secondary CTA: `Book a demo` -> `/demo`
    - Footer Spectrum Tagline: `Intelligence for the work that keeps your business moving.`
    - Footer Nimbus Heading: `Built for real operational clarity — without noise.`
    - Footer Dispatch Form (`handleSubscribe`): Prepares an email subscription request summary / opens mailto draft clearly labeled (`Subscription request drafted for [email] — open your mail client or email support directly`), avoiding any false server persistence message.

---

## 2. Primary Secondary Pages (`/about`, `/pricing`, `/integrations`, `/industries`, `/security`, `/contact`, `/demo`)

- **`/about`:** Already strong Anthropic + Mercury structure! Audit and ensure 100% alignment on `19 categories / 153 business types`, `7-day trial`, and Web/Email vs. Meta pending distinction.
- **`/pricing`:** Already wired directly to `CANONICAL_PLANS` (`src/lib/plans.ts`) and `quoteAddonCart`. Verify secondary copy accuracy (`7-day trial`, `19 industry categories`, `Creem` Merchant of Record activation note, simulator disclaimer).
- **`/integrations`:** Already separates `Live`, `Configurable (OAuth/DNS)`, `Subject to Meta approval`, and `Excluded (Twilio SMS, PSTN voice, Baileys)`. Ensure clear link targets and Outlook qualifier (`subject to tenant consent`).
- **`/industries` & `/industries/[id]`:** Keep `13` curated interactive playbooks intact, add explicit callout linking to the full `19-category / 153-business-type` workspace registry (`src/lib/industries/registry.ts`), and scrub any remaining Meta-assumed live wording or `<5m` claims inside `industryData.ts`.
- **`/security`:** Verify 5 spatial containment planes (`Workspace Binding`, `PostgreSQL RLS`, `AES-256-GCM Token Vault`, `Human AI Override`, `Audit & GDPR Portability`), clarify password validation vs. server breach lookup boundaries if mentioned, and preserve Google Limited Use statements.
- **`/contact`:** Ensure UI clearly states that the form prepares a structured pre-filled email draft / copyable ticket for support (never claiming automatic server transmission).
- **`/demo`:** Ensure copy matches actual `/api/demo` behavior (records demo request, logs CRM inquiry, sends email confirmation when mail delivery is active, team follows up within 1 business day — never promises instant self-booked calendar confirm).

---

## 3. Remaining Marketing Routes & Modules

- **`/product` (`ProductClient.tsx`), `/features` (`FeaturesClient.tsx`), `/how-it-works` (`HowItWorksClient.tsx`):** Showcase all 15 intelligence upgrades concisely, use repaired `/motion-v3/inbox.webp` without `SMS` pill where featured, qualify Meta channels transparently.
- **`/ai-agents` (`ai-agents/page.tsx`), `/ai-automation` (`ai-automation/page.tsx`), `/ai-customer-support` (`ai-customer-support/page.tsx`), `/business-workflow-automation` (`business-workflow-automation/page.tsx`):** Remove `"under 5 minutes"` claims; align Unified Inbox descriptions with Web Chat & Email available + Meta pending; include AI personality, website KB extraction, gap detection, thread summaries, and AI activity transparency.
- **`/whatsapp-ai-chatbot` & `/instagram-ai-automation` & `/use-cases/whatsapp-automation` & `/scenarios/ai-agents`:** Remove `"in under 2 seconds"` and false claims that WhatsApp/Instagram self-serve automation is active today without Meta approval; reframe honestly as **"Official Meta Cloud API architecture — ready for workspaces upon Meta App Review completion"**, clearly highlighting voice-note transcription, 24-hour customer service windows, and immediate availability via Web Chat & Email today.
- **`/compare/[competitorId]` (`comparisonData.ts` & `ComparisonPageClient.tsx`):** Remove all `"live in 5 minutes"` / `"in under 5 minutes"` and `"double bookings guarantee"` wording; replace `"$29-$99"` pricing range with `"$19-$99"` (`Single Platform` at `$19` + `7-day trial`); accurately label Meta channels as pending Meta approval and state plainly that direct SMS notifications are not offered on active plans (unlike SMS-centric legacy tools).
- **`/resources` & `/resources/[deckId]` & `/resources/articles/[articleSlug]`:** Swap `/receptionist-cover.png` and `/playbook-cover.png` to authentic UI captures (`/motion-v3/receptionist.webp`, `/motion-v3/calendar.webp`), remove `"under 15 minutes"` from `PresentationViewerClient.tsx`, and mark downloadable WhatsApp playbooks clearly as aligned with official Meta Cloud API workflows awaiting approval.
- **`/app` (`MobileAppPage.tsx`):** Verify KMP Android companion (`/api/downloads/android` APK preview/release gated by production verification, Play Store & App Store Coming Soon, offline CRM/bookings sync, FCM `privacy_safe` notifications).
- **`/privacy`, `/terms`, `/terms#credits`:** Preserve verbatim compliance legal commitments (`Google API Services User Data Policy`, GDPR Articles 17/20, `CREEM`, CC BY / CC0 3D asset credits).
- **Shared Public Helpers:** Update `PublicStory.tsx`, `commercialContent.ts`, `ProductWalkthrough.tsx`, and `PromoVideoModal.tsx` so zero legacy claims remain anywhere in shared public components.
