# StarX Command 2.0 — Task Tracker (Definitive 12-Division Revision)

**Current Phase:** `REVISED_PHASE_0_PLANNING_ONLY` (Awaiting explicit founder approval)  
**Last Updated:** 2026-12-20

| Task ID | Phase | Div | Task | Status | Notes |
|---|---|---|---|---|---|
| `SC2-001` | P0 | All | Verify Git (`1e2a686`), CI (`50602666837`), Vercel (`dpl_nytxTj4nU6ZkxdVUknscojmNM9MV`), `/api/health` | `DONE` | Verified live `f7a52a1` |
| `SC2-002` | P0 | All | Full read-only repo audit (incl. Website/SEO, Growth/Metricool, Dev API keys, SXIE approvals, `Geist`) | `DONE` | 4 investigators + direct scans |
| `SC2-003` | P0 | All | Reassess 22 earlier tables → rationalized 28 Category A tables + reuse existing `sxie_action_executions`, etc. | `DONE` | `DATABASE_CONTRACTS.md` |
| `SC2-004` | P0 | All | Revise 17 existing docs + create 5 new specs (total **22 docs**) | `IN_PROGRESS` | Current batch |
| `SC2-005` | P0 | All | Present revised Phase 0 report & await explicit founder approval | `PENDING` | **STOP gate** |
| `SC2-101` | P1 | 11 | Branch `feat/starx-command-2.0` from `1e2a686` | `BLOCKED_ON_P0` | After approval |
| `SC2-102` | P1 | 11/07 | Fix `platformAdmin.ts` `super_admin`, `salesApiService` self-promo, `oauthServer` `jti`/secrets, CSRF, `DashboardSidebar` audit noise, `f100_campaigns_read` RLS, `window` leaks, `demo-requests` raw error | `BLOCKED_ON_P0` | P0 security fixes |
| `SC2-103` | P1 | 11 | Phase 1 migration (6 RBAC/audit/step-up/support tables + `organizations` suspension cols) | `BLOCKED_ON_P0` | Category A |
| `SC2-104` | P1 | 11 | `src/proxy.ts` (Next 16), `verifyCommandPermission`, signed `starx-command-ctx`, distributed rate limiter, `/api/command/{context,step-up,roles,audit}` | `BLOCKED_ON_P0` | Preserves `test-admin-audit.ts` |
| `SC2-201` | P2 | 01 | `CommandShell` (12 divisions, `ConsoleSidebar`, `consoleSurface.ts`, 5 banners), `CommandDataTable`, honest states | `BLOCKED_ON_P0` | Spatial Command |
| `SC2-202` | P2 | 01 | Unified `Ctrl/Cmd+K` (`/api/command/search`), fix `AdminToolbar` collision, notifications/notes/saved-views/action-items tables | `BLOCKED_ON_P0` | 4 tables |
| `SC2-301` | P3 | 01 | `get_command_overview_metrics` RPC + `/command` Overview (remove fake `AdminCharts`) + Attention Queue | `BLOCKED_ON_P0` | Div 01 |
| `SC2-302` | P3 | 06 | `/command/customers`, `/workspaces`, suspend/restore, TTL support grants, Customer Success indicators, demo leads | `BLOCKED_ON_P0` | Div 06 |
| `SC2-401` | P4 | 05 | Fix `creemWebhookHandler.ts` recurring add-ons/unique idx/12m/refunds/errors, `BillingMarketplacePanel` `$0.00`, `single_platform` everywhere, `10→5 workspaces`, `14→7d` | `BLOCKED_ON_P0` | P0 commercial fixes |
| `SC2-402` | P4 | 05 | 4 commercial tables (`catalog_price_versions`, `commercial_offers`, `redemptions`, `reconciliation_runs`), F100 DB webhook bridge, JSONB overrides, `AI_REFERENCE_COSTS`, `/command/commercial` | `BLOCKED_ON_P0` | Div 05 |
| `SC2-501` | P5 | 03 | `platform_provider_credentials` (AES-256-GCM), bounded-probe rotation, rollback, `/command/vault` | `BLOCKED_ON_P0` | Div 03 |
| `SC2-502` | P5 | 02 | Fix `AIProvider` non-OK cooldown & `image_url`, address `ModelGateway.stream()`, build `/command/intelligence-control` (`providers`, `models`, `routing`, non-billed `eval`, `fleet`, `sxie`) | `BLOCKED_ON_P0` | Div 02 |
| `SC2-601` | P6 | 08 | `platform_incidents`, `platform_incident_events`, `/command/infrastructure` (deploys, Android, schedulers, incidents, recovery, `₹0`) | `BLOCKED_ON_P0` | Div 08 |
| `SC2-602` | P6 | 09 | `developer_api_keys` (hashed), `/command/integrations` (8-state matrix, de-hardcode support tenant, webhooks, API catalog/docs/keys/tester, approvals) | `BLOCKED_ON_P0` | Div 09 |
| `SC2-701` | P7 | 04 | `website_content_entries`, `website_content_versions`, `website_media_assets`, `public-website-media` bucket, `/command/website` (CMS, SEO/AEO/GEO/LLMO, publish/rollback, monitoring) | `BLOCKED_ON_P0` | Div 04 |
| `SC2-702` | P7 | 07 | `/command/growth` (reuse Command Workspace CRM & Sales Ops, Star w/ outreach pause, marketing calendar, optional `marketing_content_items`, Metricool=`NOT_INTEGRATED`) | `BLOCKED_ON_P0` | Div 07 |
| `SC2-801` | P8 | 10 | `platform_config_entries`, `platform_config_versions`, `feature_flags`, `/command/platform-config` (9-stage lifecycle, migrate `ai.routing.*`, automation view) | `BLOCKED_ON_P0` | Div 10 |
| `SC2-802` | P8 | 11 | Complete `/command/security` (roles UI, federated audit + export, PQC rotate wrapper, session revoke, GDPR/DSR/consent, AI security), `/admin` redirect flag | `BLOCKED_ON_P0` | Div 11 |
| `SC2-901` | P9 | 12 | `executive_threads`, `executive_messages`, `executive_reports`, extend `sxie_action_executions`, read adapters, 8 reports, Class A/B/C/D tools, anti-self-approval, emergency pause, `/command/executive` | `BLOCKED_ON_P0` | Div 12 |
| `SC2-1001` | P10 | All | 60-scenario integration/regression suite, PG `17.12` TCP replay, 35 CI checks, `test:user-behavior`, clean Playwright E2E | `BLOCKED_ON_P0` | All gates |
| `SC2-1101` | P11 | All | Perf profiling, WCAG 2.1 AA, CSP review, visual evidence across all 12 divisions (desktop/laptop/tablet/mobile) | `BLOCKED_ON_P0` | Budgets |
| `SC2-1201` | P12 | All | Final audits, `FINAL_ACCEPTANCE_REPORT.md` (`>=9.7/10`, never `10/10`), `execution-state.json`, owner release gate | `BLOCKED_ON_P0` | Sign-off |
