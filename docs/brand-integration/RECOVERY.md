# StarX Flow — Brand Integration Recovery Guide

- **Protected Snapshot Location:** `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\pre_brand_integration_backup\`
- **Git Anchor Recorded:** `HEAD.txt` + `uncommitted_before_brand.patch` preserving the exact pre-brand working state (inclusive of completed secondary-page refinements).
- **Safe Rollback Rule:** Never run destructive `git reset --hard` or `git checkout .` on `C:\Web Apps\starx-flow-redesign`. To restore any individual file prior to brand integration, copy cleanly from `pre_brand_integration_backup/` back into the corresponding `src/` path and re-run `npm run lint && npm run build`.
- **Verification Scripts:**
  - Brand visual & telemetry suite: `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\verify-brand-integration.mjs` (`before` | `after`)
  - Secondary page targeted matrix: `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\verify-secondary-pages.mjs`
