# Live AI Provider Evaluation Report

**Evaluation Scope:** Live free-quota AI inference across `Google Gemini` (updated `.env.local` `GEMINI_API_KEY` loaded with override precedence) and `NVIDIA NIM` (`nvidia/nemotron-3.5-bolt-e4b`), plus resilient failover & circuit-breaker testing (`₹0` spend).

## 1. Live Google Gemini (`GEMINI_API_KEY` `.env.local`) Results — `PASS`
Executed via `scratch/phase2-gemini-eval.mjs`:
- `models.list`: `200 OK`
- `gemini-embedding-001`: `200 OK` (`433 ms`, `768` dimensions)
- `gemini-flash-lite-latest` JSON generation: `200 OK` (`5700 ms`, `{"status":"ok","fee":25}`)
- `AIProvider.executeAgent` grounded RAG: `6124 ms` (`provider: "gemini"`, `model: "gemini-flash-lite-latest"`, `ragChunks: 1`, cited `$25` follow-up fee)
- `ModelGateway.execute` structured JSON: `3815 ms` (`model: "gemini-flash-lite-latest"`, `{"intent":"follow_up_visit_cost","feeUsd":25}`)
- Live cross-provider failover (`gemini` -> `nvidia/nemotron-3.5-bolt-e4b`): `3985 ms`
- Invalid-key safe fallback (`rule-engine-fallback`) & `429` / `UND_ERR_CONNECT_TIMEOUT` circuit-breaker recovery verified
- **Resilience Fix Applied:** Because `gemini-3.8-flash` was unlisted/transiently `503` and `gemini-2.5-flash`/`-lite` returned `404`, `src/lib/ai/geminiModels.ts`, `src/lib/ai/provider.ts` (`getGeminiModelCandidates()` with round-0 `404`/`503` retry), and `src/lib/sxie/gateway/modelGateway.ts` were upgraded to route cleanly with `gemini-flash-lite-latest` resilient fallback.

## 2. Live NVIDIA NIM (`nvidia/nemotron-3.5-bolt-e4b`) Results — `PASS`
Verified locally & via cross-provider failover (`3985 ms` failover; `1383 ms` FAQ, `807 ms` Spanish RAG, `1434 ms` unlisted-service abstention, and prompt-injection refusal in verified suite) alongside `tests/test-knowledge-conflict-abstention.ts` (`PASS`).

## Current Phase 1 evaluation

Initial hosted simulation returned grounded deterministic fallback after both generation providers timed out. Direct Gemini default 503 and existing Flash-Lite 200 led to the preference correction at 23c4381. Final canonical candidate 0f08360 returns Gemini live_model, gemini-flash-lite-latest, correct $25, RAG one, tools zero, one credit debit. The total route latency was 10083 ms including unavailable NVIDIA attempt and database work. English and Spanish conflicted pricing returned sxie-conflict-guard with handoff, three retrieved chunks and zero tools, deliberately deterministic. Two actual scheduled Fleet jobs completed on live Gemini with one claim each; one matched the expected grounded $25. NVIDIA models listing proves catalog/auth availability only. Two bounded direct generation requests timed out, as did hosted NVIDIA attempts. NVIDIA live inference current status BLOCKED. No additional charges and the configured production environment uses TypeScript default.
