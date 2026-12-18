# Risk Register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Canonicalizing articles (`a-consultation` -> `consultation`) in `factExtractor.ts` breaks Wave-1 Rust parity | High | High | Mirror exact normalization in `crates/sxie-wave1/src/knowledge.rs`, update compiled `.sxie-native/starx-sxie-wave1.linux-x64-gnu.node` / native target, and verify `test-sxie-native-parity.ts` (`316+` cases) |
| R2 | Direct production forward migration fails or locks busy tables | Low | Critical | Replay complete migration chain on local PG `17.12-4` and PGlite (`test-migration-replay.mjs`) before hosted push; keep SQL additive (`CREATE OR REPLACE FUNCTION` + scoped `UPDATE`) |
| R3 | Live Gemini / NVIDIA free-tier RPM/TPM throttling during evaluation | Medium | Medium | Pace requests sequentially with explicit retry/backoff logging; never pay for tiers; record exact observed provider responses & timings |
| R4 | Hosted Supabase schema cache (`PostgREST`) or Vercel cold start lag after deploy | Low | Medium | Trigger bounded warm health check & explicit reload/validation in Phase 15 synthetic E2E |
| R5 | Modifying `execution-state.json` or `docs/audit/` conflicts with protected baseline rule | Low | High | Leave `docs/audit/` completely untouched; only append `docs/development/execution-state.json` after verified deploy |
| R6 | Synthetic production tests pollute or delete non-test workspace data | Low | Critical | Strictly scope synthetic fixtures by dedicated isolated org ID / email prefix and clean up ephemeral synthetic rows after capturing receipts |
