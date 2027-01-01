# StarX Flow SEO, AEO & GEO Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all live SEO/AEO/GEO defects found in the January 1, 2027 audit and align StarX Flow's metadata, icons, JSON-LD graph, `llms.txt`/`llms-full.txt`, and high-intent keyword clusters (*AI-powered Business Operating System*, *AI Receptionist*, *WhatsApp/Instagram AI Booking*, *0% Commission*, *Remote MCP Server*) across all 59 sitemap URLs and live production.

**Architecture:** Treat `src/lib/seoConfig.ts`, `src/lib/plans.ts`, `src/lib/releases/platformCatalog.ts`, and `src/app/sitemap.ts` as single sources of truth. Build reusable schema helpers in `src/components/seo/SchemaMarkup.tsx`, add missing `favicon.ico`/`icon.svg`/`apple-icon.png` generated from `public/logo.svg` via `sharp`, isolate `noindex` on `'use client'` utility/auth routes via Server Component `layout.tsx` wrappers, synchronize `llms.txt`/`llms-full.txt`/`submit-indexnow.cjs`, and enforce every invariant in `npm run test:seo:build` against compiled `.next/server/app/**/*.html`.

**Tech Stack:** Next.js 16.4.6 App Router (`Metadata` API, `robots.ts`, `sitemap.ts`), TypeScript 5.8, `sharp`, `tsx`, Node.js (`scripts/submit-indexnow.cjs`), Vercel Production (`https://starx-flow.runs-on.dev`), GitHub Actions CI.

**Spec:** Live SEO/AEO/GEO Audit + Keyword Strategy from 2027-01-01 conversation (target worktree: `C:\Web Apps\starx-flow-phase7-release`, branch: `release/phase-7-final-integration`, baseline commit: `69624d71`).

## Global Constraints

- Work strictly inside `C:\Web Apps\starx-flow-phase7-release` on branch `release/phase-7-final-integration`; do NOT touch `C:\Web Apps\starx-flow` or `C:\Web Apps\starx-flow-redesign`.
- Never modify `docs/audit/` (immutable `58cc08a` baseline).
- Zero additional expenditure (₹0); reuse installed `sharp`, existing assets, and free verification/directory flows.
- Canonical domain is strictly `https://starx-flow.runs-on.dev` (no trailing slash).
- Authoritative identity: Brand `StarX Flow`, Founder `Tara Singh`, Market `Global`, Email `business.starxflow@gmail.com`, Merchant of Record `Creem`.
- Authoritative pricing: 7-day free trial (100 AI credits, 100 CRM contacts, 100 automation runs, 100 MB storage, no card); `$19/$29/$59/$99` monthly (`$190/$290/$590/$990` annual), 0% booking commission.
- Never target unsupported features in keywords, metadata, schema, or `llms.txt`: NO AI phone/PSTN calling, NO Twilio SMS, NO POS hardware, NO booking deposits, NO HIPAA EHR claims, NO native iOS App Store download yet.
- Never fabricate `AggregateRating`, reviews, search volume claims, or fake `lastModified` timestamps.
- Every `FAQPage` JSON-LD entry must match visible on-page Q&A text verbatim.
- Preserve existing visual design, WebGL/motion animations, and layout hierarchy on public pages (do not redesign `HomeBlueprint.tsx` or `HeroParticleBrain.tsx`).
- Never print, log, or commit secrets, `.env*`, `google-services.json`, or keystores.
- Release gate before pushing web changes: `npm run lint`, `npm run test:integrity`, `npm run build`, `npm run test:seo:build`, and `npm run scan:secrets`.
- Windows PowerShell 5.1 shell rules: use `;` instead of `&&`/`||`, and use `-LiteralPath` for bracketed Next.js paths like `[competitorId]`.

## Review Focus

1. **Double `| StarX Flow` suffix on `<title>` in compiled HTML** — `src/app/layout.tsx` uses `title.template: '%s | StarX Flow'`; any page passing `| StarX Flow` (or `| StarX Flow QA`) renders duplicated brand text unless stripped or wrapped in `title: { absolute }`. Pinned by Task 6 HTML scan.
2. **Next.js `robots` vs `robots.txt` crawlability** — Disallowing `/login` or `/signup` inside `robots.txt` prevents crawlers from seeing `<meta name="robots" content="noindex">` and dropping already-indexed auth URLs. Keep `/login` & `/signup` crawlable with `noindex, follow` (via `layout.tsx`), and only disallow private operational prefixes (`/dashboard`, `/admin`, `/command`, `/setup`, `/api`, `/pair`, `/oauth`, `/auth`, `/chat`, `/intake`, `/pay`, `/cursor-playground`, `/optical-studio`). Pinned by Task 3 & Task 6.
3. **`FAQPage` JSON-LD drift from visible copy** — Hardcoding FAQ text separately in `page.tsx` and `*Client.tsx` violates Google structured-data guidelines when copy changes. Extract shared `pricingFaqs.ts` (and reuse existing `data.faqs` on compare/industry/pillar pages). Pinned by Task 4.
4. **Static `og-image.png` breaking or exceeding social-preview size limits** — Compressing `public/og-image.png` / `src/app/opengraph-image.png` / `src/app/twitter-image.png` must keep exact `1200×630` dimensions and readable text/logo contrast under `350 KB`. Pinned by Task 1 & Task 6.
5. **`llms.txt` / `submit-indexnow.cjs` drifting when routes or releases bump** — Dynamically assert `PLATFORM_RELEASES` versions, all 6 pillar routes, `/download`, and 100% `sitemap.ts` coverage inside `test:seo`. Pinned by Task 5 & Task 6.

---

### Task 1: Brand Favicons, PWA PNG Icons & Compressed Social Preview Images

**Files:**
- Create: `src/app/favicon.ico` (multi-resolution `16×16`, `32×32`, `48×48` ICO)
- Create: `src/app/icon.svg` (copied/cleaned from `public/logo.svg`)
- Create: `src/app/apple-icon.png` (`180×180` PNG)
- Create: `public/icons/icon-192.png` (`192×192` PNG)
- Create: `public/icons/icon-512.png` (`512×512` PNG)
- Modify: `public/manifest.json`
- Modify: `public/og-image.png`, `src/app/opengraph-image.png`, `src/app/twitter-image.png`
- Modify: `scripts/generate-brand-icons.mjs` (create reusable ₹0 script using `sharp`)

**Interfaces:**
- Consumes: `public/logo.svg` (`400×400` emerald mark on `#000000`), existing `public/og-image.png` (`1200×630`, `978 KB`), `node_modules/sharp`
- Produces: Next.js App Router file-based icons (`/favicon.ico`, `/icon.svg`, `/apple-icon.png` auto-linked in `<head>`), PWA PNG icons (`/icons/icon-192.png`, `/icons/icon-512.png`), compressed `1200×630` OG/Twitter images `< 350 KB`

- [ ] **Step 1: Add icon & OG size assertions to `tests/test-seo-governance.ts` (Domain G — Assets)**
  - Assert `src/app/favicon.ico`, `src/app/icon.svg`, `src/app/apple-icon.png`, `public/icons/icon-192.png`, and `public/icons/icon-512.png` exist with non-zero byte size.
  - Assert `public/og-image.png`, `src/app/opengraph-image.png`, and `src/app/twitter-image.png` are each `< 358400` bytes (`350 KB`) and match `1200×630` via `sharp(...).metadata()`.
- [ ] **Step 2: Run `npm run test:seo` to verify Domain G fails cleanly**
  - Run: `Set-Location "C:\Web Apps\starx-flow-phase7-release"; npm run test:seo`
  - Expected: FAIL on missing favicon/icons and OG images > `350 KB`.
- [ ] **Step 3: Create `scripts/generate-brand-icons.mjs` and run it**
  - Render `public/logo.svg` with `sharp` to `src/app/apple-icon.png` (`180×180`), `public/icons/icon-192.png` (`192×192`), `public/icons/icon-512.png` (`512×512`), and pack `16×16`, `32×32`, `48×48` PNG buffers into a valid standard ICO container at `src/app/favicon.ico` (zero new npm dependencies).
  - Copy `public/logo.svg` to `src/app/icon.svg`.
  - Compress `public/og-image.png` via `sharp` (`png({ palette: true, quality: 82, compressionLevel: 9 })` or higher quantization if still `> 350 KB`) keeping exact `1200×630`, and mirror to `src/app/opengraph-image.png` and `src/app/twitter-image.png`.
  - Visually inspect the compressed `og-image.png` and `apple-icon.png` with `read_file` to confirm crisp rendering.
- [ ] **Step 4: Update `public/manifest.json`**
  - Keep existing `/logo.svg` entry and append `icon-192.png` (`192x192`, `image/png`) and `icon-512.png` (`512x512`, `image/png`, `purpose: "any maskable"`).
- [ ] **Step 5: Verify Domain G passes**
  - Run: `Set-Location "C:\Web Apps\starx-flow-phase7-release"; npm run test:seo`
  - Expected: Domain G checks PASS.
- [ ] **Step 6: Commit Task 1**
  - `git add scripts/generate-brand-icons.mjs src/app/favicon.ico src/app/icon.svg src/app/apple-icon.png src/app/opengraph-image.png src/app/twitter-image.png public/icons public/manifest.json public/og-image.png tests/test-seo-governance.ts`
  - `git commit -m "fix(seo): add brand favicon/app icons, PWA PNGs, and compress OG images"`

---

### Task 2: Keyword-Targeted Metadata, Double-Title Fixes & Missing Canonicals

**Files:**
- Modify: `src/lib/seoConfig.ts`
- Modify: `src/app/ai-automation/page.tsx`
- Modify: `src/app/whatsapp-ai-chatbot/page.tsx`
- Modify: `src/app/instagram-ai-automation/page.tsx`
- Modify: `src/app/ai-customer-support/page.tsx`
- Modify: `src/app/ai-agents/page.tsx`
- Modify: `src/app/business-workflow-automation/page.tsx`
- Modify: `src/app/scenarios/ai-agents/page.tsx`
- Modify: `src/app/use-cases/whatsapp-automation/page.tsx`
- Modify: `src/app/cursor-playground/page.tsx`
- Modify: `src/app/company/page.tsx`
- Modify: `src/app/docs/connect/page.tsx`
- Modify: `src/app/support/page.tsx`
- Modify: `src/app/compare/[competitorId]/page.tsx`
- Modify: `src/app/industries/[industryId]/page.tsx`
- Modify: `src/components/blueprint/HeroParticleBrain.tsx:1761-1770` (single subtle copy line adding "AI receptionist" & "bookings" — zero layout/animation change)

**Interfaces:**
- Consumes: `SEO_CONFIG`, `PAGE_META`, `getCanonicalUrl()` in `src/lib/seoConfig.ts`
- Produces:
  - `export function stripBrandSuffix(rawTitle: string): string` — removes trailing `| StarX Flow` / `| StarX-Flow QA` so `layout.tsx`'s `%s | StarX Flow` template never doubles the brand.
  - Complete `PAGE_META` coverage for all public routes including `/download`, `/docs/connect`, `/support`, `/contact`, `/industries`, `/scenarios/ai-agents`, `/use-cases/whatsapp-automation`.
  - Target title lengths `35–60` rendered chars (including ` | StarX Flow` suffix on non-absolute titles) and meta descriptions `140–160` chars.

- [ ] **Step 1: Add metadata hygiene assertions in `tests/test-seo-governance.ts` (Domain E)**
  - Assert every non-dynamic route in `sitemap.ts` exists in `PAGE_META`.
  - Assert NO `PAGE_META[route].title` (except `/`, which uses `title.absolute`) ends with `| StarX Flow`.
  - Assert NO `PAGE_META[route].description` exceeds `165` chars or falls below `70` chars.
- [ ] **Step 2: Run `npm run test:seo` to verify failure on current `seoConfig.ts`**
  - Expected: FAIL on missing 7 `PAGE_META` entries and homepage `description` (`242` chars).
- [ ] **Step 3: Upgrade `src/lib/seoConfig.ts` with keyword-mapped titles (50–60 chars rendered) & descriptions (140–160 chars)**
  - `/` (`title.absolute`): `StarX Flow | AI Business Operating System & Receptionist` (`56` chars); description `155` chars covering AI-powered Business Operating System, AI receptionist, Web Chat, Email, Meta-approved WhatsApp/Instagram/Messenger, calendar sync, CRM, `$19/mo`, `0%` commission, `7-day free trial`.
  - `/product`: `AI Business Operating System & Receptionist` (`56` rendered)
  - `/features`: `AI Receptionist, Unified Inbox & Booking Features` (`62` — trim to `AI Receptionist, Inbox & Booking Features`, `54` rendered)
  - `/pricing`: `Pricing — Flat-Rate From $19/mo, 0% Commission` (`59` rendered)
  - `/about`: `About — AI Business OS Founded by Tara Singh` (`57` rendered)
  - `/company`: `Company, Mission & Security Commitments` (`52` rendered)
  - `/resources`: `Guides & Playbooks for AI Receptionist Setup` (`57` rendered)
  - `/how-it-works`: `How It Works — Real-Time Calendar & AI Engine` (`58` rendered)
  - `/security`: `Security, RLS Tenant Isolation & Privacy` (`53` rendered)
  - `/integrations`: `Google Calendar, Outlook & Meta Integrations` (`57` rendered)
  - `/download`: `Download Windows, Android, TV & Web Apps` (`53` rendered)
  - `/app`: `Android Companion App (Direct APK Sideload)` (`56` rendered)
  - `/demo`: `Book a Live AI Receptionist Demo` (`45` rendered)
  - `/contact`: `Contact Support & Workspace Onboarding` (`51` rendered)
  - `/industries`: `AI Receptionist Playbooks by Industry` (`50` rendered)
  - `/docs/connect`: `StarX Connect — MCP Server, OAuth 2.1 & API` (`56` rendered)
  - `/support`: `Support & Integration Troubleshooting` (`48` rendered)
  - `/privacy`: `Privacy Policy & Google Data Limited Use` (`53` rendered)
  - `/terms`: `Terms of Service & AI Acceptable Use` (`49` rendered)
  - Pillar pages (NO `| StarX Flow` suffix!):
    - `/ai-automation`: `AI Automation for Service Businesses` (`49` rendered)
    - `/whatsapp-ai-chatbot`: `WhatsApp AI Chatbot & Booking Assistant` (`52` rendered)
    - `/instagram-ai-automation`: `Instagram DM AI Automation & Booking Bot` (`53` rendered)
    - `/ai-customer-support`: `AI Customer Support & Unified Inbox` (`48` rendered)
    - `/ai-agents`: `AI Agents & Autonomous Business Workforce` (`54` rendered)
    - `/business-workflow-automation`: `Business Workflow Automation Platform` (`50` rendered)
    - `/scenarios/ai-agents`: `AI Agent Scenarios for Service Teams` (`49` rendered)
    - `/use-cases/whatsapp-automation`: `WhatsApp Booking & Lead Automation` (`47` rendered)
  - Export `stripBrandSuffix(rawTitle: string)` for dynamic routes.
- [ ] **Step 4: Fix the 9 hardcoded double-suffix pages + missing `canonical`/`og:image`**
  - Update the 8 pillar/scenario pages + `src/app/cursor-playground/page.tsx` to omit `| StarX Flow` in `title` (and keep `openGraph.title` / `twitter.title` explicit with `| StarX Flow` once).
  - Add `alternates: { canonical: getCanonicalUrl('/docs/connect') }` + `openGraph` (with `SEO_CONFIG.defaultOgImage`) + `twitter` to `src/app/docs/connect/page.tsx`.
  - Add `alternates: { canonical: getCanonicalUrl('/support') }` + `openGraph` (with `SEO_CONFIG.defaultOgImage`) + `twitter` to `src/app/support/page.tsx`.
  - Add `images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: ... }]` + `twitter` to `src/app/company/page.tsx`.
  - Update `src/app/compare/[competitorId]/page.tsx` and `src/app/industries/[industryId]/page.tsx` to produce crisp `< 62`-char rendered `<title>` tags (e.g. `StarX Flow vs ManyChat — AI Receptionist Alternative` → trim modifier cleanly using `stripBrandSuffix` + concise fallback format). Keep `comparisonData.ts` / `industryData.ts` visible `<h1>` copy intact so page storytelling stays rich.
  - Add natural keyword alignment to `src/components/blueprint/HeroParticleBrain.tsx:1766-1768`: update only the body sentence text so `"AI receptionist"`, `"bookings"`, and `"service businesses"` appear naturally without altering height, CSS classes, or WebGL behavior.
- [ ] **Step 5: Run `npm run test:seo` and `npm run lint`**
  - Expected: PASS (0 violations).
- [ ] **Step 6: Commit Task 2**
  - Commit all modified files with `fix(seo): remove double title suffixes, add missing canonicals/OG, align keywords`.

---

### Task 3: Private/Utility Route `noindex` Wrappers, Clean `robots.ts` & Accurate `sitemap.ts` `lastmod`

**Files:**
- Create: `src/app/login/layout.tsx`
- Create: `src/app/signup/layout.tsx`
- Create: `src/app/chat/layout.tsx`
- Create: `src/app/admin/login/layout.tsx`
- Create: `src/app/auth/reset-password/layout.tsx`
- Create: `src/app/auth/verify-demo/layout.tsx`
- Create: `src/app/book/[orgId]/layout.tsx`
- Create: `src/app/intake/[token]/layout.tsx`
- Create: `src/app/pay/[token]/layout.tsx`
- Modify: `src/app/robots.ts`
- Modify: `src/app/sitemap.ts`

**Interfaces:**
- Consumes: Next.js App Router layout metadata inheritance
- Produces: Every utility/auth/tokenized `'use client'` route emits `<meta name="robots" content="noindex, nofollow">` (and clean route-specific `<title>`, e.g. `Sign in`, `Start Free Trial`, `Chat`); `robots.ts` allows crawlers to read `noindex` on `/login` & `/signup` while disallowing private operational paths; `sitemap.ts` emits accurate static `lastModified` ISO dates per route group.

- [ ] **Step 1: Create the 9 minimal Server Component `layout.tsx` files**
  - Each exports `metadata: Metadata` with descriptive `title`, `robots: { index: false, follow: false }` (or `{ index: false, follow: true }` for `/login` and `/signup` so link equity flows back to `/` while dropping them from search indexes), and renders `children` unchanged (`return children;`).
  - Do NOT alter existing `'use client'` page files or `/pair`, `/oauth/consent`, `/auth/native`, `/auth/native/callback` (already `noindex`).
- [ ] **Step 2: Update `src/app/robots.ts`**
  - Add `/pair`, `/oauth`, `/auth`, `/chat`, `/intake`, `/cursor-playground`, `/optical-studio` alongside existing private routes (preserving existing disallowed paths checked by `test-seo-governance.ts`: `/admin/`, `/dashboard/`, `/dashboard$`, `/dashboard?`, `/signup/invite?`, `/setup/`, `/api/`).
  - Do NOT disallow `/login` or `/signup` so Google/Bing can fetch and respect their `noindex` tag.
- [ ] **Step 3: Replace dynamic `new Date()` in `src/app/sitemap.ts`**
  - Define deterministic ISO constants (`SEO_UPGRADE_DATE = '2027-01-01'`, `PHASE8_DATE = '2026-12-31'`, `ARTICLES_DATE = '2026-11-15'`, `LEGAL_DATE = '2026-12-20'`).
  - Apply real dates per route group instead of resetting every URL to today on every build.
- [ ] **Step 4: Run `npm run test:seo` and `npm run lint`**
  - Expected: PASS.
- [ ] **Step 5: Commit Task 3**
  - `git commit -m "fix(seo): add noindex layouts for utility/auth routes and deterministic sitemap lastmod"`

---

### Task 4: Full JSON-LD Graph, `FAQPage` Schemas, Article ISO Dates & Quotable AEO Blocks

**Files:**
- Modify: `src/components/seo/SchemaMarkup.tsx`
- Create: `src/app/pricing/pricingFaqs.ts`
- Modify: `src/app/pricing/PricingClient.tsx:86-109`
- Modify: `src/app/pricing/page.tsx`
- Modify: `src/app/download/page.tsx`
- Modify: `src/app/resources/articles/[articleSlug]/articleData.ts` (add ISO `datePublished` & `dateModified` alongside display `date`)
- Modify: `src/app/resources/articles/[articleSlug]/page.tsx`
- Modify: `src/app/docs/connect/page.tsx`
- Modify: `src/app/support/page.tsx`
- Modify: `src/app/features/page.tsx`
- Modify: `src/app/how-it-works/page.tsx`
- Modify: `src/app/security/page.tsx`
- Modify: `src/app/integrations/page.tsx`
- Modify: `src/app/industries/page.tsx`
- Modify: `src/app/resources/page.tsx`
- Modify: `src/app/company/page.tsx`
- Modify: `src/app/privacy/page.tsx`
- Modify: `src/app/terms/page.tsx`

**Interfaces:**
- Consumes: `PLATFORM_RELEASES`, `PHASE8_ANDROID_TAG` from `src/lib/releases/platformCatalog.ts`; `CANONICAL_PLANS` from `src/lib/plans.ts`; `getBreadcrumbs()` from `src/lib/seoConfig.ts`
- Produces in `src/components/seo/SchemaMarkup.tsx`:
  - `organizationSchema()` — adds `sameAs: ["https://github.com/Tara1903/starx-flow"]` and expanded `knowsAbout` including `"Remote MCP Server (OAuth 2.1 + PKCE)"` and `"AI Receptionist for Service Businesses"`.
  - `softwareApplicationSchema(includeOffers?: boolean, extra?: { operatingSystem?: string; softwareVersion?: string; downloadUrl?: string })` — default `operatingSystem: "Web, Windows, Android, Android TV, Wear OS"`.
  - `breadcrumbSchema(items: Array<{ name: string; url: string }>): Record<string, unknown>`
  - `articleSchema(article: { title: string; description: string; url: string; authorName: string; datePublished: string; dateModified: string })`
  - `techArticleSchema(doc: { title: string; description: string; url: string; dateModified: string })`
  - `PRICING_FAQS` exported from `src/app/pricing/pricingFaqs.ts` (single source of truth for both `PricingClient.tsx` and `src/app/pricing/page.tsx`).

- [ ] **Step 1: Upgrade `src/components/seo/SchemaMarkup.tsx`**
  - Add `sameAs`, updated `operatingSystem`, `breadcrumbSchema`, `techArticleSchema`, and ISO `datePublished`/`dateModified` on `articleSchema`.
  - Ensure zero `PostalAddress`, `parentOrganization`, `subOrganization`, `memberOf`, or `AggregateRating`.
- [ ] **Step 2: Extract `src/app/pricing/pricingFaqs.ts` (with 2 high-value AEO FAQs appended)**
  - Keep existing 4 FAQs verbatim and add:
    - *"What is StarX Flow?"* (quotable 45-word entity definition: AI-powered Business Operating System, AI receptionist, Web Chat/Email/Meta-approved WhatsApp/Instagram/Messenger, Google/Outlook sync, CRM, remote MCP server, `$19/mo`, `0%` commission).
    - *"Does StarX Flow include phone calling or SMS?"* (honest scope boundary — prevents AI hallucinations!).
  - Import `PRICING_FAQS` in both `PricingClient.tsx` (visible accordion) and `src/app/pricing/page.tsx` (`FAQPage` + `SoftwareApplication(true)` + `WebPage` + `BreadcrumbList` JSON-LD).
- [ ] **Step 3: Wire JSON-LD on `/download`, `/docs/connect`, `/support`, articles, and 8 core info/legal pages**
  - `/download`: `webPageSchema` + `breadcrumbSchema` + `softwareApplicationSchema(true, { softwareVersion: android.version, downloadUrl: getCanonicalUrl('/download') })` (plus accurate `operatingSystem`).
  - `/docs/connect`: `techArticleSchema` + `breadcrumbSchema` + concise visible AEO "Quick Summary" paragraph answering *"How do I connect ChatGPT, Claude, or Cursor to StarX Flow?"*
  - `/support`: `webPageSchema` + `breadcrumbSchema`.
  - `/resources/articles/[articleSlug]`: add `datePublished: '2026-11-10'` / `dateModified: '2026-11-15'` on each of the 6 entries in `articleData.ts`, pass to `articleSchema`, and add `breadcrumbSchema`.
  - `/features`, `/how-it-works`, `/security`, `/integrations`, `/industries`, `/resources`, `/company`, `/privacy`, `/terms`: add `webPageSchema` + `breadcrumbSchema`.
- [ ] **Step 4: Run `npm run lint` and `npm run test:seo`**
  - Expected: PASS (0 TypeScript or brand/schema errors).
- [ ] **Step 5: Commit Task 4**
  - `git commit -m "feat(aeo,geo): expand JSON-LD graph with FAQPage, BreadcrumbList, sameAs, SoftwareApplication, and article ISO dates"`

---

### Task 5: Synchronize `llms.txt`, `llms-full.txt`, `submit-indexnow.cjs` & `README.md`

**Files:**
- Modify: `public/llms.txt`
- Modify: `public/llms-full.txt`
- Modify: `scripts/submit-indexnow.cjs`
- Modify: `README.md` (top 30 lines — authoritative entity summary only)

**Interfaces:**
- Consumes: `PLATFORM_RELEASES` (`windows`, `android`, `android-tv`, `wear-os`, `web-pwa`, `chromeos`, `linux`, `macos`, `ios-ipados`, `watchos-tvos`), `src/app/sitemap.ts`, live `/api/mcp` (`401` auth-gated, RFC 9728)
- Produces: Zero-drift AI manifests covering all 6 pillar routes, `/download`, `/company`, `/scenarios/ai-agents`, `/use-cases/whatsapp-automation`, live MCP status, direct sideload apps, and 7 quotable AEO Q&A entries; `submit-indexnow.cjs` reading URLs from a shared list matching 100% of `sitemap.ts` + `/llms.txt` + `/llms-full.txt`.

- [ ] **Step 1: Update `public/llms.txt`**
  - Replace `"activates upon Phase 5 release authorization"` with accurate live status: `"Live in controlled production (OAuth 2.1 + PKCE S256; unauthenticated calls return HTTP 401 with RFC 9728 metadata)"`.
  - Add **Desktop, Mobile & Companion Apps** section referencing `/download` + exact versions (`Windows 1.1.0` `.exe`/`.msi`/`.zip`, `Android 1.1.1` signed APK, `Android TV 1.1.0` Beta w/ QR sign-in, `Wear OS 1.1.0` Beta, `Web/PWA`, `ChromeOS` — direct sideload; Linux/macOS/iOS/watchOS/tvOS status accurately labeled).
  - Add **Core Pillar Pages** section listing all 6 `priority: 0.9` URLs + `/scenarios/ai-agents` + `/use-cases/whatsapp-automation` + `/company` + `/download`.
  - Keep exact Founder, Email, Domain, Creem MoR, 4 plans (`$19/$29/$59/$99`, `$190/$290/$590/$990`), and 7-day trial wording required by `test:seo`.
- [ ] **Step 2: Update `public/llms-full.txt`**
  - Sync Section 1 companion platforms (remove `"Play Store & Apple App Store coming soon"` stale framing), Section 5 primary URLs (add `/download`, `/docs/connect`, `/support`, `/company`, all 6 pillar routes), and add **Section 6 — Direct Answers to Common Questions (AEO)** containing crisp 40–60 word answers for the 7 high-intent prompts (including honest scope exclusions: no PSTN voice, no Twilio SMS, no POS, no booking deposits, no iOS App Store yet).
- [ ] **Step 3: Sync `scripts/submit-indexnow.cjs` with all 59 `sitemap.ts` URLs**
  - Add missing exact URLs: `/download`, `/company`, `/contact`, `/industries`, `/docs/connect`, `/support` (plus `/llms.txt`, `/llms-full.txt`).
- [ ] **Step 4: Align `README.md` opening summary**
  - Update opening 2–3 sentences to repeat canonical entity phrasing (`AI-powered Business Operating System`, `AI receptionist`, `Meta-approved WhatsApp/Instagram/Messenger`, `remote MCP server`, live URL `https://starx-flow.runs-on.dev`) without touching secrets or unrelated sections.
- [ ] **Step 5: Run `npm run test:seo`**
  - Expected: PASS.
- [ ] **Step 6: Commit Task 5**
  - `git commit -m "docs(geo): sync llms.txt, llms-full.txt, IndexNow list, and README with live product"`

---

### Task 6: Harden `test:seo` & `test:seo:build` Against Future Regressions

**Files:**
- Modify: `tests/test-seo-governance.ts`
- Modify: `tests/test-brand-separation-and-seo-output.ts`

**Interfaces:**
- Consumes: `sitemap()`, `robots()`, `PLATFORM_RELEASES`, `public/llms.txt`, `public/llms-full.txt`, `scripts/submit-indexnow.cjs`, compiled `.next/server/app/**/*.html`
- Produces: Automated CI gate that fails on double `| StarX Flow`, missing canonicals, missing `og:image`, missing favicons, bloated OG images, `llms.txt` version/route drift, IndexNow gaps, un-`noindex`ed auth routes, missing `FAQPage`/`SoftwareApplication`/`sameAs`/article ISO dates.

- [ ] **Step 1: Extend `tests/test-seo-governance.ts`**
  - Verify `llms.txt` and `llms-full.txt` contain `/download`, all 6 pillar routes, `/docs/connect`, and current `PLATFORM_RELEASES` versions (`windows`, `android`, `android-tv`, `wear-os`), and do NOT contain `"activates upon Phase 5"` or `"Play Store & Apple App Store coming soon"`.
  - Verify `scripts/submit-indexnow.cjs` contains every URL emitted by `sitemap()`.
  - Verify `organizationSchema()` includes non-empty `sameAs` HTTPS URLs, `softwareApplicationSchema()` `operatingSystem` includes `Windows` and `Android`, and `articleSchema(...)` emits ISO `YYYY-MM-DD` `datePublished`/`dateModified`.
  - Verify `sitemap.ts` does not return identical `new Date().toISOString()` on all entries across groups (check distinct dates exist).
- [ ] **Step 2: Extend compiled HTML checks in `tests/test-brand-separation-and-seo-output.ts`**
  - Under `if (hasBuild)`:
    - Assert ZERO compiled HTML files in `.next/server/app` contain `| StarX Flow | StarX Flow` or `| StarX Flow QA | StarX Flow`.
    - For every static route in `sitemap.ts` (when its `.html` exists in `.next/server/app`), assert `<link rel="canonical"` and `property="og:image"` are present.
    - Assert `pricing.html` contains `"FAQPage"` and `"Offer"`, `download.html` contains `"SoftwareApplication"`, `index.html` contains `"sameAs"`, and `login.html`/`signup.html` contain `noindex`.
- [ ] **Step 3: Run full local verification suite**
  - Run:
    ```powershell
    Set-Location "C:\Web Apps\starx-flow-phase7-release"
    npm run scan:secrets; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm run test:integrity; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm run test:seo:build
    ```
  - Expected: All 5 commands exit `0` with zero violations.
- [ ] **Step 4: Commit Task 6**
  - `git commit -m "test(seo): enforce icons, OG budget, canonicals, llms sync, and zero double titles in CI"`

---

### Task 7: Controlled Push, Live Production Audit & IndexNow Submission

**Files:** None (verification & external submission only; requires explicit owner confirmation before pushing to `main`).

- [ ] **Step 1: Inspect `git status` and `git diff --stat 69624d71..HEAD`**
  - Confirm zero unrelated files, zero secrets, and `docs/audit/` untouched.
- [ ] **Step 2: Push to `origin/main` and watch GitHub Actions**
  - Run: `git push origin HEAD:main` (after owner approval)
  - Confirm both `CI Check` and `Vercel Production Release` succeed via `gh run list --limit 3`.
- [ ] **Step 3: Run live production verification against `https://starx-flow.runs-on.dev`**
  - Verify `200` on `/favicon.ico`, `/icon.svg`, `/apple-icon.png`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/llms.txt`, `/llms-full.txt`, `/robots.txt`, `/sitemap.xml`, and all `59/59` sitemap URLs.
  - Verify live HTML on all 33 sampled routes has `0` double `| StarX Flow` suffixes, `0` missing canonicals on sitemap routes, `0` missing `og:image`, `noindex` on `/login`, `/signup`, `/pair`, and expected JSON-LD types on `/`, `/pricing`, `/download`, `/docs/connect`, and articles.
- [ ] **Step 4: Submit updated URLs to IndexNow**
  - Run: `Set-Location "C:\Web Apps\starx-flow-phase7-release"; npm run indexnow:submit`
  - Record HTTP status (`200`/`202` success, or note Bing key verification status honestly).
- [ ] **Step 5: Hand owner the 10-minute Off-Site GEO Checklist**
  1. Set `NEXT_PUBLIC_BING_SITE_VERIFICATION` in Vercel Production & submit `sitemap.xml` in **Bing Webmaster Tools** (feeds ChatGPT Search & Copilot).
  2. In **Google Search Console**, verify `sitemap.xml` and request indexing for `/`, `/pricing`, `/download`, `/docs/connect`, `/whatsapp-ai-chatbot`, `/ai-automation`.
  3. Run **Google Rich Results Test** on `/`, `/pricing`, `/download`, `/industries/dental-clinics`, and `/resources/articles/calendar-integration`.
  4. Add GitHub repo topics (`ai-business-os`, `ai-receptionist`, `mcp-server`, `whatsapp-cloud-api`, `nextjs`) and submit `https://starx-flow.runs-on.dev/api/mcp` to official/community MCP registries.
  5. Submit free directory profiles using the identical anchor blurb on Product Hunt, AlternativeTo (linked to Mindbody, Vagaro, ManyChat, WATI), G2, Capterra, SaaSHub, and Indie Hackers.
