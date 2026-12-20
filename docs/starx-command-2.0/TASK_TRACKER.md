# StarX Command 2.0 — Task Tracker (Definitive 12-Division Revision)

**Current Phase:** `P4-P12_LOCAL_VERIFIED` — **Hosted migration & canonical prod promotion HELD pending explicit founder authorization**  
**Last Updated:** 2026-12-20

| Task ID | Phase | Div | Task | Status | Notes |
|---|---|---|---|---|---|
| `SC2-001` | P0 | All | Verify Git (`1e2a686`), CI (`50602666837`), Vercel (`dpl_nytxTj4nU6ZkxdVUknscojmNM9MV`), `/api/health` | `DONE` | Verified live `f7a52a1` |
| `SC2-002` | P0 | All | Full read-only repo audit (incl. Website/SEO, Growth/Metricool, Dev API keys, SXIE approvals, `Geist`) | `DONE` | 4 investigators + direct scans |
| `SC2-003` | P0 | All | Reassess tables → rationalized Category A tables + reuse `sxie_action_executions` | `DONE` | `DATABASE_CONTRACTS.md` |
| `SC2-004` | P0 | All | Revise 17 existing docs + create 5 new specs (total **22 docs**) | `DONE` | Committed `b879493` |
| `SC2-005` | P0 | All | Founder approval of Revised Phase 0 plan | `DONE` | Approved `2026-12-20` |
| `SC2-101` | P1 | 11 | Branch `feat/starx-command-2.0` from `1e2a686` | `DONE` | Checkpoint `b879493` |
| `SC2-102` | P1 | 11/07 | Security baseline repairs (`platformAdmin.ts`, `salesApiService`, `oauthServer`, CSRF, `DashboardSidebar`, `f100_campaigns_read`, `window` leaks, `demo-requests`) | `DONE` | Verified `28/28` + `40/40` |
| `SC2-103` | P1 | 11 | Migration `20261220010000` (6 RBAC/audit/step-up/support tables + `organizations` suspension cols) | `DONE_LOCAL` | Replayed PGlite (`105` total); hosted push pending |
| `SC2-104` | P1 | 11 | `src/proxy.ts` (Next 16), `verifyCommandPermission`, signed `starx-command-ctx`, rate limiter, `/api/command/{context,step-up,roles,audit}` | `DONE_LOCAL` | `25/25` APIs return `401` unauth |
| `SC2-201` | P2 | 01 | `CommandShell` (12 divisions, `Geist` scoped, banners, states) | `DONE_LOCAL` | `audit-design-consistency` `0` violations |
| `SC2-202` | P2 | 01 | Unified `Ctrl/Cmd+K` (`/api/command/search`), `AdminToolbar` fix, `20261220020000` shell/ops tables | `DONE_LOCAL` | Verified in build + replay |
| `SC2-301` | P3 | 01 | `get_command_overview_metrics` RPC + `/command` Overview + Attention Queue | `DONE_LOCAL` | Fake curves removed |
| `SC2-302` | P3 | 06 | `/command/customers`, `/workspaces`, suspend/restore, TTL support grants | `DONE_LOCAL` | Committed `b879493` |
| `SC2-401` | P4 | 05 | Fix `creemWebhookHandler.ts` recurring add-ons/stale guard/refund reversal/errors, `$0.00` invoice, `single_platform`, `10→5 ws`, `14→7d` | `DONE_LOCAL` | `test-creem-webhooks-and-lifecycle` `PASS` |
| `SC2-402` | P4 | 05 | `20261220030000`, 7 `/api/command/commercial/*` routes, `AI_REFERENCE_COSTS`, `/command/commercial` | `DONE_LOCAL` | `test-command-2-commercial` `10/10 PASS` |
| `SC2-501` | P5 | 03 | `20261220040000`, `src/lib/command/vault.ts` (AES-256-GCM, v2 key sep, probe, swap, grace rollback), `/command/vault` | `DONE_LOCAL` | `test-command-2-vault-ai` `9/9 PASS` |
| `SC2-502` | P5 | 02 | `AIProvider` Lightning `image_url` strip + `429`/`5xx` cooldown, genuine SSE `ModelGateway.stream()` (`ADR-015`), `/command/intelligence-control` | `DONE_LOCAL` | Verified `9/9 PASS` |
| `SC2-601` | P6 | 08 | `20261220050000` incidents tables, `/api/command/{infrastructure,incidents}`, `/command/infrastructure` | `DONE_LOCAL` | Verified `8/8 PASS` + build |
| `SC2-602` | P6 | 09 | `developer_api_keys` (SHA-256 hashed), `/api/command/{integrations,developer}`, `/command/integrations` | `DONE_LOCAL` | Verified `8/8 PASS` + build |
| `SC2-701` | P7 | 04 | `20261220060000` typed-slot overlay CMS (`ADR-012`), XSS guard, media ref-count, `/command/website` | `DONE_LOCAL` | `test:seo:build` `28/28 PASS` |
| `SC2-702` | P7 | 07 | `/api/command/growth`, `marketing_content_items`, Star outreach pause, Metricool `not_integrated` (`ADR-016`), `/command/growth` | `DONE_LOCAL` | Verified `8/8 PASS` + build |
| `SC2-801` | P8 | 10 | `20261220070000` config/flags (9-stage lifecycle, optimistic lock), `/api/command/config`, `/command/platform-config` | `DONE_LOCAL` | Replayed PGlite + build |
| `SC2-802` | P8 | 11 | `/api/command/security`, `/command/security` (PQC posture, roles, immutable audit, GDPR/DSR) | `DONE_LOCAL` | Replayed PGlite + build |
| `SC2-901` | P9 | 12 | `20261220080000` (extends `sxie_action_executions` per `ADR-014`), epistemic formatter, Class A/B/C/D, anti-self-approval, 8 reports, `/command/executive` | `DONE_LOCAL` | Verified `8/8 PASS` + build |
| `SC2-1001` | P10 | All | Local regression, security, webhook, billing, 105-migration PGlite replay, lint, secret scan, integrity, build, SEO build, 25-route `401` smoke | `DONE_LOCAL` | `0` failures across executed suites |
| `SC2-1101` | P11 | All | Authenticated Playwright E2E + visual captures across all 12 divisions vs live migrated DB | `PENDING_RELEASE_AUTH` | Requires hosted/staging push of `20261220010000`–`20261220080000` |
| `SC2-1201` | P12 | All | Final docs, honest `FINAL_ACCEPTANCE_REPORT.md`, `PRODUCTION_RELEASE_RUNBOOK.md`, `execution-state.json`, owner prod-promotion gate | `DONE_LOCAL` | **STOP gate before prod promotion** |
| `SC2-1202` | P12 | 01/02/04/10/11 | Close 4 former `PARTIAL` workflows (`20261220090000`, Widget Editor, Prompt Registry + runtime consumers, Scheduled CMS + preview/restore, 9-stage Config Stepper + receipts, `internal_business_entitlements`, Action Contracts) | `DONE_LOCAL` | `14/14` workflow tests + PG `17.12` TCP `9/9` + PGlite `106` + Playwright `6/6` |
