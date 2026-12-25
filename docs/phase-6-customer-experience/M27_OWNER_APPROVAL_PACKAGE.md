# M27 Owner Approval Package — StarX Flow Phase 6 (M26.3 Final Local RC)

> **Status:** **`STOPPED_AT_M27_AWAITING_OWNER_DECISION`**
> **NO merge to `main`, NO push, NO production deploy, NO production mutations, `0` database migrations, `₹0` additional spend.**
> **Phase 5.2 Boundary:** Codex's independent Phase 5.2.1 worktree (`C:\Web Apps\starx-flow-phase52`, `feat/phase-5.2-deep-resource-optimization`) was NOT touched, modified, or duplicated. See [`PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md`](./PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md).
> **Recommended Decision:** **HOLD production promotion until Phase 5.2.1 closes the `6.52 GiB/day` temp-IO investigation**, OR approve M27 release *explicitly accepting* that temp IO remains tracked under Phase 5.1/5.2.

## 1. Candidate Identity & Git Ancestry
- **Branch:** `feat/phase-6-customer-experience` (local only)
- **Frozen Accepted Runtime Candidate SHA:** **`a4b682f82dda8c6106a9769fae0c370847302c81`** (`a4b682f`)
- **Freeze & Handoff Record:** [`M26_3_FINAL_CANDIDATE_FREEZE.md`](./M26_3_FINAL_CANDIDATE_FREEZE.md) *(corrects attribution of the `16` browser `404` entries vs server-side `get_organization_entitlements_snapshot` fixture `404 PGRST202`, documents WCAG 2.2 SC 2.5.8 status of the 5 visible small mobile controls, and locks M28 requirements)*
- **Prior Protected Checkpoints:** `463798e` → `813eb86` → `b543979` → `e82f9e6` → `f217fc0` → **`a4b682f`**
- **Live Production Baseline (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, Tokyo `hnd1`)
- **Merge Base (`HEAD` ↔ `origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (exact clean linear ancestry; **122 files** changed prior to M26.2 + 8 surgical `src/` edits + `tests/phase6-m262/` + evidence/docs in M26.2)
- **Database Migrations Added:** **`0`** (`git diff --name-only origin/main...HEAD -- supabase/migrations/` is empty; hosted ledger stays **`80`**)

## 2. M26.3 Targeted Final Polish Changes (vs `f217fc0`)
- **`src/styles/liquid-emerald.css`**: Deepened light-mode text/accent tokens (`--sx-text-secondary: #475569`, `--sx-text-muted: #526071`, `--sx-selected/hover/premium/focus/success-text: #06634A`, `--sx-warning-text: #92400E`, `--sx-error-text: #B91C1C`, `--sx-integration: #0369A1`). Dark mode untouched. **Composited WCAG 2.2 AA contrast failures dropped `59 → 0` (`186/186` Business OS light, `60/60` Connect light).**
- **`src/lib/supabase.ts`**: Added `realtimeReconnectAfterMs(tries)` bounded progressive backoff (`1s → 2s → 5s → 10s → 30s → 60s` cap) — **`12 → 6` WS reconnect attempts over `120s` (`-50%`)**, `0` HTTP/DB ops.
- **`src/store/authStore.ts`**: Single-flight `hydratingUserId` + `hydratingPromise` dedupe inside `applyAuthenticatedSession()` (cleared in `finally`, `clearSignedOutSession`, and `logout`). Eliminated concurrent `2×` hydration on dashboard load.
- **`src/store/dashboardStore.ts` + `src/components/dashboard/DashboardShell.tsx`**: `subscribeToInbox(scope.organizationId)` passes already-verified org ID directly, eliminating the redundant `/api/team/workspaces` fetch. **Initial `/dashboard` dropped `20 → 14` API calls (`-30%`, `1×` every endpoint!) and `125 → 101` fixture DB ops (`-19.2%`).**
- **`DashboardTopBar.tsx`, `NotificationBell.tsx`, `SmartSetupChecklist.tsx`**: Mobile touch targets bumped to `36×36px` (`h-9 min-w-[36px] sm:h-8`) and `min-h-[32px]` text links (zero crowding at `360px`).
- **`src/app/dashboard/connect/page.tsx`**: Added `try/catch` around `createKey()` fetch.
- **`src/lib/crm/organizationHelper.ts`**: Stopped caching fallback own org under an unauthorized `${userId}:${preferredOrgId}` key.
- **`docs/phase-6-customer-experience/PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md`**: Documented Phase 5.2 DB handoff (`organization_members: 14×`, `organizations: 10×`, `entitlements_snapshot: 4×`) + additive nullable-first schema proposals for `connected_channels` and `execution_logs` (zero speculative migrations applied).

## 3. Local Verification Results (Final M26.3 Candidate)
| Check | Result |
|---|---|
| `npm run lint` (`tsc --noEmit` + design audit) | **PASS** (`0` violations / `608` UI files) |
| `npx tsx tests/phase6-m262/realtime-verification.ts` | **PASS** (**`12/12`**: `ORG-1..3`, `RT-INBOX-1..5`, `RT-LOGS-1..2`, `RT-BACKOFF-1`, `AUTH-CH-1`) |
| `npx tsx tests/test-phase6-customer-experience.ts` | **PASS** (`11/11`) |
| `npm run test:schema` | **PASS** (`4/4`: 25 tables, 17 RPCs, 120 migrations, 905 src, 195 tests) |
| `npm run test:integrity` | **PASS** (`10/10`) |
| `npm run test:security` | **PASS** (`40/40`) |
| `npm run scan:secrets` | **PASS** (`0` secrets / `2,437` files) |
| `npm run test:seo` | **PASS** (`28/28`) |
| `npm run build` + `npm run test:seo:build` | **PASS** (`324/324` static/SSG pages + dynamic + Proxy; `28/28` SEO + `1,019` src + `546` `.next/` artifacts) |
| Clean-copy PGlite + Playwright (`tests/phase6-m263/run.mjs`) | **PASS** (`14/14` API/E2E, **`lightContrastFails: 0/186`**, **`connectLight: 0/60`**, `14` API / `101` DB, `wsBackoff: 6/120s`, `0` overflow, `0` page errors, `21` WS 404, `16` unattributed browser 404s, `0` other console errors — see [`M26_3_FINAL_CANDIDATE_FREEZE.md`](./M26_3_FINAL_CANDIDATE_FREEZE.md) §3) |
| Independent `code-reviewer` | **PASS** (**`0` Critical, `0` High, `0` Medium**, `4` optional Low notes) |

## 4. Phase 5.1 Elapsed Production Observation (`t-obs0 → t-obs24` = **`CONDITIONAL`**)
- **Window:** `2026-12-23T12:15:22Z → 2026-12-24T18:40:37Z` (**`30.421 h`**), zero counter resets (`pg_stat_database.stats_reset = NULL`). Evidence: `docs/phase-5.1-resource-efficiency/evidence/t-obs24-delta.json`.
- **Scheduler Fix Verified Live:** `net.http_request_queue` **`+124` (`~97.8/day` vs `1,440/day` = `-93.2%`)**, `scheduler_dispatch_receipts` `+124 ins / +248 upd` (`1:1`), `autopilot_scheduler_state` `+228 upd` (`~7.5/hr` vs `60/hr` = `-87.5%`), `delta_xact_rollback = 0`, `delta_blks_read = 1`, `db_size_bytes = +0.56 MiB`.
- **Unresolved Temp IO (`CONDITIONAL`):** `delta_temp_files = +3,079` (`~101.2/hr`), **`delta_temp_bytes = +8.26 GiB` (`6.52 GiB/day` normalized, avg `2.88 MiB/file`)**. `pg_stat_statements` retained only `4.2 MiB` (`0.05%`); **`99.95%` is unattributed**. Also noted: `delta_wal_buffers_full = +1,423,391` (`2.3 B/full`) and `net._http_response` total `99.69 MiB` (`pg_net 0.20.0`).
- **Next Bounded Diagnostic Plan (zero cost, zero resets, zero config changes):** (1) `pg_stat_statements_info.dealloc`; (2) read-only `SHOW log_temp_files/track_utility/max/work_mem/wal_buffers/synchronous_commit`; (3) Supabase Dashboard Postgres Logs (`temporary file` filter) & Database Reports; (4) one `pg_stat_activity` count by `usename`/`application_name`; (5) optimize confirmed app query or escalate platform spills to Supabase Support.

## 5. Final Visual, Accessibility, JS Delivery & Resource Findings (M26.3)
- **Light-mode contrast (RESOLVED):** `businessOsLight` dropped **`59 → 0`** failures (`186/186` composited RGBA checks PASS); `connectLight` **`0/60`** failures.
  - *Dark-mode audit caveat:* `businessOsDark` screenshot taken `650ms` after switching from light caught cards mid-CSS transition (`87` transient contrast samples while `rgb(71, 85, 105)` faded to dark ink); fresh dark-mode captures (`390×844`, `360×740`) and M26.2 settled dark capture confirmed `0` real dark-mode contrast defects.
- **Mobile `390×844` touch targets:** Topbar icon buttons (`Search`, `Assistant`, `Notifications`, `Theme`, `Account`) and `SmartSetupChecklist` buttons upgraded to `36×36px` / `32px` min-height (`0` overflow at `360px` & `390px`). Remaining `< 24px`: `Skip to main content` (`sr-only`, exempt) + `5` inline/checkbox controls (`Open Autopilot objectives & recovery` `246×16`, `Review queue` `80×16`, `Open CRM Hub` `79×17`, `WhatsApp` `71×23`, checkbox `294×20`).
- **JS Delivery (`evidence/m26.3/m263-verification-report.json`):** `446` build chunks (`5.96 MiB`) spans ALL 324 routes; `/dashboard/**` route chunks total `211.3 KiB`. Actual route loads (`hasThreeOrWebglChunk: false` on every route): `businessOs` `42` scripts / **`441.5 KiB`** encoded (`1,496.4 KiB` decoded), `autopilot` `40` / `428.0 KiB`, `workforce` `45` / `501.3 KiB`, `connect` `46` / `506.7 KiB`. Observation for future optimization: `autopilot/page-*.js` (`74 KiB`) and `workforce/page-*.js` (`105 KiB`) appeared on sibling routes via shared chunking/navigation.
- **Initial Dashboard Waterfall:** **`20 → 14` API calls (`-30%`, `1×` every endpoint)** and **`125 → 101` fixture DB ops (`-19.2%`)** (`loadMs` `5,094 ms` cold single-run; warm `domContentLoadedMs: 40 ms`, `loadEventMs: 85 ms`).
- **Realtime Backoff:** **`6` WS reconnects in `120s`** (vs `12` before = **`-50%`**, gaps `3.7s → 4.6s → 8.0s → 12.6s → 32.2s`), **`0` HTTP API / `0` DB ops**.
- **UI Workspace Switcher:** `<select>` showed `["BrightSmile Dental Clinic", "Apex Steel Fabrication"]` and switched cleanly. (Stronger assertion on displayed currency/value noted as Low polish.)
- **Console Breakdown (un-suppressed):** `21` WS 404s (missing local `/realtime/v1/websocket`), `0` favicon errors (URL not inspected in `msg.text()`), `16` unattributed browser HTTP `404` entries (URL not logged in M26.3 JSON; server-side `get_organization_entitlements_snapshot` `404 PGRST202` is separate — see [`M26_3_FINAL_CANDIDATE_FREEZE.md`](./M26_3_FINAL_CANDIDATE_FREEZE.md) §3), **`0` JS console errors**, **`0` page errors**.

## 6. Environment, CI/CD, Rollback & M28 Hosted Verification Plan
- **Required Env Requirement (D-603):** **`NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` must remain UNSET or `false` in Production.** Preserve all existing production env vars (`CONNECT_*`, `WEB_CHAT_SESSION_SECRET`, `SCHEDULER_RETENTION_ENABLED=false`).
- **Protected CI/CD Pipeline:** `vercel.json` keeps `"regions": ["hnd1"]` and `"git": { "deploymentEnabled": { "main": false } }`. Merge to `main` (no force-push) runs `.github/workflows/vercel-deploy.yml` (checks → staged deploy → candidate verify → auto-promote → smoke).
- **Instant Rollback:** Re-promote **`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`** (`0058e54`, Tokyo `hnd1`); `0` DB schema rollback needed.
- **M28 Post-Approval Hosted Verification:** Verify live `dpl_...` & `bom1::hnd1`, hosted Supabase Realtime WebSocket delivery (`inbox_changes:${orgId}` + `execution_logs:${userId}`) on live `wss://`, authenticated multi-workspace smoke checks with synthetic accounts, `0` idle scheduler receipts, and `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` disabled (`403 FEATURE_DISABLED`).
- **Remaining External Dependencies:** Phase 5.1/5.2 temp-IO diagnosis & `pg_net >= 0.20.3` upgrade, physical mobile Safari & VoiceOver/NVDA sweep, Meta App Review, live Gemini/NVIDIA/Resend/Creem checks, and distributed WAF/edge rate limiting before unrestricted public launch.

## 7. Honest Weighted Score: **`9.5 / 10`** (`M26_3_FINAL_LOCAL_RC_STOPPED_AT_M27`)
*(Strictly below `9.7/10` until Phase 5.1/5.2 temp IO closes and M28 hosted/Realtime/external provider checks pass.)*
