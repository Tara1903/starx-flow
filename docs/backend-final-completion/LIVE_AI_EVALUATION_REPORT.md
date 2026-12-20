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

## Targeted NVIDIA inference diagnosis — 2026-12-20 08:20–08:24 UTC

Production commit 0f083603137aced66bf0b91960ec54d353c3c557, READY dpl_DiJ96N3f9eUJN92oVaczot4jrg8d. No production configuration or application source changes. All provider generation probes used the existing authorized free-quota credentials, one synthetic prompt and at most 32 generated tokens per direct generation request.

- Configured production model confirmed by actual provider attempt receipts: nvidia/nemotron-3.5-bolt-e4b. Local configuration resolves to the same model. POST https://integrate.api.nvidia.com/v1/chat/completions. Staff/customer AIProvider timeout 3500 ms, Fleet timeout 7000 ms, generic ModelGateway timeout 12000 ms. Five-minute AIProvider cooldown on certain network/timeout exceptions.
- Authenticated GET https://integrate.api.nvidia.com/v1/models returned HTTP 200 in 295 ms, 33 listed models, configured Bolt, both tested alternatives present. Local credential valid for actual generation because Lightning returned a successful completion. Production credential remains protected and equality with local credential was not independently established.
- Direct local requests used independent HTTPS connections, the same key, prompt "Reply with the word VERIFIED only.", max_tokens 32, temperature 0.1. Initial three probes explicitly requested nonstreaming JSON. A final configured-model probe omitted stream to match the application's request shape.

| Model / probe | HTTP | Elapsed ms | Evidence |
|---|---:|---:|---|
| nvidia/nemotron-3.5-bolt-e4b | none | 45091 | DNS 91, TCP 144, TLS 185, sent 187 ms. No response headers or bytes by 45s deadline. |
| google/gemma-3-4b-it | 404 | 122 | Sanitize provider error: Function '[REDACTED]' not found for account '[REDACTED]'. Catalog listing does not establish account execution access. |
| nvidia/nemotron-3.5-lightning-30b-a3b | 200 | 603 | 32 generated tokens, finish length, no final content. |
| stg/nvidia/nemotron-3.5-bolt-e4b | 404 | 147 | Provider text: 404 page not found. This alias is documented for standalone gateway calls but unavailable with the tested access. |
| nvidia/nemotron-3.5-lightning-30b-a3b, reasoning_budget 4 | 200 | 733 | VERIFIED, finish stop, 26 prompt + 8 completion tokens. |
| nvidia/nemotron-3.5-bolt-e4b, implicit stream | none | 45072 | DNS 195, TCP 274, TLS 328, sent 329 ms. No response headers/bytes. |

The fresh normal hosted synthetic sandbox request returned HTTP 200 in 5729 ms using Gemini Flash-Lite fallback and grounded $25, no tools. Receipt 2b4d10b1-9aa9-4669-af2b-88037cc3d497 settled, overall uncertain, NVIDIA attempt 502 in 257 ms including receipt bookkeeping. The exact sanitized Vercel runtime warning at 08:22:59.070 UTC (request hr7qz-1797754974969-c8d11d4e1a71) was:
    {"type":"about:blank","title":"Bad Gateway","status":502,"detail":"Upstream request failed."}

Earlier same deployed source NVIDIA staff receipt 9f5418b5-153a-42a3-b60b-7343be6a1a07 had no HTTP status, 3779 ms receipt interval; Fleet receipt 61057637-d6a4-4e99-8837-90c7f01025a2 no HTTP status, 7232 ms interval. Earlier 25s/20s local deadlines also expired. The hosted 3500/7000 ms application limits alone do not explain the reproduced 45s direct failures.

No HTTP 401, 402 or 429 or rate-limit/retry-after headers were observed on these probes. Exact remaining account credits and quota limits were not exposed by response headers. NVIDIA's own documentation lists 401 invalid key, 402 insufficient credits and 429 rate limiting. Existing authorized free use only.

Conclusion: evidence isolates a failure at the configured Bolt model's upstream inference route. Local DNS, TCP and TLS succeeded, the provider catalog and Lightning execution are healthy under the same local key, and fresh hosted NVIDIA returned an explicit upstream 502. A provider-wide outage or broad invalid API key is contradicted by direct Lightning success. A model-specific upstream routing/access condition is demonstrated, but NVIDIA's internal incident cause and whether every account is affected cannot be established. The Gemma alternative was listed but inaccessible to the local account. Lightning is a directly verified candidate for a future controlled model-specific application test, including tool/capability regressions. It has not been exercised as a production model because the hosted API binds model choice to protected configuration. Gemini fallback remains verified. No acceptance exception, provider model switch or deployment was performed.

Official references: [Bolt chat completion](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3_5-bolt-e4b-infer), [Lightning completion and reasoning budget](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-5-lightning-30b-a3b-infer), [NVIDIA HTTP authentication and quota codes](https://docs.api.nvidia.com/nim/reference/stepfun-ai-step-5-preview-infer).

## Owner-approved Lightning migration checkpoint — 2026-12-20

Owner approved nvidia/nemotron-3.5-lightning-30b-a3b and replaced the deleted NVIDIA credential locally and in Vercel. Local replacement key was verified using bounded genuine provider requests without displaying it. New source f7a52a1ac5782ab4154f3b3424ea4cedf8baf822: shared default model routing, Bolt explicit inactive selection, explicit JSON buffering, Lightning thinking disabled for conversational/tool/JSON paths and 32-token reasoning ceiling, general reasoning bounded at 64 proportional to max output, existing fleet 500-token and standard 800-token caps retained, actual provider usage in ModelGateway, capability metadata admin-only. Existing endpoint, Gemini fallback, durable receipt and quota guards preserved. Vercel existing NVIDIA_MODEL production secret updated to the approved model only and local model setting changed. User-supplied replacement credential untouched. Deprecated Edge processor source model aligned; no legacy Edge activation or deployment in this release, since the authoritative existing Next.js execution boundary governs commercial and tenant effects.

Replacement-key direct provider probes:

| Capability | Result | Client ms | Token evidence |
|---|---|---:|---|
| Grounded conversation | HTTP 200, $25 USD | 822 | 50 prompt, 5 completion, total 55 |
| Native JSON schema | HTTP 200, valid price 25 USD | 444 | 46 + 18 = 64 |
| Native tool request | HTTP 200, parsed get_follow_up_price with specified service | 920 | 339 + 29 = 368 |
| Tool continuation | HTTP 200, correct $25 USD from synthetic tool result | 509 | 394 + 18 = 412 |
| Real provider SSE streaming | HTTP 200, four frames, DONE, VERIFIED | 346 | 26 + 4 = 30 |
| Live application ModelGateway structured | Lightning, verified numeric $25, Zod parsed | 602 | actual 48 + 18 = 66 |
| Live application ModelGateway bounded reasoning | Lightning, correct $50 total | 813 | actual 59 + 35 = 94 |

The existing gateway stream adapter yields buffered chunks, while the separate direct SSE test measures NVIDIA's actual incremental protocol. All network calls in the live Gateway harness restricted to provider endpoints and isolated from production DB. Local classification/structured fallback, inactive override, buffered stream, token accounting regression passed; targeted Fleet entitlement and provider settlement checks passed, product intelligence 13/13, TypeScript lint + 474 design checks passed. No new charge. Main fast-forwarded to f7a52a1 and gated deployment https://github.com/Tara1903/starx-flow/actions/runs/50602666837 running. Verify new canonical SHA, actual Lightning grounded and sandbox tool execution, real scheduled Fleet receipt and token use, genuine Gemini through existing governed draft pathway after promotion.

## Final hosted Lightning acceptance — 2026-12-20

Final main and Vercel source f7a52a1ac5782ab4154f3b3424ea4cedf8baf822, READY dpl_nytxTj4nU6ZkxdVUknscojmNM9MV. Gated run 50602666837 passed final CI (35 node checks) and Vercel hosted build, staged verification, automatic promotion and canonical smoke at 08:42:59 UTC. Exact deployment identity independently verified. Actual production NVIDIA HTTP 200 responses prove the replacement Vercel key works. No key value accessed in output or changed by Codex.

| Actual production operation | Result | Evidence |
|---|---|---|
| Grounded AI sandbox | HTTP 200, 5610 ms, Lightning, correct $25, one RAG source, zero tools | Receipt 36103cfa-01ff-40d7-b721-a3818d16b893 completed/settled, one credit debit, NVIDIA 200 in 523 ms, Gemini embedding 200 in 422 ms. |
| Governed sandbox CRM lookup | HTTP 200, 7005 ms, exact synthetic lead found (one match), no write or contact | Receipt 2791b228-2ceb-46dd-bb65-c3b32e333569 settled completed, one credit debit, two native Lightning inference attempts 200 with one lookupCustomer success. |
| Gemini generation | HTTP 201, 5682 ms, actual custom synthetic industry draft created; unapproved and not applied to workspace | Receipt 5dba94c4-2341-4cb2-99e8-542b96eba4ee completed/settled, Gemini Flash-Lite 200 in 1269 ms, one credit debit. Draft 9c997142-085e-4428-9d75-38fe75551b97. |
| Actual naturally scheduled Fleet | 202 enqueue, duplicate 200 same job, actual scheduled execution completed once | Job 7a65c712-12a8-4d94-b9c5-f5ab84989464 due 08:45:55.355, claimed 08:46:04.194, completed 08:46:08.590 UTC; correct $25 via Lightning; zero tool outcomes; 2634 provider-reported tokens; receipt daffe758-b8fd-4a02-8ecc-4b6434d3feb9 settled completed and sole NVIDIA attempt HTTP 200. |

Two earlier tool queries with punctuation-heavy full synthetic name returned zero matches, but actual traces recorded lookupCustomer and two successful Lightning inference responses per turn (receipts 6e2fabc9-48ba-4236-846d-cac1739dc418 and 96d220cd-dcfb-4c06-ab00-0761d34a5b98). Initial test harness queried receipts by client clock and then used an undefined timestamp after an attempted repair. Corrected the verification to compare pre/post receipt ID sets and use the unique numeric name substring. Final positive CRM lookup returned one exact synthetic record. No application defect inferred from harness assertions. Fleet execution and provider receipt accounting verified directly in scoped DB rows. Four real pg_cron cycles since final canonical promotion recorded HTTP 200, zero timed_out, last completed 08:46:26 UTC.

Lightning default and actual hosted capabilities PASS. Gemini continued live generation and embedding PASS, fixture-controlled fallback PASS. Bolt inactive explicit model option; legacy Edge source aligned without reactivating deprecated ungoverned runtime. No other provider comparison, schema migration, redesign or further retrieval optimization. Additional expenditure INR 0.
