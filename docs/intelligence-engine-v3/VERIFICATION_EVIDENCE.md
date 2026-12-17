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
