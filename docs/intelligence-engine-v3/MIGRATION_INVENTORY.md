# StarX Intelligence Engine 3.0 — Migration & Module Inventory

## 1. Local SQL Migrations (`81` Total) vs Hosted Supabase (`34` Ledger Entries)
- **001–013 & `20261122*`–`20261203*` (`50` files):** Historical/pre-baseline local migrations represented remotely by consolidated Dec 2–3 hosted schema batches (`34` total entries observed on `iotuxpcqewdzvqzncpad`). Full row-by-row object/policy/ledger classification will be completed in **Phase 2**.
- **`20261206100000`–`20261210020000` (`17` files):** Applied with 1:1 matching hosted timestamps (commercial architecture v1, sales ops, onboarding trial, industry intelligence, 6 security remediation migrations, 2 PQC hybrid auth migrations) — plus note exact object check in Phase 2 (`supabase migration list` / read-only dump comparison).
- **`20261211010000`–`20261217020000` (`7` SXIE 2.0 files):** Unapplied on hosted `iotuxpcqewdzvqzncpad`; verified locally across `81` migrations in PGlite. **Must inspect `20261217020000` (`LIMIT 160` search bounding) for silent truncation in Phase 2 before freeze.**

## 2. TypeScript -> Rust Migration Inventory
| Wave | Module Path | Status Today | Planned Role |
|---|---|---|---|
| **Wave 1** | `src/lib/sxie/knowledge/factExtractor.ts` | Reference TS stabilized (`ce16332`) | Port to `crates/starx-knowledge-engine` |
| **Wave 1** | `src/lib/sxie/context/contextAssembler2.ts` | Reference TS stabilized | Port pure bundle builder to `crates/starx-context-engine` |
| **Wave 1** | `src/lib/sxie/cognitive/cognitiveEngine.ts` | Reference TS stabilized | Port to `crates/starx-cognitive-engine` |
| **Wave 1** | `src/lib/sxie/runtime/decisionEngine.ts` | Reference TS stabilized | Port to `crates/starx-decision-engine` |
| **Wave 1** | `src/lib/sxie/intelligence/predictiveEngine.ts` | Reference TS stabilized | Port to `crates/starx-predictive-engine` |
| **Retained (Wave 2+)** | `hybridRetrievalEngine.ts`, `knowledgeGraphService.ts`, `conflictDetector.ts`, `memoryEngine.ts`, `actionRegistry.ts`, `planningEngine.ts`, `proactiveInsightsEngine.ts`, `learningEngine.ts`, `eventOutbox.ts`, `sxieWorker.ts` | Reference TS + Postgres RPCs | Evaluate after Wave-1 parity/perf |
| **Permanently TS** | Next.js SSR UI, `serverAuth.ts`, Creem webhooks, Resend/Meta callbacks, PQC cron routes | Production TS | Do not port unnecessarily |
