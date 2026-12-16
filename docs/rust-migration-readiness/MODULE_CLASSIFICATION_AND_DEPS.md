# Dependency Inventory & Migration Unit Classification

## 1. Core Backend Dependencies & Port Coupling
| Dependency | Purpose in TS Backend | Migration Coupling | Notes |
|---|---|---|---|
| `@supabase/supabase-js` (`^2.118.0`) / `@supabase/ssr` | Auth JWT verification, Storage, RPC & table queries | High (transport/DB client) | Rust port calls PostgreSQL directly via `sqlx` (for RLS/RPCs) + verifies Supabase JWTs via JWKS/HMAC + REST Storage API where needed |
| `zod` (`4.6.7`) | Strict request/schema validation (`strictObject`) | Pure structural validation | Port directly to Rust `serde(deny_unknown_fields)` + `validator` |
| Node `crypto` / isomorphic SHA-256 | PQC ML-DSA-65 / ML-KEM-768 / Ed25519 / HMAC / SHA-256 digests | Crypto primitive boundary | Preserve FIPS 203/204/RFC 8032 byte-exact envelopes (`starx-hybrid-sig-v1`) |
| `gemini-3.8-flash` / `gemini-embedding-001` & `nvidia/nemotron-3.5-bolt-e4b` | Structured reasoning, tool calling, 768-dim vectors | HTTP REST JSON | Identical JSON wire payloads over Rust `reqwest`; preserve model IDs |
| `@electric-sql/pglite` (`0.5.14`, dev) | Local Postgres 17 migration & RPC test engine | Test harness only | Keep PGlite / containerized Postgres 17 as cross-language verification oracle |

## 2. Module Classification for Incremental Migration
1. **Tier 1 (Pure Computational — Ideal First Rust Crate):** `cognitiveEngine.ts`, `decisionEngine.ts`, `factExtractor.ts`, `contextAssembler2.ts`, `predictiveEngine.ts`
2. **Tier 2 (Stateful Intelligence & Graph Engines):** `hybridRetrievalEngine.ts`, `knowledgeGraphService.ts`, `conflictDetector.ts`, `memoryEngine.ts`, `planningEngine.ts`, `actionRegistry.ts`, `proactiveInsightsEngine.ts`, `learningEngine.ts`
3. **Tier 3 (Background Outbox Workers):** `eventOutbox.ts`, `publicationWorker.ts`, `sxieWorker.ts`, `jobBatchProcessor.ts`
4. **Tier 4 (Provider Adapters & External IO):** `modelGateway.ts`, `provider.ts`, `websiteExtractor.ts`, `documentParser.ts`, Creem/Resend/Meta/Google Calendar adapters
5. **Tier 5 (Transport & Next.js Framework Shell):** `src/app/api/*`, `src/lib/auth/serverAuth.ts`, `apiContract.ts`
