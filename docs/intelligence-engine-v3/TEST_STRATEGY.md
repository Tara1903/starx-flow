# StarX Intelligence Engine 3.0 — Verification & Test Strategy

1. **Integrated Build & Static Gates:** `npm run build` (`--webpack`, 223+ routes), `npm run lint` (`tsc --noEmit` + design consistency audit), `npm run scan:secrets`.
2. **SEO, Security, Privacy, Integrity & PQC Gates:** `npm run test:seo:build`, `npm run test:security`, `npm run test:integrity`, `tests/test-database-security-remediation.ts`, `tests/test-customer-erasure-retry.mjs`, `tests/test-workspace-privacy-export.mjs`, `tests/test-post-quantum-hybrid-auth.ts`.
3. **Commercial Billing & Entitlements Suite (Phase 1 Fix + Verification):**
   - `tests/test-billing-entitlements.ts`, `tests/commercial-architecture.test.mjs`, `tests/test-creem-webhooks-and-lifecycle.ts`, `tests/test-creem-compliance.ts`, `tests/test-workspace-ai-admission.ts`, `tests/test-durable-usage-events.ts`.
4. **PostgreSQL Reconciliation & Retrieval Correctness (Phase 2):**
   - Read-only `supabase migration list --linked` ledger reconciliation across all `81` local migrations.
   - `node tests/test-migration-replay.mjs`, `tests/test-sxie-concurrency.ts`, `tests/test-sxie-crash-recovery.ts`.
   - Dedicated `> 160`-match retrieval correctness suite (newly inserted tail doc, broad terms, rare facts, conflicting pricing, staff-only, archived/draft, multilingual, customer-specific, multi-org overlapping content) + independent PostgreSQL server check where authorized.
5. **Behavioral Reference & Rust Differential Parity (Phases 3, 4, 8–11):**
   - Expanded synthetic golden fixture runner (`normal`, `boundary`, `invalid`, `conflicting`, `missing`, `adversarial`, `Unicode`, `empty`, `large`, `concurrent`).
   - `tests/evals/sxie-eval-suite.ts` (8 industries × 14 behavioral axes).
   - Once authorized & built: `cargo test`, `cargo clippy -- -D warnings`, `cargo fmt --check`, differential TS-vs-Rust parity runner, N-API/WASM benchmarks, Chromium live browser verification (`/` + `/dashboard` + auth/UI interactions), and Android KMP Gradle unit tests.
