# M27 Owner Approval Package — StarX Flow Phase 6 (M26.2 Final Local RC)

> **Status:** **`STOPPED_AT_M27_AWAITING_OWNER_DECISION`**
> **NO merge to `main`, NO push, NO production deploy, NO production mutations, `0` database migrations, `₹0` additional spend.**
> **Recommended Decision:** **HOLD production promotion until the Phase 5.1 `6.52 GiB/day` unattributed temp-IO diagnostic (below) is reviewed**, OR approve M27 release *explicitly accepting* that temp IO remains under separate Phase 5.1 investigation.

## 1. Candidate Identity & Git Ancestry
- **Branch:** `feat/phase-6-customer-experience` (local only)
- **Prior Protected Checkpoints:**
  - `463798e` — M00–M02 planning docs (27 docs), D-601..D-606
  - `813eb86` — M03 unified UI primitives, semantic tokens, glass cascade, scoped font preloads
  - `b543979` — M04–M26 shared shell, workspace context, BFFs, notifications, first audit fixes
  - `e82f9e6` — M26.1 runtime acceptance, visual QA, and security hardening
  - **M26.2 checkpoint:** committed immediately after this package (HEAD after commit; parent `e82f9e6`)
- **Live Production Baseline (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, Tokyo `hnd1`)
- **Merge Base (`HEAD` ↔ `origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (exact clean linear ancestry; **122 files** changed prior to M26.2 + 8 surgical `src/` edits + `tests/phase6-m262/` + evidence/docs in M26.2)
- **Database Migrations Added:** **`0`** (`git diff --name-only origin/main...HEAD -- supabase/migrations/` is empty; hosted ledger stays **`80`**)

## 2. M26.2 Source Changes (8 Files, `+178/-78` vs `e82f9e6`)
- **`src/store/authStore.ts`** (Medium #5 closed): Narrow explicit select on `fetchChannels` (`id, channel_key, is_connected, credentials, last_synced`); monotonic `channelsFetchGen`, `logsFetchGen`, `chartFetchGen`, and separate **`executionLogsSubGen`** (preventing routine `fetchLogs()` refreshes from silencing existing Realtime `INSERT` closures AND preventing post-await zombie Realtime channels after teardown/sign-out); `typeof window === 'undefined'` guard; `id` dedupe.
- **`src/lib/crm/organizationHelper.ts`** (Low #8 closed): `lookupExistingOrganizationId` now verifies `organization_members` when `preferredOrgId !== userId` (preserving anonymous public widget `(orgId, orgId)` lookup with separate cache key).
- **`src/components/dashboard/WorkspaceIntelligencePanel.tsx`**, **`src/components/dashboard/SmartSetupChecklist.tsx`**, **`src/app/dashboard/connect/page.tsx`** (Low #10 closed): Surface `!res.ok` / `j.ok === false` / network failures via `role="alert"` banners (`connect/page.tsx` banner placed above all tab panels; clears on tab switch).
- **`src/app/dashboard/autopilot/page.tsx`**, **`src/app/dashboard/workforce/page.tsx`**, **`src/components/autopilot/AutopilotAssistant.tsx`** (Low #11 closed): Replaced all 38 `font-[family-name:var(--font-sx-mono)]` usages with `font-mono` (verified loaded as `"Geist Mono"` on `/dashboard/workforce`).

## 3. Local Verification Results (Final M26.2 Candidate)
| Check | Result |
|---|---|
| `npm run lint` (`tsc --noEmit` + design audit) | **PASS** (`0` violations / `608` UI files) |
| `npx tsx tests/phase6-m262/realtime-verification.ts` | **PASS** (`10/10`: `ORG-1..3`, `RT-INBOX-1..4`, `RT-LOGS-1..2`, `AUTH-CH-1`) |
| `npx tsx tests/test-phase6-customer-experience.ts` | **PASS** (`11/11`) |
| `npx tsx tests/phase6-m261/error-propagation.test.ts` | **PASS** |
| `npx tsx tests/test-voice-simulation-isolation.mjs` | **PASS** (`403` default-off, `503` fail-closed, `401`) |
| `npm run test:schema` | **PASS** (`4/4`: 25 tables, 17 RPCs, 120 migrations, 905 src, 193 tests) |
| `npm run test:integrity` | **PASS** (`10/10`) |
| `npm run test:security` | **PASS** (`40/40`) |
| `npx tsx tests/test-phase51-resource-efficiency.ts` | **PASS** (`4/4`, PGlite) |
| `npx tsx tests/test-workforce-v1.ts` | **PASS** (`13/13`) |
| `npx tsx tests/test-autopilot-v1.ts` | **PASS** (`25/25`) |
| `npx tsx tests/test-connect-v1.ts` | **PASS** (`16/16`) |
| `npm run scan:secrets` | **PASS** (`0` secrets / `2,425` files) |
| `npm run test:seo` | **PASS** (`28/28`) |
| `npm run build` + `npm run test:seo:build` | **PASS** (`324/324` static/SSG pages + dynamic + Proxy; `28/28` SEO + `1,019` src + `546` `.next/` artifacts) |
| Clean-copy PGlite + Playwright (`tests/phase6-m262/run.mjs`) | **PASS** (`apiCode: 0`, `uiCode: 0`, `idleCode: 0`; `14/14` API/E2E, **`56` captures**, `0` overflow, `0` page errors, `31` WS 404 console errors / **`0` non-WS**) |
| Independent `code-reviewer` | **PASS** (**`0` Critical, `0` High, `0` Medium**, `5` non-blocking Low notes) |

## 4. Phase 5.1 Elapsed Production Observation (`t-obs0 → t-obs24` = **`CONDITIONAL`**)
- **Window:** `2026-12-23T12:15:22Z → 2026-12-24T18:40:37Z` (**`30.421 h`**), zero counter resets (`pg_stat_database.stats_reset = NULL`). Evidence: `docs/phase-5.1-resource-efficiency/evidence/t-obs24-delta.json`.
- **Scheduler Fix Verified Live:** `net.http_request_queue` **`+124` (`~97.8/day` vs `1,440/day` = `-93.2%`)**, `scheduler_dispatch_receipts` `+124 ins / +248 upd` (`1:1`), `autopilot_scheduler_state` `+228 upd` (`~7.5/hr` vs `60/hr` = `-87.5%`), `delta_xact_rollback = 0`, `delta_blks_read = 1`, `db_size_bytes = +0.56 MiB`.
- **Unresolved Temp IO (`CONDITIONAL`):** `delta_temp_files = +3,079` (`~101.2/hr`), **`delta_temp_bytes = +8.26 GiB` (`6.52 GiB/day` normalized, avg `2.88 MiB/file`)**. `pg_stat_statements` retained only `4.2 MiB` (`0.05%`); **`99.95%` is unattributed**. Also noted: `delta_wal_buffers_full = +1,423,391` (`2.3 B/full`) and `net._http_response` total `99.69 MiB` (`pg_net 0.20.0`).
- **Next Bounded Diagnostic Plan (zero cost, zero resets, zero config changes):** (1) `pg_stat_statements_info.dealloc`; (2) read-only `SHOW log_temp_files/track_utility/max/work_mem/wal_buffers/synchronous_commit`; (3) Supabase Dashboard Postgres Logs (`temporary file` filter) & Database Reports; (4) one `pg_stat_activity` count by `usename`/`application_name`; (5) optimize confirmed app query or escalate platform spills to Supabase Support.

## 5. Final Visual, Accessibility & Resource Findings
- **Visual Inspection (`evidence/m26.2/screenshots/`, 56 PNGs):** Confirmed settled light mode (`business-os-1440x900-light.png`), clean `1280×720` topbar without squeeze, unobstructed `360×740` mobile Workforce view, wrapped 12 Autopilot tabs, USD CRM currency, updated Settings RLS copy, dark-mode Business OS, and crisp light-mode Notifications overlay.
- **Real A11y Findings (honest, non-blocking):**
  - **PASS:** `0` unnamed buttons, `0` unlabeled inputs, `0` missing `alt`, `1` `h1`, `0` heading skips, `0` duplicate `id`s, `0` low-contrast samples on dark Business OS / Workforce / Autopilot / Connect / mobile `390×844`, `Escape` closes Notifications, `nonAdminNotifCheck` PASS, Geist Mono verified on `/dashboard/workforce`.
  - **Open Polish:** `businessOsLight` reported `59` muted/sidebar labels slightly below 4.5:1 (`3.89–4.46:1`, e.g. `Pro`, `BrightSmile Dental Clinic` subtitle, `Business OS`, `Inbox`; note `effectiveBg` had a dark fallback for translucent ancestors — verify exact painted values before tweaking tokens). `mobile390BusinessOs` reported `10` controls `< 36px` height (`32×32` topbar icons, `38×30` checklist buttons, `27px` CTAs, `17px` `Skip for now`).
- **10-Minute Bounded Local Idle Measurement (`evidence/m26.2/resource-10min-report.json`):**
  - Initial `/dashboard?section=overview` load: `3,466 ms` (down from `6,040 ms`), `20` API reqs (`2×` on 6 hydration endpoints), `125` fixture DB ops.
  - **5m Visible Idle:** **`0` HTTP API reqs, `0` DB ops, `0` unchanged writes** (`30` WS reconnect attempts to missing local `/realtime/v1/websocket`; note JSON `writeCalls: 30` reflects `'WS'` method matching non-GET).
  - **5m Hidden Idle:** **`0` HTTP API reqs, `0` DB ops, `0` unchanged writes** (`30` WS reconnect attempts).
  - **25s Hidden Conversations:** **`0` HTTP API reqs, `0` DB ops** (`4` WS reconnect attempts) — confirms offline 10s poll obeys `document.visibilityState === 'hidden'`.
  - **Workspace Switch (`ORG_A ↔ ORG_B`):** `200`/`200`, `USD`/`INR`, `4` API reqs, `28` DB ops, `0` page reloads.
  - **Static JS Chunks (`.next/static/chunks`):** `446` JS files, `5.96 MiB` total, largest `app/page-*.js` (`782 KB`, public WebGL hero).

## 6. Environment, CI/CD, Rollback & M28 Hosted Verification Plan
- **Required Env Requirement (D-603):** **`NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` must remain UNSET or `false` in Production.** Preserve all existing production env vars (`CONNECT_*`, `WEB_CHAT_SESSION_SECRET`, `SCHEDULER_RETENTION_ENABLED=false`).
- **Protected CI/CD Pipeline:** `vercel.json` keeps `"regions": ["hnd1"]` and `"git": { "deploymentEnabled": { "main": false } }`. Merge to `main` (no force-push) runs `.github/workflows/vercel-deploy.yml` (checks → staged deploy → candidate verify → auto-promote → smoke).
- **Instant Rollback:** Re-promote **`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`** (`0058e54`, Tokyo `hnd1`); `0` DB schema rollback needed.
- **M28 Post-Approval Hosted Verification:** Verify live `dpl_...` & `bom1::hnd1`, hosted Supabase Realtime WebSocket delivery (`inbox_changes:${orgId}` + `execution_logs:${userId}`) on live `wss://`, authenticated multi-workspace smoke checks with synthetic accounts, `0` idle scheduler receipts, and `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` disabled (`403 FEATURE_DISABLED`).
- **Remaining External Dependencies:** Phase 5.1 temp-IO diagnosis & `pg_net >= 0.20.3` upgrade, physical mobile Safari & VoiceOver/NVDA sweep, Meta App Review, live Gemini/NVIDIA/Resend/Creem checks, and distributed WAF/edge rate limiting before unrestricted public launch.

## 7. Honest Weighted Score: **`9.5 / 10`** (`M26_2_FINAL_LOCAL_RC_READY_STOPPED_AT_M27`)
*(Strictly below `9.7/10` until Phase 5.1 temp IO closes and M28 hosted/Realtime/external provider checks pass.)*
