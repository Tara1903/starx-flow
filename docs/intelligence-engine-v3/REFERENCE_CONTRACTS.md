# StarX Intelligence Engine 3.0 — Authoritative Reference Contracts

1. **HTTP & Correlation Contract (`src/lib/sxie/http/apiContract.ts`):**
   - Responses preserve top-level compatibility fields plus `meta: { correlationId, apiVersion: '2.0', timestamp }`.
   - Headers always include `X-Correlation-ID` and `Cache-Control: private, no-store`.
   - Error HTTP codes remain `400` / `422` (strict Zod/Serde validation), `401` (`UNAUTHORIZED`), `403` (`WORKSPACE_FORBIDDEN`), `404` (`*_NOT_FOUND`), `409` (`IDEMPOTENCY_MISMATCH` / `PUBLICATION_CONFLICT`), `503` (DB/provider unavailable; never silent fail-open on writes or `persistedLexicalOnly`).
2. **Wave-1 Pure Computation Signatures (Authoritative Behavior to Freeze in Phase 3):**
   - `factExtractor.ts`: `normalizeSlug(string)`, `computeContentHash(string)` (CRLF->`\n`, `\s+`->`' '`, trim, UTF-8 SHA-256 hex), `isSensitiveInternalContent(text, title)`, `extractStructuredFacts(text, title)` (hours, pricing with marketing-modifier stripping, cancellation/refund policy, service bullets, locations, document entity).
   - `contextAssembler2.ts`: `buildBudgetedContext(ContextCompressionInput)` -> enforces `maxTokens >= 450` (default `1500`), 4 chars/token, 45% trusted budget, `<untrusted_data type="...">` boundary wrapping, conflict guard banner, `sanitizeUntrustedPromptText`.
   - `cognitiveEngine.ts`: `CognitiveEngine.assessRequest(input)` -> injection block -> explicit human handoff -> unresolved `high` conflict abstention -> greeting fast-path -> timezone business-hours fast-path (`BusinessProfileService.isWithinBusinessHours`) -> booking/order/multi-step classification.
   - `decisionEngine.ts`: `DecisionEngine.decide(PolicyDecisionInput)` -> deterministic order (`promptInjectionDetected` -> `humanTakeoverActive` -> `quotaExceeded` -> `humanHandoffRequested` -> `high` conflict -> deterministic direct reply -> `strictGroundingRequired && shouldAbstain` -> tool risk/allowlist/approval gate -> model synthesis).
   - `predictiveEngine.ts`: `PredictiveEngine.forecastTimeSeries`, `PredictiveEngine.forecastUtilization` -> minimum sample gates (`7` / `5`), rounded 1-decimal projections, explicit `insufficient_history` caveats when sparse.
3. **Commercial Billing Contracts (`src/lib/plans.ts`, `src/lib/addonsCatalog.ts`, `src/lib/entitlements/entitlementEngine.ts`):**
   - Plans: `trial` (`$0`, 7-day non-renewable, 100 AI credits/requests, expires to `read_only`, blocks add-ons), `single_platform` (`$19/mo`, `$190/yr`, 1 selected channel with Meta-pending block for WhatsApp/Instagram/Messenger), `starter` (`$29/mo`, `$290/yr`, 5k contacts, 4k AI requests), `growth` (`$59/mo`, `$590/yr`, 25k contacts, 10k AI requests), `pro` (`$99/mo`, `$990/yr`, 100k contacts, 20k AI requests). Legacy `free` and unrecognized tier IDs fail closed to `trial`.
   - Integer minor units (`cents`) everywhere for monetary verification.
