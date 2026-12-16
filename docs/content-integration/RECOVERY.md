# StarX Flow — Recovery & Rollback Plan

- **Workspace:** `C:\Web Apps\starx-flow-redesign`
- **Branch:** `feat/external-site-redesign`
- **Baseline Commit SHA prior to Content Integration:** `1429071ea7943ee2b0674dceb148aed33fd9d03f`
- **Important Pre-Existing Uncommitted Work:** Prior sessions completed the Chromatic Spatial Intelligence visual system and secondary page components in the working tree. **NEVER run `git reset --hard`, `git checkout -- .`, or `git clean`** against the whole repo.

## Safe Recovery Procedure

1. Before regenerating any binary image assets (`public/motion-v3/inbox.webp`, `public/prototype-v2/inbox-desktop.png`), save timestamped backups inside the conversation scratch directory (`.../scratch/backup_assets/`).
2. Restrict all edits strictly to:
   - `docs/content-integration/*`
   - `src/components/blueprint/*` (`HeroParticleBrain.tsx`, `neuralExplorerCatalog.ts`, `NeuralDetailPanel.tsx`, `EnergyFibresBlueprint.tsx`, `CapabilitiesLiquidGlass.tsx`, `GlassmorphicFeatureTabs.tsx`, `SupportingCommercialBand.tsx`, `LiquidGlassCTA.tsx`, `NimbusSpectrumFooter.tsx`) and minimal CSS refinements in `src/styles/final-blueprint.css` if copy triggers responsive spacing needs.
   - Public route components under `src/app/{about,pricing,integrations,industries,security,contact,demo,product,features,how-it-works,app,ai-agents,ai-automation,ai-customer-support,business-workflow-automation,whatsapp-ai-chatbot,instagram-ai-automation,use-cases,scenarios,compare,resources}/**`
   - Shared public helpers/SEO: `src/components/PublicStory.tsx`, `src/components/ProductWalkthrough.tsx`, `src/components/modals/PromoVideoModal.tsx`, `src/components/seo/SchemaMarkup.tsx`, `src/lib/motionPrototype/commercialContent.ts`, `src/lib/seoConfig.ts`, `public/llms.txt`, `public/llms-full.txt`, and repaired synthetic inbox PNG/WebP captures.
3. To revert a specific edited file without touching unrelated worktree changes, restore from the scratch backup or revert only that file intentionally after review.
