# StarX Intelligence Engine 3.0 — Verification Evidence Log

## Phase 1 Consolidated Build, Billing, Security & Quality Gates (Observed on `integration/sxie-v3-wave1`)
- `npx tsx tests/test-billing-entitlements.ts`: **27 PASSED, 0 FAILED**
- `npx tsx tests/commercial-architecture.test.mjs`: **12 passed, 0 failed** (`$19` Single Platform + channel lock, `$29/$59/$99`, annual 2-months-free savings, 7-day trial -> `read_only`, Meta Reviewer guard, 55 packs + 27 recurring add-ons)
- `npx tsx tests/test-creem-webhooks-and-lifecycle.ts`: **PASS** (`422` currency mismatch guard, Polar retirement, upgrades, cancel, refund, replay, stale guard)
- `npx tsx tests/test-creem-compliance.ts`: **25/25 PASSED (0 FAILED)**
- `npx tsx tests/test-workspace-ai-admission.ts` & `tests/test-durable-usage-events.ts`: **PASS**
- `npm run lint`: **PASS** (`tsc --noEmit` + `471` UI files audited, `0` violations)
- `npm run test:security`: **40 passed, 0 failed**
- `npm run test:integrity`: **10 passed, 0 failed**
- `npm run build`: **PASS** (`Compiled successfully in 24.4s`, `224/224` static pages + dynamic routes)
- `npm run test:seo:build`: **28 PASSED, 0 FAILED** (`826` source + `406` `.next/` artifacts)
- `npm run scan:secrets`: **PASS** (`1662` files checked, `0` unredacted secrets)

## Phase 2 & Phase 3 Database Correctness, Search Fix & Reference Verification
- Read-only hosted check (`supabase migration list --linked`, `supabase inspect db table-stats --linked`, `supabase inspect db index-stats --linked`): **82** local files reconciled (`45` baseline/consolidated + `6` Dec 2–3 reconciled + `23` exact matching + `8` unapplied SXIE), `116` hosted tables, `381` hosted indexes; only the `10` new SXIE tables are absent remotely.
- `node tests/test-migration-replay.mjs`: **PASS (`82` migrations including `20261217030000_sxie_v3_search_accuracy_fix.sql`)**
- `npx tsx tests/test-sxie-retrieval-correctness.ts`: **PASS (`9/9` accuracy, ACL, conflict, Devanagari/Unicode & multi-org scenarios)**
- `npx tsx tests/test-sxie-performance-bench.ts`: **PASS** (`9,600` chunks, `0` errors: `staffSearch p50: 2.684 ms / p95: 6.849 ms`, `customerGroundedSearch p50: 2.543 ms / p95: 8.382 ms`, `coldStartMs: 9.554 / 9.356 ms`)
- `npx tsx tests/test-sxie-concurrency.ts`: **PASS**
- `npx tsx tests/test-sxie-crash-recovery.ts`: **PASS** (`OS exit 42` disk recovery)
- `npx tsx tests/test-sxie-migration-pglite.ts`: **PASS**
- `npx tsx tests/test-sxie-behavioral-reference.ts`: **PASS** (10-category fixtures + immutable `contextAssembler2` `governingHeader` fix)
- `npx tsx tests/evals/sxie-eval-suite.ts`: **PASS** (`8/8` industries, `269` avg tokens)
- `npx tsx tests/test-sxie-v2-e2e.ts`: **PASS** (12 adversarial paths)

## Authorized verification from checkpoint `8fd0457`

| Area | Fresh verification result |
|---|---|
| Integrated web build | `npm ci`, `npm run build`, `npm run lint`, `npm run test:seo`, and `npm run test:seo:build` passed. Build ID `yp9Vo7kiWeD-0ntdywpjP`, 225 entries, 28 SEO cases |
| RBAC, data integrity and privacy | RBAC 40/40, integrity 10/10, database security 10/10, hybrid authentication 20/20, customer erasure and workspace privacy export fixtures passed |
| Commerce | Billing entitlements 27/27, commercial architecture 12/12, Creem compliance 25/25, Creem webhook lifecycle, workspace AI admission and durable usage events passed |
| Runtime and persistence | Mobile API 10/10, SXIE E2E 12 paths, eval 8/8, frozen reference, PGlite migration and concurrency, crash recovery, workspace analytics and durable fleet passed |
| Standalone PostgreSQL | Three distinct TCP backends, 82 migrations, 9/9 retrieval, and two independent registry processes produced one durable action reservation and one synthetic dispatch |
| Windows and Linux native | 46/46 direct differential comparisons per OS. Runtime wrapper verified fallback, shadow equality and workspace denial. Assembled Next.js production HTTP artifact loaded each platform's release addon and passed equality checks in TypeScript, Rust and shadow modes |
| Chromium | The production build rendered the homepage, redirected the anonymous dashboard request to login, accepted the authorized compute request and rejected the sibling workspace |
| Android shared KMP | Gradle wrapper with JDK 17 ran 16 tasks with `--rerun-tasks`. 11 tests passed, zero skipped. iOS/Xcode was unavailable |
| Retrieval and native performance | Both measured gates remain open. See the [engineering report](FINAL_ENGINEERING_REPORT.md) for timings and limitations |

The verification used synthetic fixtures and a preload that prevents Next.js and its child processes from reading local owner environment files. The local Supabase adapters and PostgreSQL fixture were bound to loopback.
