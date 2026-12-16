# StarX Flow — Content Integration Execution Roadmap

1. **Phase 0 (Completed):** Audit repository, APIs, plans, assets, and legacy claims; establish `docs/content-integration/` source of truth (`12` docs).
2. **Phase 1 — Product Asset Repair & Hygiene:**
   - Replace deferred `SMS` tab pill in `/public/motion-v3/inbox.webp` and `/public/prototype-v2/inbox-desktop.png` using clean synthetic workspace renders (and back up originals in scratch if needed without altering dashboard source files).
   - Replace `/resources` & `/resources/[deckId]` references to outdated `/receptionist-cover.png` and `/playbook-cover.png` with authentic StarX Flow UI captures.
   - Update `PromoVideoModal.tsx` subtitle so zero legacy claims persist.
3. **Phase 2 — Homepage Cinematic Storytelling:**
   - Update `HeroParticleBrain.tsx` Opening Hero (`Your business. In sync.`), CTA -> `/product` + secondary `/demo`, Spatial Dive whisper caption, Explorer headline (`Everything connected.`), Scattering statement (`Less fragmentation. More flow.`).
   - Refine `neuralExplorerCatalog.ts` & `NeuralDetailPanel.tsx` across all `11` interactive junctions with unique copy, diagrams, honest readiness notes, and direct route links.
   - Refine `EnergyFibresBlueprint.tsx` 3-stage fibre narrative & Workspace Materialization panels (qualify synthetic views, eliminate unverified vanity numbers/percentages).
   - Browser-check continuous forward/reverse scroll before moving to Phase 3.
4. **Phase 3 — Homepage Commercial Sections:**
   - Update `CapabilitiesLiquidGlass.tsx` (remove `"Pro features. Zero complexity."`, `"Your Vision / Our Digital Reality"`, `+38%`, `1.8s`).
   - Update `GlassmorphicFeatureTabs.tsx` (repaired inbox capture, replace `1.8s` / `100% policy-checked`, keep transparent sample labeling).
   - Update `SupportingCommercialBand.tsx` (`19 categories / 153 business types`, `13` playbooks, live vs. Meta-pending separation, `7-day trial · $19–$99`).
   - Update `LiquidGlassCTA.tsx` (`Let your business flow.`, `Start your 7-day trial`, `Book a demo`) and `NimbusSpectrumFooter.tsx` (`Intelligence for the work that keeps your business moving.`, honest newsletter draft handler).
5. **Phase 4 — Seven Primary Secondary Pages:**
   - Review and polish `/about`, `/pricing`, `/integrations`, `/industries` + `13` `/industries/[id]`, `/security`, `/contact`, `/demo`.
6. **Phase 5 — Remaining Public Marketing Routes & Shared Modules:**
   - Audit & update `/product`, `/features`, `/how-it-works`, `/ai-agents`, `/ai-automation`, `/ai-customer-support`, `/business-workflow-automation`, `/whatsapp-ai-chatbot`, `/instagram-ai-automation`, `/use-cases/whatsapp-automation`, `/scenarios/ai-agents`, `/compare/[competitorId]` (`comparisonData.ts`), `/resources`, `/resources/[deckId]` (`PresentationViewerClient.tsx`), `/resources/articles/[articleSlug]` (`articleData.ts`), `/app`, `PublicStory.tsx`, `commercialContent.ts`, `ProductWalkthrough.tsx`.
   - Confirm `/privacy`, `/terms`, `/terms#credits`, and `/legal` remain intact.
7. **Phase 6 — SEO, Schema & Discoverability:**
   - Sync `src/lib/seoConfig.ts`, page metadata, `SchemaMarkup.tsx`, `public/llms.txt`, `public/llms-full.txt`, heading hierarchy, alt text, and reduced-motion fallbacks.
8. **Phase 7 — Final Build, Gates & Multi-Viewport Browser Verification:**
   - Run `npm run typecheck`, `npm run lint`, `npm run audit:design`, `npm run build`, `npm run test:seo:build`, `npm run test:integrity`.
   - Run local production server on `http://localhost:3100/`, execute desktop & mobile Playwright walkthroughs, inspect interactive states, check `C01–C20` in `VERIFICATION.md`, and leave port `3100` running cleanly.
