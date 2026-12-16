# External Redesign Change Inventory

Source worktree: `C:\Web Apps\starx-flow-redesign` (`feat/external-site-redesign` uncommitted working tree on top of `1429071`).

## Category A — Modified Tracked Public Files (Include: 40 code/SEO files + reconciled `execution-state.json`)
- `public/llms.txt`, `public/llms-full.txt`
- `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/sitemap.ts`
- Public route updates: `about/AboutClient.tsx`, `ai-agents/page.tsx`, `ai-automation/page.tsx`, `ai-customer-support/page.tsx`, `business-workflow-automation/page.tsx`, `compare/[competitorId]/*`, `demo/{DemoPageClient.tsx,page.tsx}`, `features/FeaturesClient.tsx`, `how-it-works/HowItWorksClient.tsx`, `industries/[industryId]/*`, `instagram-ai-automation/page.tsx`, `integrations/IntegrationsClient.tsx`, `pricing/PricingClient.tsx`, `product/ProductClient.tsx`, `resources/**`, `security/SecurityClient.tsx`, `terms/TermsClient.tsx`, `use-cases/whatsapp-automation/page.tsx`, `whatsapp-ai-chatbot/page.tsx`
- Shared public/shell & SEO modules: `src/components/{ClientShell.tsx,ConsentBanner.tsx,Footer.tsx,Navbar.tsx,PublicStory.tsx,StarXFlowLanding.tsx,modals/PromoVideoModal.tsx,seo/SchemaMarkup.tsx}`, `src/lib/motion/AccessibilityMotion.ts`, `src/lib/optical/renderer.ts`, `src/lib/seoConfig.ts`, `src/styles/public-obsidian.css`
- Reconciled checkpoint JSON: `docs/development/execution-state.json` (retaining `commercialCheckoutCheckpoint` + integrating redesign checkpoints)

## Category B — New Public Modules, Styles, Assets, Tests & Selected Text Docs (Include)
- App routes: `src/app/contact/`, `src/app/industries/page.tsx`, `src/app/motion-prototype/` (`robots: { index: false, follow: false }` preserved)
- Components: `src/components/blueprint/`, `src/components/flagship/`, `src/components/prototype/`, `src/components/public/`
- Libraries: `src/lib/brand/`, `src/lib/flagship/`, `src/lib/motionPrototype/`, `src/lib/redesign/`
- Styles: `src/styles/{commercial-motion.css,final-blueprint.css,flagship-polish.css,public-brand.css,public-redesign.css}` (with `[data-surface="light"]` tightened to public containers)
- Static public assets (~3.47 MB total): `public/brand/`, `public/env/`, `public/motion-v3/`, `public/prototype-v2/`
- Automated tests: `tests/test-flagship-experience.ts`, `tests/test-motion-v2.ts`
- Markdown design & release docs (`*.md` only, 0 binary media): `docs/blueprint-finalization/*.md`, `docs/brand-integration/*.md`, `docs/content-integration/*.md`, `docs/flagship-experience/*.md`
- Verification scripts (lightweight): `scripts/verify-flagship-experience.mjs`, `scripts/verify-flagship-polish.mjs`, `scripts/verify-flagship-viewport.mjs`, `scripts/verify-fibre-performance.mjs`, `scripts/verify-cinematic-composition.mjs`

## Category C — Excluded Artifacts (Remain only in `C:\Web Apps\starx-flow-redesign`)
- Temporary root Markdown handover/research files: `CODEX_HANDOVER_STATE.md`, `IMPLEMENTATION_PLAN.md`, `LIVE_REFERENCE_ANALYSIS.md`, `MOTION_CHOREOGRAPHY_V2.md`, `MOTION_GAP_ANALYSIS.md`, `RESEARCH_CHECKPOINT.md`, `REUSABLE_IMPLEMENTATION_CATALOG.md`
- External reference prompt dumps & captures: `references/`
- Heavy local binary verification recordings & JSON/chromium traces (~910 MB total): `docs/flagship-experience/evidence`, `docs/flagship-experience/final-polish`, `docs/flagship-experience/stabilization`, `docs/flagship-experience/performance-gate`, `docs/flagship-experience/cinematic-viewport`, `docs/development/motion-v2/`, `docs/development/motion-v3/`
- One-off local recording/probe scripts: `scripts/{capture-*,probe-*,record-*,finalize-motion-v2*,check-motion-v2*,audit-motion-v3*,motion-v2-*,motion-v3-*}`
