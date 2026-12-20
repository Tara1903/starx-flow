# StarX Command 2.0 — Current System Audit (Definitive Revision)

**Audit Date:** 2026-12-20  
**Scope:** Complete read-only audit of `c:/Web Apps/starx-flow` (`feat/backend-final-completion` @ `1e2a686`) expanded for all 12 definitive divisions (adding Website/SEO/Media, Growth/Marketing/Metricool, Developer API Keys, and Executive Intelligence/SXIE approvals). Zero application files modified.

---

## 1. Repository, Git & Live Production Snapshot

| Dimension | Verified State |
|---|---|
| Active branch / `origin/main` / local `main` | `feat/backend-final-completion` @ `1e2a686` · `origin/main` `f7a52a1` (`+2`/`-0`) · local `main` `cfac205` (`-76`) |
| Production deployment | `dpl_nytxTj4nU6ZkxdVUknscojmNM9MV` (`READY`, `2026-12-20 14:10:57 IST`) on `https://starx-flow.runs-on.dev/` |
| Live `/api/health` | `200 ok`, `database: configured`, `ai: ready`, `email: configured`, `nodeMajor: 24`, `pqcRuntimeSupported: true` (`2026-12-20T09:21:50.066Z`) |
| CI / Scheduler runs | Green: `50602666837` (Release `f7a52a1`), `50602666812` (CI `f7a52a1`), `50598394995` (Cron `6710cdf`). Superseded failures: `50371804185` (`c1305f5`), `50325721391` (`409c845`). |
| Database migrations | **`97` local SQL files** (`001` → `20261219100000`); **`57` hosted ledger entries** (`PG 17.6`). |
| Uncommitted files preserved | `.idea/`, `docs/audit/`, `docs/development/COMMERCIAL-CHECKOUT-VERIFICATION.md`, `docs/final-completion-audit/`, `docs/investor-due-diligence/`, `docs/release/starx-flow-1.0/*`, `next-env.d.ts` |
| Native Rust vs TS default | `.sxie-native/starx-sxie-wave1.linux-x64-gnu.node` + `crates/sxie-wave1/`; production default **TypeScript** (`wave1.ts:24-27`) |

---

## 2. Existing Admin Surface (`/admin`, 8 `/api/admin/*`, 12 components)

*(All Phase 0 findings preserved verbatim.)*

- **Pages (`src/app/admin/`):** `page.tsx` (client-only gate, no `layout.tsx`, no `proxy.ts`/`middleware.ts`, hardcoded `admin@starxflow.com`), `login/page.tsx` (client-side lockout, email check `:31`, misleading audit text `:193`), `setup/page.tsx` (redirect stub).
- **8 `/api/admin/*` Routes:**
  1. `audit/route.ts` — Bearer-only `['admin','super_admin']`, limit 50, omits `changes`/`ip_address`/`user_agent` (`tests/test-admin-audit.ts:27`).
  2. `clients/route.ts` — omits `single_platform` (`:5`), unbounded `workflows`/`conversations` scans (`:115,129`), `PATCH` ignores caller `status` when `plan` sent (`:216`), `DELETE` checks `subscriptions.user_id` only, swallows delete errors, orphans `auth.users`/`organizations`, zero audit.
  3. `commercial/route.ts` — **`verifyPlatformAdmin` (`platformAdmin.ts:30`) locks out `super_admin`!** GET ignores errors; numeric-only overrides; revoke omits `.eq('organization_id', ...)`, no `revoked_by`, zero audit.
  4. `demo-requests/route.ts` — `parseInt` lacks NaN guard, no UUID check, no notes length cap, **leaks raw `err.message`** (`:72,128`), zero audit.
  5. `integrations/health/route.ts` — **locks out `super_admin`**, zero UI.
  6. `releases/route.ts` — strongest existing admin route (Android APK lifecycle + Storage + audit + FCM); ignores DB error on `existing` (`:158`) & fallback update (`:337`).
  7. `security/pqc/route.ts` — read-only PQC summary, zero UI, no rotation endpoint.
  8. `support/route.ts` — hardcoded `ADMIN_SUPPORT_ORG_ID` (`215ae89e-...`), `ADMIN_SUPPORT_OWNER_ID` (`230a2984-...`), phone `+1 555-155-5475`, `wabaId` `1139426225454489`; acts as owner UUID; zero audit.
- **12 Admin UI Components (`src/components/admin/`):**
  - `AdminToolbar.tsx:60-69` **collides `Ctrl/Cmd+K`** with global `CommandCenter.tsx`; static fake `"Database sync verified"` notice (`:186-194`); static `"RLS and RBAC enforced"` label.
  - `AdminCharts.tsx:27-61` **fabricates** rising curves (`Math.max(totalRevenue, 100)`); `AdminOverviewView.tsx` & `AdminAnalyticsView.tsx` omit `single_platform`, hardcode `enterprise = $299`, mix `$` and `€`; `timeRange` is dead in `AdminAnalyticsView`.
  - `AdminClientsView.tsx` omits `single_platform`, unsafe CSV export, browser `supabase.from('profiles').delete()` fallback.
  - `AdminLeadsView.tsx` read-only `notes` modal, unsafe CSV export.
  - `AdminPlansView.tsx:34` **hardcodes `localStorage.getItem("sb-iotuxpcqewdzvqzncpad-auth-token")`**, truncates add-ons `.slice(0, 18)` (`:475`), never calls `GET /api/admin/commercial`, static `"Creem billing synced"` badge, omits `single_platform`.
  - `AdminSupportView.tsx` hardcoded phone/Phone ID/WABA ID/prod URLs; static `"System token active"`.
  - `AdminSettingsView.tsx` read-only 50 `audit_logs`.

---

## 3. Expanded Audit for Newly Elevated Divisions (04, 07, 09, 12)

### 3.1 Division 04 — Website & Content
- **Routes:** `56` indexed URLs in [src/app/sitemap.ts](file:///c:/Web%20Apps/starx-flow/src/app/sitemap.ts) (`8` base, `6` trust, `6` pillar, `2` legal, `13` industry, `13` comparison, `2` scenario/use-case, `6` resource articles) — **100% static TSX**.
- **SEO / AI Discovery:** `src/lib/seoConfig.ts` (`PAGE_META`), `src/app/robots.ts` (allows `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `ChatGPT-User`, `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`; blocks `Bytespider`, `CCBot`), `public/llms.txt`, `public/llms-full.txt`, `src/components/seo/SchemaMarkup.tsx`.
- **Media:** Static files under `public/`; only `mobile-releases` Supabase Storage bucket observed in code.
- **Gap:** **Zero** CMS tables, `content_blocks`, changelog, announcements, or media metadata registry exist in `src/` or `supabase/migrations/`.

### 3.2 Division 07 — Growth, Sales & Marketing
- **Existing Assets:** `src/app/dashboard/sales/page.tsx` + `src/screens/dashboard/SalesOpsSection.tsx` (1,612 lines, 6 tabs) + **24 `/api/sales/*` routes** + `campaigns` / `campaign_recipients` (`002`) + `founding100_*` (`20261207100000`) + `demo_requests` (`011`).
- **Metricool Check (Direct Grep):** **`0` references** across `src/` and `supabase/migrations/` — **external tool only, `NOT_INTEGRATED`.**
- **Founding 100 Security Finding (NEW!):** `20261207100000_sales_ops_and_founding_100.sql:506` sets `CREATE POLICY f100_campaigns_read ON public.founding100_campaigns FOR SELECT TO authenticated, service_role USING (true);` — allows **any authenticated customer** to read Founding 100 campaign rows (even unpublished/draft!). Must restrict in Phase 1/4!
- **Sales Security Defects:** `salesApiService.ts:1724,1811-1870` self-promotion to `founder_approver`; `capabilityProfile.ts:278-280` implicit elevation; `oauthServer.ts:33` hardcoded secret fallback + unconsumed `jti`; `salesApiService.ts:215` cursor secret fallback; `capabilityProfile.ts:624` `verifyBrowserSameOrigin` returns `true` when both `Origin`/`Referer` absent; `DashboardSidebar.tsx:44` creates `sales.workspace.denied` audit noise on every customer `/dashboard` load; `founding100Engine.ts` webhook runs **in-memory only**.

### 3.3 Division 09 — Integration & Developer Platform
- **Existing Assets:** `healthService.ts` (7-axis, 9 customer / 8 platform items), `provider_webhook_events`, `integration_sync_logs`, `connected_accounts`, `/api/mcp` (disabled `503` unless `SALES_MCP_ENABLED === 'true'`), `sales_oauth_*` (`sxf_mcp_...`), `plans.ts` `api_keys` quotas (`1/2/5/15/30`).
- **Gap:** **Zero** `api_keys` / `developer_api_keys` table exists (`BillingMarketplacePanel.tsx:151` renders `used: null`). No API catalog/docs/safe-tester UI or webhook inspection/retry console.

### 3.4 Division 12 — StarX Executive Intelligence
- **Existing Assets:** `AIProvider`, `ModelGateway`, `src/lib/sxie/**`, **durable approval ledger `public.sxie_action_executions`** (`20261211010000:174`, `20261217040000` AES-256-GCM sealed approval snapshots, `src/app/api/sxie/actions/route.ts`), `workspace_insights`, `ai_intelligence_traces`.
- **Gap:** Zero `executive_threads`/`executive_messages`/`executive_reports` tables, zero cross-division least-privilege context engine, zero Class A/B/C/D executive tool registry, zero founder briefing scheduler.

### 3.5 Typography Verification (Direct Read `src/app/layout.tsx:2`)
- **Loaded today:** `Geist_Mono` (`--font-sx-mono`), `Inter_Tight` (`--font-sx-sans`), `Inter`, `Plus_Jakarta_Sans`, `JetBrains_Mono`, `Cormorant_Garamond`, `Instrument_Serif`, `Barlow`, local `Playfair Display`.
- **Note:** `Geist` (sans) is **not** currently imported — see `ADR-003` in [DECISION_LOG.md](DECISION_LOG.md).

---

## 4. Summary of All Previously Discovered Defects (Preserved)

- **Security:** `platformAdmin.ts:30` `super_admin` lockout; 3 conflicting role taxonomies; zero `proxy.ts`/`middleware.ts`; zero step-up/AAL2; unsigned `starx-workspace` cookie; `adminStore`/`authStore` `window` leaks in prod; `adminStore` non-prod email bypass; `audit_logs` member INSERT policy (`20261126110000:512`); in-memory `DistributedRateLimiter` (`distributed_rate_limit_buckets` unused); CSV formula injection (`AdminClientsView:166`, `AdminLeadsView:103`); `vercel.json` CSP `'unsafe-eval' 'unsafe-inline'`; `f100_campaigns_read` overly permissive RLS (**NEW**).
- **Commercial:** `creemWebhookHandler.ts:330` recurring add-ons broken + missing unique index + `expires_at: null` + unchecked updates + no refund reversal + catalog vs discounted `subscriptions.amount`; `BillingMarketplacePanel.tsx:551` `$0.00 USD` bug; `creemClient.ts:329`, `admin/clients:5`, `set_manual_workspace_billing`, 4 UI views omit `single_platform`; `addons/checkout` uses live product IDs in test mode; `billingService` uses `proration-charge-immediately` on downgrades; `billing/checkout` passes unvalidated `discountCode`; `20261207201000:54` states `"10 workspaces"` (canonical **`5`**); `APPROVED-1.0-SCOPE.md:102` states `"14-day trial"` (canonical **`7-day`**); binary vs decimal MB; flat 1-credit live SQL vs cost-weighted docs; `entitlements/route.ts` child org add-on query; `entitlement_overrides` numeric-only; `test-billing-entitlements.ts:171` `enterprise` conflict.
- **AI & Runtime:** `AIProvider.callNvidiaMultiTurn` ignores non-OK `429`/`5xx` for cooldown/circuit breaker (`:807-814`) and sends `image_url` to non-vision Lightning (`:747-752`); `AI_REFERENCE_COSTS` (`plans.ts:1042-1069`) omits Lightning & Flash-Lite; `ModelGateway.stream()` is buffered 48-char slicing (distinct from verified direct NVIDIA SSE!); serverless in-memory state in `ModelGateway.circuits`/`tracer.ts`/`PlanningEngine`/etc.; `sandbox/route.ts` logs `estimated_cost_usd: 0`; legacy Edge `ai-processor` defaults to `gemini-3.8-flash` & Graph `v18.0`; stale top sections of `LIVE_AI_EVALUATION_REPORT.md`, `PROVIDER_STATUS.md`, `DATABASE_STATE.md`.
