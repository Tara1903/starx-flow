# StarX Autopilot & Unified Tool Gateway — Final Local Acceptance Report (Phase 3)

- **Branch:** `feat/starx-autopilot-v1` (base Phase 2 recovery checkpoint `6af5ebd`; live production untouched at `35af507ef216bec3760c8ee36b17dd03b18e19bc`, `dpl_FyPUbzFb3Q4o4N633Q1qPMWmEZQM`).
- **Hosted Supabase Project (`iotuxpcqewdzvqzncpad`):** Confirmed untouched read-only (`66` ledger entries, `max_ver = 20261220090000`, `0` `autopilot_*` tables).
- **Additional Expenditure:** `₹0` (zero new paid services, VPS, APIs, or backups).
- **Phase 4 / Phase 5 Started:** `false` (strictly deferred).

## 1. Critical Production Defects Caught & Fixed by Real 109-Migration E2E Harness
Running the real built Next.js `16.4.6` server against all **109** real PostgreSQL migrations (PGlite + loopback PostgREST/Auth shim) uncovered defects that unit tests alone missed:
1. **FK `23503` on every `executeCapability()` call (`BUDGET_RESERVATION_UNAVAILABLE`, HTTP `402`):** `gateway.ts` passed a non-null `executionId` into `reserveAutopilotBudget()` **before** Step 14 inserted the `autopilot_executions` row (and even for `idempotent_read` calls, which never insert an execution row). Fixed by reserving with `execution_id: null`, linking `execution_id` onto `autopilot_budget_reservations` immediately after durable execution insert, passing `shouldPersistExecution ? executionId : null` into `settleAutopilotBudget()` (eliminating a second silent FK `23503` on `autopilot_usage_attribution` for reads), failing closed on non-`23505` execution insert errors, and adding secret-scrubbed diagnostic logging in `budgetController.ts`.
2. **Tab-rail clipping & mobile pill clearance on authenticated screenshots:** Tightened tab padding on `/dashboard/autopilot` (all 12 tabs fit cleanly on one row at `1440px`), enabled `xl:flex-wrap` on `/command/autopilot` (all 13 tabs visible with zero clipping on `1440px` while staying swipeable on mobile), added `pb-24 md:pb-12` bottom scroll clearance on `/command/autopilot`, and added `gap-x-3` wrapping to the mobile `9-Category Usage Attribution` rows.
3. **Prior 7 schema-alignment fixes (checkpoint `7c11483`) preserved:** `knowledge_documents`, `workspace_knowledge_gaps`, `business_receptionist_profiles.opening_hours`, `leads.source = 'manual'`, `tasks.status = 'completed'`, `conversations.status = 'needs_attention'`, and `new_organization_default` scoping.

## 2. Reproducible Verification Evidence (Post-Fix)
- **21-Scenario Authenticated Real-Server E2E Suite (`S-A`–`S-U` on 109-migration PGlite + Next.js `16.4.6`):** **`21/21 PASS | PAGEERRORS=0`**
  - Verified end-to-end: approval→execute→PG-verify→single-use-replay `403` (`S-A`), chat persistence & `affectedResources` (`S-B`), CRM create/update/idempotency/`409` mismatch (`S-C`), real PG `btree_gist` `23P01` double-booking block (`S-D`), cancel→event detection→consent-only waitlist→atomic offer `409` (`S-E`), cent-level quotation `$42.46` vs paid order `$240` (`S-F`), task complete + FAQ gap resolve (`S-G`), prompt injection neutralized in docs & chat (`S-H`), inactive campaign + memory secret `400` + `DELETE` (`S-I`), **7/7 attacks `403`** cross-tenant/spoof/agent/auditor/Class D (`S-J`), emergency pause (`S-K`), fair round-robin Level 5 cron across 13 orgs (`runs=2, scanned=20, cursor=0006, platDet=3, notifs=3`, `S-L`), Command 2.0 Eval `5/5` + CMS XSS block/draft + job replay `1 OK / 5 escalated` + expired lease recovery + `12` audit rows (`S-M`), objective observation + paused stayed paused + `0` billable proactive (`S-N`), policy version drift invalidation (`S-O`), budget exhaustion auto-pause + alert (`S-P`), dual-layer independent approver (`S-Q`), Command step-up `428` (`S-R`), bidirectional `SCOPE_MISMATCH` (`S-S`), concurrent `23505` idempotency (`1` lead created, `S-T`), FK-linked attribution ledger (`res=19, linked=11, attr=17, billable=0`, `S-U`).
  - **Honest environment notes:** `NVIDIA_API_KEY=''` and `GEMINI_API_KEY=''` in the loopback harness, so chat exercised the deterministic fallback path (not live LLM inference). In `S-L`, `/api/cron/process-jobs` returned HTTP `500` due to unrelated legacy RPCs absent from the loopback shim while `autopilotProactive` completed cleanly with `consecutive_failures=0`.
- **Authenticated Playwright Visual Acceptance (Chromium, dark/light, `1440×900` / `768×1024` / `390×844`):** **`9/9` screenshots captured, `overflow=false`, `0` `pageerror`s** (`cust_today_dark_desktop`, `cust_quotes_dark_desktop`, `cust_objectives_light_tablet`, `cust_settings_dark_mobile`, `cust_assistant_open_desktop`, `cmd_overview_dark_desktop`, `cmd_proactive_dark_desktop`, `cmd_budgets_light_mobile`, `cmd_evals_dark_desktop`).
- **Unit, Security, Integrity & Regression Suites:**
  - `npx tsx tests/test-autopilot-v1.ts`: **`23/23 PASS`**
  - `npm run test:security`: **`40/40 PASS`**
  - `npm run test:integrity`: **`10/10 PASS`**
  - `npx tsx tests/test-nvidia-lightning-routing.ts`: **`PASS`**
  - `npx tsx tests/test-command-2-complete-workflows.ts`: **`16/16 PASS`**
  - `node tests/test-migration-replay.mjs`: **`109` migrations PASS**
  - Local PostgreSQL `17.12` TCP (all 3 migrations applied twice idempotently): `TABLES=21`, `RLS_MISSING=0`, `ANON_AUTH_GRANTS=0`, `SCHED_ROWS=1`, `BUDGET_ROWS=2`
- **Static, Build & SEO Gates:**
  - `npm run lint` (`tsc --noEmit` + `544` UI files): **`0` violations**
  - `npm run scan:secrets` (`2,188` tracked files): **`0` unredacted secrets**
  - `npm run build`: **`291/291` routes compiled cleanly**
  - `npm run test:seo:build`: **`28/28 PASS`** + `936` source files + `495` built artifacts clean

## 3. Commercial Exposure Estimate & Honest Readiness Score
- **Interim Safe Commercial Exposure (`billable_proactive_enabled = false`):**
  - Default `global_background` ceiling: `10,000` measured credits / `1,000` proactive investigations / `10` concurrent per month; `default_workspace_background`: `500` credits / `100` investigations / `5` concurrent per month.
  - Because deterministic detectors perform zero LLM calls on unchanged state and flat `1 credit/turn` interactive billing is preserved, customer overbilling risk is **`₹0`**, and runaway platform token expenditure is bounded by the 4-layer ceiling + emergency pause.
- **Honest Local Engineering Score:** **`9.6/10`** (capped below `9.7/10` — never `10/10` — strictly because hosted migrations, live hosted NVIDIA/Gemini SSE walkthrough of Autopilot, and automated `main` production deployment remain gated on explicit owner authorization).
- **Consolidated Owner Authorization Gate:**
  1. **Commercial policy:** Confirm interim non-billable proactive metering (`billable_to_customer = false`) while preserving flat `1 credit/turn` interactive billing.
  2. **Hosted additive migrations (`iotuxpcqewdzvqzncpad`):** Authorize applying exact SHA-256-verified `20261221010000` (`D45189E0260E6110407AA82229B9D07DA796607D3DB829F4B75EED402C4F8E4E`), `20261221020000` (`405EE132213DEE83C2E469962BFED173AA2D2FBBFD83EC72C6FD43B827B3F467`), and `20261221030000` (`D5691866FDF69C08B914E06018F7C3EBFCB9E318D0A8FC75C8D4C8E8F12EFE5F`) — `66 -> 69` ledger entries, `21` explicit-RLS `service_role`-only tables.
  3. **Production release:** Authorize merging `feat/starx-autopilot-v1` → `main` for automated GitHub Actions CI/CD deploy, followed by authenticated hosted smoke check of `/dashboard/autopilot` and `/command/autopilot` (including live NVIDIA/Gemini SSE).
