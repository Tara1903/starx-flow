# StarX Command 2.0 — Twelve-Phase Implementation Roadmap

**Status:** `REVISED_PHASE_0_PLANNING_ONLY` — requires explicit founder approval before starting Phase 1.  
**Follows:** Section 9 definitive 12-phase sequence with dependency verification, complexity estimates, and rollback strategy.

---

## Dependency Graph

```mermaid
flowchart LR
  P0["P0: Revised Plan"] --> P1["P1: Security, RBAC, Context, Repairs"]
  P1 --> P2["P2: Spatial Shell & Shared UI"]
  P2 --> P3["P3: Div 01 Center & Div 06 Customers"]
  P2 --> P4["P4: Div 05 Commercial & Financial"]
  P3 --> P4
  P2 --> P5["P5: Div 03 Vault & Div 02 Intelligence"]
  P4 --> P5
  P2 --> P6["P6: Div 08 Infra & Div 09 Integrations/Dev"]
  P5 --> P6
  P2 --> P7["P7: Div 04 Website & Div 07 Growth/Sales"]
  P4 --> P7
  P1 --> P8["P8: Div 10 Config/Auto & Div 11 Sec/Gov"]
  P5 --> P8
  P6 --> P8
  P7 --> P8
  P8 --> P9["P9: Div 12 Executive Intelligence"]
  P3 --> P10["P10: Cross-Division Regression"]
  P9 --> P10
  P10 --> P11["P11: Perf, A11y, Visual Polish"]
  P11 --> P12["P12: Final Acceptance & Rollout"]
```

---

## Phase-by-Phase Deliverables & Complexity

*Scale:* **S** (focused) · **M** (multi-module) · **L** (cross-cutting subsystem w/ DB/API/UI/security tests).

| Phase | Scope | Key Dependencies | Est. Complexity | Exit Gate |
|---|---|---|---:|---|
| **P0** | Definitive 12-division audit, 22 planning docs under `docs/starx-command-2.0/`, founder approval gate. | None | **M** *(Complete)* | Explicit founder sign-off |
| **P1** | **Security Foundation, RBAC, Context & Critical Repairs:** Branch `feat/starx-command-2.0` from `1e2a686`. Fix `platformAdmin.ts:30` (`super_admin`), `salesApiService.ts` self-promotion, `oauthServer.ts` `jti` replay & secret fallbacks, `verifyBrowserSameOrigin`, `DashboardSidebar` audit noise, `adminStore`/`authStore` `window` leaks, `demo-requests` `err.message`, `f100_campaigns_read` RLS (`USING (true)`). Add migration: `platform_roles`, `platform_role_permissions`, `platform_user_roles`, immutable `platform_audit_logs`, `command_step_up_grants`, `support_access_grants`, `organizations` suspension cols. Wire `distributed_rate_limit_buckets`. Implement `src/proxy.ts` (Next.js 16), `verifyCommandPermission`, signed `starx-command-ctx`, `/api/command/{context,step-up,roles,audit}`. | P0 approved | **L** | Migration replay + PG TCP + RBAC/CSRF/step-up/rate-limit + `test-admin-audit.ts` pass |
| **P2** | **Spatial Command Shell & Shared Components:** `src/app/command/layout.tsx`, `CommandShell.tsx` (12-division sidebar reusing `ConsoleSidebar` & `consoleSurface.ts`), context switcher & 5 mode banners, `CommandDataTable` (`ResponsiveDataTable` + safe CSV), `Unavailable`/`Degraded`/`Forbidden`, unified `Ctrl/Cmd+K` (`/api/command/search`, fixing `AdminToolbar` collision), real `/api/command/notifications`, `command_action_items`, `command_notifications`, `command_internal_notes`, `command_saved_views`. | P1 | **M** | `npm run lint` + keyboard + light/dark + mobile shell checks |
| **P3** | **Div 01 (Global Command Center) & Div 06 (Customer & Workspace):** `get_command_overview_metrics` SQL RPC (removing fake `AdminCharts` curves, `€/$` mix, `enterprise=$299`), attention queue (dedupe/ack/assign/escalate/resolve), `/command/customers` + detail + demo leads w/ notes editor, `/command/workspaces` + detail + suspend/restore, TTL support grants UI, evidence-based Customer Success indicators. | P2 | **L** | Zero fake curves, suspend/restore semantics, TTL isolation tests pass |
| **P4** | **Div 05 (Commercial & Financial):** Fix `creemWebhookHandler.ts` (recurring add-ons, unique index, 12m expiry, paid-amount verification, error checks, refund reversal), `BillingMarketplacePanel.tsx` `$0.00` invoice bug, `set_manual_workspace_billing`, `ensureAllCreemCatalogProducts`, `admin/clients` `single_platform`, `addons/checkout` test-mode IDs, `planButtons.ts`, `20261207201000` `"10→5 workspaces"`, `APPROVED-1.0-SCOPE.md` `"14→7d"`, `entitlement_overrides` JSONB + list/revoke UI, `AI_REFERENCE_COSTS` (Lightning + Flash-Lite, keeping flat 1-credit charging!), add `catalog_price_versions`, `commercial_offers`, `commercial_offer_redemptions`, `commercial_reconciliation_runs`, connect Founding 100 DB webhook persistently (keep unpublished state!). | P1, P2, P3 | **L** | `$19`/`$99` regression, recurring add-on, offer withdrawal, concurrent quota, reconciliation tests pass |
| **P5** | **Div 03 (Secure Credential Vault) & Div 02 (Intelligence Control):** Add `platform_provider_credentials` (AES-256-GCM, 9 categories metadata, bounded-probe rotation, atomic swap, `grace` rollback, root secrets stay in Vercel/GitHub!). Fix `AIProvider` non-OK `429`/`5xx` cooldown & `image_url` on Lightning; address `ModelGateway.stream()` buffered slicing deficiency honestly. Build `/command/vault`, `/command/intelligence-control` (`providers`, `models`, `routing` via config engine contract, non-billed `evaluation`, `fleet` safe retry/cancel/approve/emergency stop, `sxie` metadata + outbox replay keeping TS default). | P2, P4 | **L** | Failed rotation keeps active key; Lightning/Gemini/tool/stream/Fleet settlement pass |
| **P6** | **Div 08 (Infrastructure & Reliability) & Div 09 (Integration & Developer Platform):** Add `platform_incidents`, `platform_incident_events`, `developer_api_keys` (hashed-only). Build `/command/infrastructure` (`scheduler_dispatch_receipts`, read-only Vercel/GitHub deploy feed, Android releases, rollback request, `₹0` spend tracker, incident lifecycle, bounded recovery). Build `/command/integrations` (8-state matrix, de-hardcode support tenant, webhook inspector/retry, external approval tracker, API catalog/docs/keys/safe tester). | P2, P5 | **M–L** | Incident timeline, webhook replay guard, API key hash-only, Android release tests pass |
| **P7** | **Div 04 (Website & Content) & Div 07 (Growth, Sales & Marketing):** Add `website_content_entries`, `website_content_versions`, `website_media_assets`, `public-website-media` bucket (optional `marketing_content_items`). Build `/command/website` (typed slot editor w/ zero raw HTML/JS, pricing sync guard, SEO/AEO/GEO/LLMO & `llms*.txt` validator, draft/preview/publish/rollback, media ref-count guard, monitoring). Build `/command/growth` (unified view over Command Workspace CRM + `/api/sales/v1/*`, Star console respecting outreach pause, marketing calendar, Metricool = `NOT_INTEGRATED`, growth intelligence). | P2, P4 | **L** | Website publish/rollback, SEO build gate, 3D site untouched, Growth isolation tests pass |
| **P8** | **Div 10 (Platform Config & Automation) & Div 11 (Security, Governance & Compliance):** Add `platform_config_entries`, `platform_config_versions`, `feature_flags` (migrating AI routing into unified config!). Build `/command/platform-config` (9-stage lifecycle, optimistic concurrency, 5-scope flags, automation view over `pg_cron`/Fleet, zero SQL/shell). Complete `/command/security` (roles admin, federated immutable audit explorer + safe export, PQC rotation wrapper, session revocation, GDPR/DSR/consent hub, AI prompt-injection posture). Enable feature-flagged `/admin → /command` redirect. | P1, P5, P6, P7 | **M–L** | Config publish/rollback, flag precedence, PQC rotation (test key), audit immutability pass |
| **P9** | **Div 12 (StarX Executive Intelligence):** Add `executive_threads`, `executive_messages`, `executive_reports`; extend `sxie_action_executions` (`domain_scope`, `executive_class`, `requested_by_actor_type`). Build least-privilege cross-division read adapters, epistemic formatter (Facts/Estimates/Inferences/Missing/Actions), 8 report types (scheduled via `cron/process-jobs`), Class A/B/C/D allowlisted tool registry, **self-approval block**, global executive emergency pause, `/command/executive`. | P3–P8 | **L** | Grounding, tool auth, Class C sealed approval, self-approval block, prompt-injection tests pass |
| **P10** | **Cross-Division Integration & Regression:** Run all 60 scenarios in [TEST_STRATEGY.md](TEST_STRATEGY.md), PG `17.12` TCP replay, existing 35 CI checks, `test:security`, `test:integrity`, `test:seo:build`, `test:user-behavior`, clean-copy Playwright E2E. | P3–P9 | **L** | 0 P0/P1 defects; all mandatory gates PASS |
| **P11** | **Performance, Accessibility, Visual Refinement:** Measure API p95, search, tables, RSC bundle size; WCAG 2.1 AA audit; CSP review (`vercel.json`); Playwright captures across **all 12 divisions** (desktop/laptop/tablet/mobile + all states); repair defects. | P10 | **M** | Budgets met; visual review clean |
| **P12** | **Final Acceptance & Controlled Rollout:** Complete audits, finalize `FINAL_ACCEPTANCE_REPORT.md` weighted score (`>= 9.7/10`, never `10/10`), update `execution-state.json`, rollback verification. Hosted migration push & prod deploy require explicit owner release authorization. | P11 | **S–M** | Signed-off release readiness |

---

## Rollback & Safety Strategy
- Strictly **additive expand-only migrations** (`> 20261219100000`) — previous deployment (`dpl_nytxTj4nU6ZkxdVUknscojmNM9MV`) stays schema-compatible for instant Vercel rollback.
- Feature-flagged `/admin → /command` cutover (instant flip-back, zero DB revert needed).
- Credential vault keeps `grace` row + `process.env.*` fallback.
- Executive autonomy has single-toggle kill switch (`executive.autonomy_paused`).
- **Total Complexity:** `6 × L`, `2 × M–L`, `3 × M`, `1 × S–M` (`12` implementation phases; `~28–36` incremental verified checkpoints).
