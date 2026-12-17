# StarX Intelligence Engine 3.0 — Database Reconciliation & Retrieval Correctness Report

## 1. Hosted Supabase vs Local Migration Reconciliation (`iotuxpcqewdzvqzncpad`)
- **Inspected via Read-Only CLI Only:** `supabase migration list --linked`, `supabase inspect db table-stats --linked`, `supabase inspect db index-stats --linked`. Zero hosted mutations, resets, repairs, or pushes executed.
- **Reconciliation Totals:** `82` local SQL files vs `34` hosted ledger rows (`23` exact matching versions, `11` remote-only consolidated/Mail batches), `116` hosted tables, `381` hosted indexes.
- **Exact Classification Across All 82 Local Migrations ([MIGRATION_INVENTORY.md](file:///c:/Web%20Apps/starx-flow/docs/intelligence-engine-v3/MIGRATION_INVENTORY.md)):**
  - `REPRESENTED_BY_BASELINE_CONSOLIDATED`: **45** (`001`..`20261202100000` minus `20261202100000`) — all local `public.*` tables confirmed present on hosted.
  - `LOCAL_HISTORICAL_RECONCILED_BY_DEC03_BATCH`: **6** (`20261202110000`, `20261203045203`, `090000`, `120000`, `200000`, `210000`) — created tables confirmed present remotely.
  - `APPLIED_MATCHING_VERSION`: **23** (`20261202100000`, `20261202202000`, `224500`, `20261203160000`–`190000`, `20261206100000`–`20261210020000`).
  - `UNAPPLIED_GENUINELY_REQUIRED_SXIE`: **8** (`20261211010000`..`20261217030000`). Only the 10 SXIE tables (`kg_entities`, `kg_edges`, `sxie_memories`, `workspace_knowledge_conflicts`, `sxie_execution_plans`, `sxie_action_executions`, `workspace_event_outbox`, `workspace_insights`, `learning_proposals`, `sync_change_log`) are absent from hosted `table-stats`.
  - **Hosted-Only Companion Tables (12):** `device_tokens` and 11 `mail_*` tables created by the remote-only `20261111` / `20261202` / `20261203` batches.

## 2. Critical Defect Found & Fixed in Search Optimization (`20261217020000` -> `20261217030000`)
- **Defect Proved:** Testing >160 matching documents in PGlite proved `20261217020000`'s un-ordered `LIMIT 160` CTE truncated authoritative tail documents (`Authoritative Refund & Cancellation Policy`, rank `0.4`) and returned low-density filler docs (`rank: 0.1`). Additionally, `[[:alnum:]]{2,}` split Devanagari combining marks (`सफ़ाई` -> `['सफ', 'ाई']`).
- **Additive Fix Applied ([20261217030000_sxie_v3_search_accuracy_fix.sql](file:///c:/Web%20Apps/starx-flow/supabase/migrations/20261217030000_sxie_v3_search_accuracy_fix.sql)):** Removed `LIMIT 160` candidate truncation, replaced regex tokenization with Postgres native `plainto_tsquery('simple', ...)`, replaced `ts_rank_cd` with fast `ts_rank(c.tsv, ...)` across 100% of matching org chunks, and precomputed `conflict_doc_ids UUID[]` once per customer search call.
- **Verified Results:**
  - `node tests/test-migration-replay.mjs`: **PASS (`82` migrations)**
  - `npx tsx tests/test-sxie-retrieval-correctness.ts`: **PASS (`9/9` scenarios: >160 tail docs, broad terms, rare facts, open pricing conflicts, staff-only ACL, draft/archived/superseded exclusion, German/Indic Devanagari/Japanese multilingual, multi-org isolation)**
  - `npx tsx tests/test-sxie-performance-bench.ts` (`9,600` chunks): **PASS** (`staffSearch` `p50: 2.684 ms / p95: 6.849 ms`, `customerGroundedSearch` `p50: 2.543 ms / p95: 8.382 ms`, `coldStartMs: 9.554 / 9.356 ms`, `0` errors)
  - `npx tsx tests/test-sxie-concurrency.ts` & `npx tsx tests/test-sxie-crash-recovery.ts`: **PASS**

## 3. Standalone Independent PostgreSQL Environment Investigation
- `psql`, `postgres`, `pg_ctl`, `initdb`, and `docker` are **MISSING** locally (`UNVERIFIED` for independent TCP multi-connection lock scheduling).
- **Available Zero-Cost Option Investigated:** User-space Scoop package `postgresql 18.6-5` (`main` bucket, PostgreSQL License, non-elevated `pg_ctl`, ~300 MB disk, ₹0 cost). Deferred pending owner authorization.
