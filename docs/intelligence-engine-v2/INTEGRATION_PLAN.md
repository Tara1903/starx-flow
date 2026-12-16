# Repository Integration & Hosted Supabase Reconciliation Plan

## 1. Branch Reconciliation: `feat/unified-spatial-design-system` (`9b7c5c1`) + `feat/intelligence-engine-v2`
Verified via `git diff --name-only cfac205..feat/unified-spatial-design-system` vs `cfac205..feat/intelligence-engine-v2`:
- **Spatial Design Branch (`feat/unified-spatial-design-system`, `9b7c5c1`):** 88 changed files (public flagship UI, glass/theme CSS, `Navbar`, `DashboardSidebar`, `SalesOpsSection`, `SettingsSection`, `mobile/...Theme.kt`, updated `$19 Solo` `test-billing-entitlements.ts`).
- **Intelligence Engine Branch (`feat/intelligence-engine-v2`):** 102+ changed files (`src/lib/sxie/*`, `src/app/api/sxie/*`, `src/app/api/mobile/v1/sync`, `WorkspaceIntelligencePanel.tsx`, `OverviewSection.tsx`, `KnowledgeSection.tsx`, 7 SXIE SQL migrations, `docs/intelligence-engine-v2/*`, `docs/rust-migration-readiness/*`).
- **Exact Overlapping Files:** **ONLY 2 files (`AGENTS.md` and `docs/development/execution-state.json`)** — zero overlapping source code files between the UI modernization and backend intelligence engine!
- **Safe Integration Sequence (When Owner Approves Merge):**
  1. Create safety branch `integration/spatial-plus-sxie-v2` from `feat/unified-spatial-design-system` (`9b7c5c1`) inside `C:\Web Apps\starx-flow` (no extra worktrees).
  2. `git merge --no-ff feat/intelligence-engine-v2` — resolve `AGENTS.md` (identical `next-agent-rules`) and `docs/development/execution-state.json` (retain BOTH `unifiedSpatialDesignSystemCheckpoint` and `intelligenceEngineV2Checkpoint` keys cleanly).
  3. Run `npm ci && npm run build && npm run lint && npm run test:security && npm run test:integrity && npm run test:seo:build` PLUS `test-billing-entitlements.ts` (which passes 100% once unified with `9b7c5c1`!).

## 2. Hosted Supabase Ledger Reconciliation (`iotuxpcqewdzvqzncpad`, PostgreSQL `17.6.1.121`)
Executed read-only `supabase migration list --linked` directly against linked project `iotuxpcqewdzvqzncpad`:
- **Total Hosted Ledger Entries (`34`):** Includes legacy remote-only timestamp `20261111203000`, `20261202000001`–`07`, `20261202100000/202000/224500`, `20261203053258/053307/073944`, `20261203160000/180000/190000`, and **exact 1:1 match across all 17 Dec 6–Dec 10 migrations** (`20261206100000` through `20261210020000`).
- **Historical Local-Only Baseline Files (`50` files from `001`..`20261203210000`):** Consolidated equivalents already reflected in the hosted schema via Dec 2–3 remote batches. Never re-run blindly or wipe production data!
- **Unapplied SXIE 2.0 Migrations (`7` files):**
  1. `20261211010000_sxie_v2_core_foundation.sql`
  2. `20261211020000_sxie_v2_grounded_workspace_search.sql`
  3. `20261211030000_sxie_v2_outbox_leases.sql`
  4. `20261216163020_sxie_workspace_knowledge_publication.sql`
  5. `20261216163152_sxie_knowledge_outbox_projection.sql`
  6. `20261217010000_sxie_v2_complete_intelligence.sql`
  7. `20261217020000_sxie_v2_search_tail_latency_opt.sql`
- **Safe Reconciliation & Apply Procedure (Owner-Gated):**
  1. Capture Supabase logical backup / snapshot before any write.
  2. Optionally mark pre-existing historical local timestamps as applied in `supabase_migrations.schema_migrations` (`supabase migration repair --status applied ...`) ONLY on a verified staging clone first, leaving `20261211*`–`20261217*` pending.
  3. Apply the 7 SXIE migrations in order inside a maintenance window and immediately re-check Security Advisor + RLS policies + `test-database-security-remediation`.
