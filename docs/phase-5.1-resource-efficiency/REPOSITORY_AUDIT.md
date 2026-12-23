# Repository Audit — Resource & Hot-Path Inventory

Read-only audit of `C:\Web Apps\starx-flow` at commit `7c94e0a` (`feat/starx-connect-v1` HEAD, code identical to live `main` `5b620fc`).

## 1. Scheduler & Background Execution Files

| File | Verified Findings | Risk / Waste |
|---|---|---|
| `supabase/migrations/010_production_pg_cron_scheduler.sql` | Enables `pg_cron`, `pg_net`, `supabase_vault`; schedules `starx-receptionist-worker` at `* * * * *`; hardens `net` schema grants; defines `get_starx_cron_diagnostics()` (L180–259). No `cron.job_run_details` retention job exists. | 1,440 idle ticks/day; `pg_net 0.20.0` bloat; no retention pruning. |
| `supabase/migrations/20261219050000_scheduler_dispatch_receipts.sql` | Overrides `invoke_starx_receptionist_worker()` (L58–73) to commit a row in `scheduler_dispatch_receipts` per tick; adds `select_sxie_background_workspaces()` (L46–51) using `ORDER BY id OFFSET (slot % count(*))`. | Unconditional DB insert + update per minute even with 0 due work; `count(*)` + offset scan every minute. |
| `supabase/migrations/20261209040000_security_relocate_supported_extensions.sql` | Notes `pg_net` v`0.20.0` is non-relocatable (`extrelocatable = false`). | Confirms `pg_net 0.20.0` intentionally retained with compensating `net` ACLs. |
| `.github/workflows/cron-process-jobs.yml` | Runs `cron: '*/5 * * * *'` with Node 24 hybrid Ed25519 + ML-DSA-65 signer (`scripts/sign-cron-request.mjs`). | Only `4` completed receipts in last 24h (GHA schedule throttling); overlaps with `pg_cron` and Vercel cron. |
| `vercel.json` | Declares `crons: [{ path: "/api/cron/process-jobs", schedule: "0 8 * * *" }]` and `git.deploymentEnabled.main: false`. | Redundant 3rd trigger for same endpoint. |
| `src/app/api/cron/process-jobs/route.ts` | L368–400 runs ALL 9 subsystems in parallel on every tick via `Promise.allSettled` regardless of due work; L424 returns full nested JSON (~`854 bytes`) stored in `net._http_response`. | Unconditional fan-out + large HTTP response stored in bloated `net._http_response`. |
| `src/lib/jobs/jobBatchProcessor.ts` | L76 calls `claim_receptionist_jobs`; L28–33 calls `purge_expired_intake_submissions(p_limit: 100)` every single minute (`29,853` calls / `587.7 s` DB CPU!). | Retention cleanup does NOT need 1-minute cadence. |
| `src/lib/jobs/receptionistJobScheduler.ts` | Lease-fenced job claiming/execution (`claim_receptionist_jobs`, `release_unstarted_receptionist_jobs`, `complete_receptionist_job`). | Clean fencing; optimize idle caller frequency, never weaken lease semantics. |
| `src/lib/sxie/events/sxieWorker.ts` | L45 calls `select_sxie_background_workspaces`; L56–62 runs 3 RPCs per org (`sxie_sweep_action_receipts`, `sxie_reconcile_governed_message_receipts`, `sxie_reconcile_governed_booking_receipts`); L67 claims events; L150–195 executes **8 `count: 'exact', head: true` queries + `listOpenConflicts`** per scanned org; L197 calls `evaluateSnapshot`. | Massive per-minute fan-out (`468,596` reconcile/sweep RPC calls, `154,206` claim calls) on mostly idle orgs. |
| `src/lib/sxie/intelligence/proactiveInsightsEngine.ts` | L236 sets `existing.lastDetectedAt = now`; L290 unconditionally upserts **all** insight rows on `(organization_id, dedupe_key)` every tick. | `38,756` updates on `12` live rows (`17.29 MiB` WAL = `9.65%` of total!). |
| `src/lib/autopilot/proactiveEngine.ts` | L786 reads `autopilot_scheduler_state`; L819–830 acquires lease (`UPDATE` #1); L864 runs `runPlatformProactiveScan()`; L869 scans up to 500 `autopilot_policies`; L917–933 releases lease & updates counters (`UPDATE` #2). | `5,112` updates on **1 row** (`0.95 MiB` WAL) even with 0 Level-5 orgs! |
| `src/lib/command/cmsResolver.ts` | L83–98 queries `cms_publication_schedules` every minute for due/expiring slots. | Very low row count, fine to cadence-gate to 5–15 min or DB-flag gate. |
| `src/lib/crypto/keyRegistry.ts` | L932–943 runs `purge_old_service_key_audit_logs` & `purge_expired_service_signing_keys` every minute (`18,652` calls each = `227.7 s` DB CPU!). | Daily/hourly retention job running 1,440×/day! |
| `src/lib/meta/catalogService.ts` | L1273 `syncDueCatalogs` scans `meta_catalogs` (3 rows, `28,559` seq scans) every minute. | Cadence-gate to 5–15 min or DB due-check. |

## 2. StarX Connect V1 Hot Path (Sequential Round Trips)

| File | Verified Sequential Queries per Request |
|---|---|
| `src/app/api/mcp/route.ts:85` / `src/app/api/developer/v1/[...slug]/route.ts:108` | **RT #1:** `getConnectGateState()` reads `feature_flags`. |
| `src/lib/connect/oauthServer.ts:804–816` | **RT #2:** `connect_oauth_tokens` lookup → **RT #3 (parallel):** `connect_oauth_grants` + `connect_oauth_clients`. |
| `src/lib/connect/authContext.ts:107–112` (or `144–149`) | **RT #4:** `organization_members` role lookup. |
| `src/lib/connect/authContext.ts:177–180` | **RT #5 (parallel):** `organizations` + `loadOrganizationEntitlements()` (`enforceEntitlement.ts:88` `organizations.settings` → L147–177 4 parallel table reads = **2 sequential sub-RTs!**). |
| `src/lib/connect/authContext.ts:189` | **RT #7:** `admitConnectRateLimit` atomic RPC. |
| `src/app/docs/connect/page.tsx:49` | Stale availability banner still claims `/api/mcp` stays `503` (carry-forward cleanup). |

## 3. Client Polling & Realtime Subscriptions

| File | Verified Behavior | Gap |
|---|---|---|
| `src/store/dashboardStore.ts:496–519` | `postgres_changes` channel `inbox_changes` subscribes to **unfiltered** `*` on `public.messages` and `public.conversations` calling `fetchInboxData()` immediately; `setInterval` polls every `6,000 ms` (already checks `document.visibilityState === 'visible' && get().activeSection === 'conversations'`). | No `organization_id=eq.<id>` filter on Realtime; no debounce/coalescing; `6s` polling duplicates active Realtime and lacks backoff. |
| `src/components/dashboard/ConversationThread.tsx:220–249` | `setInterval(pingPresence, 20000)` hits `POST /api/conversations/:id/presence`. | **No** `document.visibilityState` / `document.hidden` check — pings continuously in background tabs! |
| `src/components/chat/WebChatWidget.tsx:79–114` | Polls `/api/chat` every `15,000 ms` when `isOpen && guestToken && !isLoading`; already checks `document.hidden \|\| inFlight`. | Acceptable base guard; consider adaptive backoff when idle/no replies. |
| `src/app/widget.js/route.ts:45–70` | Polls `/api/chat` every `15,000 ms`; already checks `!guestToken \|\| panel.hidden \|\| document.hidden \|\| checkingReplies \|\| send.disabled`. | Good guard; consider adaptive backoff on quiet threads. |
| `src/components/dashboard/KPIGrid.tsx:42` | `window.setInterval` animates local UI counter easing only. | **Non-DB** (no network/DB load). Documented to prevent false-positive edits. |

## 4. Protected Dirty / Untracked Owner Files (Do Not Touch)
`.idea/`, `docs/audit/`, `docs/development/COMMERCIAL-CHECKOUT-VERIFICATION.md`, `docs/final-completion-audit/`, `docs/investor-due-diligence/`, `docs/release/starx-flow-1.0/*`, `next-env.d.ts`.
