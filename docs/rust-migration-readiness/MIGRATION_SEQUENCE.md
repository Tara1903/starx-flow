# Incremental Rust Migration Sequence (Grounded in Actual Dependencies)

PostgreSQL PL/pgSQL RPCs (`public.sxie_*`, `private.auth_user_org_ids()`, RLS, FTS `tsv` GIN indexes) remain the authoritative transactional persistence layer — **do NOT rewrite DB atomicity in Rust just to inflate LoC percentage**.

## Ordered Extraction Plan
1. **Wave 1 — Zero-I/O Pure Computation (Immediate Safe Target via `wasm` or `napi-rs`):**
   - `factExtractor.ts` (`extractStructuredFacts`, `computeContentHash`, `isSensitiveInternalContent`)
   - `cognitiveEngine.ts` (`assessRequest` classifier & prompt-injection detector)
   - `decisionEngine.ts` (`decide` policy table)
   - `contextAssembler2.ts` (`buildBudgetedContext` token budgeting & trust tags)
   - `predictiveEngine.ts` (`forecastTimeSeries`, `forecastUtilization`)
2. **Wave 2 — Graph, Conflict & Memory Pure Rules:**
   - `knowledgeGraphService.ts` BFS traversal & entity merging rules
   - `conflictDetector.ts` normalization/comparison logic
   - `memoryEngine.ts` retention/injection sanitization & scoring
3. **Wave 3 — Action & Plan State Machines:**
   - `actionRegistry.ts` Zod/Serde validation + digest idempotency rules + `planningEngine.ts` step DAG checkpoints (backing writes still stored via Postgres)
4. **Wave 4 — Provider & Worker Execution Adapters (Conditional on `vercel_runtime` / `napi-rs` validation):**
   - `modelGateway.ts` circuit breaker + HTTP `reqwest` adapters (`gemini-3.8-flash`, `nvidia/nemotron-3.5-bolt-e4b`)
   - `eventOutbox.ts` & `sxieWorker.ts` (`sqlx` caller over existing Postgres `sxie_claim_events` / `sxie_settle_event`)
5. **Retain in TypeScript / Next.js Indefinitely Unless Full Server Rewrite Authorized:**
   - Next.js App Router React UI & SSR routes, `serverAuth.ts` cookie SSR, Creem billing webhooks, Resend/Meta OAuth callbacks, PQC Stage C cron routes (`tests/test-post-quantum-hybrid-auth.ts`).
