# Verification Evidence Log

## Phase 0 Baseline Verification (on `cfac2059efc1db6e0052ca272bb5e06902153918` in `C:\Web Apps\starx-flow-sxie`)
- `npm ci`: **PASS** (`added 107 packages`, `0 vulnerabilities`)
- `npm run scan:secrets`: **PASS** (`1535` files)
- `npm run lint`: **PASS** (`tsc --noEmit` + `456` UI files audited, `0` violations)
- `npx tsx tests/test-ai-intelligence-v2.ts`: **PASS** (`7/7`)
- `npx tsx tests/test-product-intelligence-upgrade.ts`: **PASS** (`13/13`)
- `npx tsx tests/test-fleet-durable-db.ts`: **PASS** (enqueue, claims, pause/resume, live lease fencing, controls)
- `npx tsx tests/test-job-batch-recovery.ts`: **PASS** (`{"firstProcessed":1,"waitingForLease":0,"secondProcessed":5}`)
- Earlier in-memory baseline recorded approximate prompt tokens 2,610, RAG p50/p95 0.393/0.937 ms and context p50/p95 5.983/8.745 ms. Its script was absent from the worktree at this checkpoint. Reproducibility is UNVERIFIED.

## Local increment

| Check | Result |
|---|---|
| npm ci | PASS. 107 packages installed and zero reported vulnerabilities. |
| npm run lint | PASS. TypeScript and 457 UI source files checked. |
| npm run build and npm run test:seo:build | PASS. 216 static pages generated. SEO checks 28 of 28. Source audit covered 797 files and build audit covered 393 compiled artifacts. |
| npm run test:integrity | PASS. 10 of 10. |
| npm run test:security | PASS. 40 of 40. |
| npm run scan:secrets | PASS. 1,572 files scanned with a temporary Git index that included the new files. |
| Full PGlite replay | PASS. 77 migration files applied with Auth and cron shims. |
| Focused SXIE replay | PASS. Three migrations applied twice over synthetic legacy documents. Tested permissions for anon and authenticated roles, separate workspaces, current membership, draft exclusion, mismatched legacy chunk metadata, rollback, idempotency, retry backoff and stale/expired leases. An in-process HTTP fixture passed route requests through the actual local SQL. |
| AI and product regression | PASS. 8 of 8 AI checks, including a profile reuse regression, and 13 of 13 product checks. |
| Analytics and existing queue regression | PASS. Workspace analytics, fleet database controls and batch recovery. Email failure in the recovery suite used the unavailable fixture provider. |
| Built HTTP smoke test | PASS. The production-mode Next.js server exercised 401, 403 and 200 responses for the new staff route against a loopback Auth and Data API fixture. |
| Android shared module | PASS. Gradle 8.9 and JDK 17 ran :shared:testDebugUnitTest offline. All 11 tests passed across existing mobile API, session/sync and Firebase fixtures. Device and iOS execution remain unverified. |
| Mobile backend regressions | PASS. Dashboard currency grouping and all four notification privacy checks. |

The test environment used loopback fixtures and no production credentials. Local web build FEarvYo_mMD72QM_emPgu ran on Node 26.4. The Vercel project reports Node 24.x and remains unverified for this build. Local fixture tests do not measure deployed latency or multi-connection concurrency.

## Local SQL timing

Run node node_modules/tsx/dist/cli.mjs tests/test-sxie-migration-pglite.ts --benchmark --explain in the sanitized fixture environment. This executes the existing FTS RPC and the new staff RPC, 50 measured calls each after ten warmup calls, with alternating order and five queries over 9,600 synthetic chunks. Both query limits were five.

| Search | p50 | p95 |
|---|---:|---:|
| Existing FTS | 20.870 ms | 79.100 ms |
| Workspace lookup with membership and source filtering | 12.429 ms | 54.394 ms |

Before the query change, repeated comparisons found the workspace query took 51–60 ms median. EXPLAIN showed matching and ranking under a nested-loop join that carried the constructed search query. The revised function builds the tsquery once before scanning. A broad-match explain still chose a sequential scan and took 104 ms in the final fixture. Query selectivity, hosted database load and service round trips need measurement before accepting a performance gate.

## Publication, outbox and graph continuation

| Check | Result |
|---|---|
| npm ci | PASS after an esbuild file lock cleared. 107 packages installed, zero reported vulnerabilities. |
| Full local migration replay | PASS. 79 files over PGlite with Auth and cron compatibility shims. |
| Targeted database and API suite | PASS. Five SXIE migrations replayed twice alongside seeded legacy documents. Tested current membership and admin authorization, rollback when chunk insertion or event enqueue fails, draft exclusion, idempotency, cross-workspace references, replacement, deletion, leased work, audited replay, and graph evidence/conflict eligibility. |
| Workspace upload through local API handler | PASS. Authenticated draft creation and publication ran through a loopback Auth/Data API fixture backed by the executed database functions. Tested staff-only sources and extracted hours evidence. |
| Existing regressions | PASS. AI 8/8, product intelligence 13/13, integrity 10/10, security 40/40, workspace analytics and job batch recovery. |
| Secret scan | PASS. 1,577 files scanned with a disposable index including the untracked increment. |
| Production build | PASS. Build tvL6yZjmhPglz1kKElhEP compiled, passed TypeScript and generated 217 static pages. |
| Standalone lint | PASS after the build. TypeScript and all design checks passed across 458 UI source files. |
| Compiled SEO and brand audit | PASS. 28 SEO rules, 800 source files and 394 compiled artifacts. |
| Chromium | PASS. The production build displayed the draft and staff-only controls, sent a UUID request ID, published a selected replacement, and displayed version 2 and the archived predecessor. API responses in this browser check used local fixtures. |

The first lint attempt overlapped with Next.js regenerating .next/types and was inconclusive. The serial rerun passed. These tests use one PGlite connection. Independent worker contention and hosted behavior remain unverified.
