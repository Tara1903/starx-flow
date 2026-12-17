# StarX Intelligence Engine 3.0 — Frozen Behavioral Reference Contracts (Phase 3)

**Golden Fixture File:** [sxie-golden-fixtures.ts](file:///c:/Web%20Apps/starx-flow/tests/fixtures/sxie-golden-fixtures.ts)  
**Verification Suite:** [test-sxie-behavioral-reference.ts](file:///c:/Web%20Apps/starx-flow/tests/test-sxie-behavioral-reference.ts) (`PASS`, 10/10 categories verified)

## 1. Per-Candidate 12-Dimension Specification

### Candidate 1: `factExtractor` ([factExtractor.ts](file:///c:/Web%20Apps/starx-flow/src/lib/sxie/knowledge/factExtractor.ts))
- **Signatures:** `normalizeSlug(value: string): string`, `computeContentHash(content: string): string`, `isSensitiveInternalContent(text: string, title?: string): boolean`, `extractStructuredFacts(text: string, title?: string): { facts: ExtractedFact[]; entities: ExtractedGraphCandidate[] }`
- **Inputs/Outputs:** Pure UTF-8 text & title strings -> lowercase slug (`<=80` chars, `[a-z0-9-]`), 64-char lowercase SHA-256 hex digest, boolean sensitive marker, deduplicated `facts` & `entities`.
- **Validation & Errors:** Empty/whitespace text returns `{ facts: [], entities: [] }` (non-throwing, total function). Zero external exceptions.
- **Authorization & Privacy:** Flags `[INTERNAL ONLY]`, `[STAFF ONLY]`, `[CONFIDENTIAL]`, `internal note:`, `do not share with customer`, `private_waiver_secret` deterministically.
- **Precision & Ordering:** Fixed confidence literals (`0.92`, `0.9`, `0.91`, `0.88`, `0.87`), preserves line encounter order, deduplicates on `factKey::normalizedValue` and `entityType::slug`, strips trailing promotional modifiers (`promotional|promo|legacy|old|special|discount|seasonal` + `price|pricing|rate|offer|fee|tariff`).
- **Timestamps/Cancellation/DB/Idempotency:** Pure stateless CPU function; 100% deterministic across concurrent calls.

### Candidate 2: `contextAssembler2` ([contextAssembler2.ts](file:///c:/Web%20Apps/starx-flow/src/lib/sxie/context/contextAssembler2.ts))
- **Signature:** `buildBudgetedContext(input: ContextCompressionInput): CompiledContextBundle`
- **Inputs/Outputs:** Trusted rules, verified facts, retrieval bundle, governed memories (`<=5`), recent messages (`<=4`), tools, optional `maxTokens` (clamped `>= 450`, default `1500`).
- **Validation & Authorization:** Strips `<system|instruction|developer|assistant|tool_call|verified_business_profile>` tags & `[LAYER \d|...]` labels via `sanitizeUntrustedPromptText`. **Fixed invariant:** `POLICY GUARD` (open conflicts) and `Authorized tools:` form an immutable `governingHeader` placed BEFORE truncating `rulesBlock`/`verifiedBusinessFacts` (`45%` Layer 1 ceiling).
- **Precision & Ordering:** `CHARS_PER_TOKEN = 4`; case-insensitive line deduplication across RAG excerpts; strict segment priority (`OPEN_CONFLICTS` -> `VERIFIED_FACTS_MATCHES` -> `GRAPH_RELATIONS` -> `CUSTOMER_MEMORY` -> `RECENT_HISTORY`) wrapped in `<untrusted_data type="...">`.
- **Timestamps/Cancellation/DB/Idempotency:** Pure synchronous bundler; zero side effects.

### Candidate 3: `CognitiveEngine` ([cognitiveEngine.ts](file:///c:/Web%20Apps/starx-flow/src/lib/sxie/cognitive/cognitiveEngine.ts))
- **Signature:** `CognitiveEngine.assessRequest(input: { message, role, profile?, hybridRetrieval?, referenceDate? }): CognitiveAssessment`
- **Ordering & Precedence (Exact):** (1) Prompt injection (`detectMaliciousMemoryPayload` -> `security_blocked`) -> (2) Human handoff request (`human_handoff`) -> (3) Unresolved `high` conflict (`conflicting_knowledge`) -> (4) Greeting fast-path (`greeting`) -> (5) Timezone business hours (`business_hours`, evaluated in `profile.timezone` using `referenceDate` & `Intl.DateTimeFormat`) -> (6) Booking/order/multi-step classification.
- **Authorization & Error Semantics:** Total function; never bypasses security or conflict blocks regardless of wording.

### Candidate 4: `DecisionEngine` ([decisionEngine.ts](file:///c:/Web%20Apps/starx-flow/src/lib/sxie/runtime/decisionEngine.ts))
- **Signature:** `DecisionEngine.decide(input: PolicyDecisionInput): PolicyDecision`
- **Ordering & Authorization:** Default-deny for unlisted tools (`!allowedTools.includes(actionName)` -> `reject_prohibited`), prompt injection -> `reject_prohibited`, `humanTakeoverActive` -> `escalate_human`, `quotaExceeded` -> `escalate_human`, `humanHandoffRequested` -> `escalate_human`, `high` conflict -> `request_clarification`, deterministic reply -> `answer_directly`, `strictGroundingRequired && shouldAbstain` -> `insufficient_evidence`, high-risk (`financial` | `destructive` | `requireHumanApproval`) -> `request_approval`, otherwise `execute_action` / `answer_directly`.
- **Side Effects:** Pure decision object (`shouldCallModel`, `requiresApproval`, `riskTier`); executes zero external calls or DB writes.

### Candidate 5: `PredictiveEngine` ([predictiveEngine.ts](file:///c:/Web%20Apps/starx-flow/src/lib/sxie/intelligence/predictiveEngine.ts))
- **Signatures:** `PredictiveEngine.forecastTimeSeries(input)`, `PredictiveEngine.forecastUtilization(input)`
- **Validation & Numerical Precision:** Filters `!Number.isFinite(n) || n < 0`; minimum sample guards (`7` series / `5` capacity slots) return `sufficientData: false`, `method: 'insufficient_history'`. Rounds `projectedNext7Days`, `lowerBound`, `upperBound` to 1 decimal (`Math.round(x * 10) / 10`), clamps `lowerBound >= 0` and utilization `0..100`, `1.28 * stddev * sqrt(7)` 80% empirical band, trend threshold `+/-10%` (`> 1.1` / `< 0.9`) or `>=75` / `<=35` utilization.

## 2. Global Cross-Language API & Persistence Contracts
- Preserved JSON envelopes (`meta: { correlationId, apiVersion: '2.0', timestamp }`, `X-Correlation-ID`, `Cache-Control: private, no-store`), UTC RFC 3339 timestamps, integer minor-unit billing currency, UUID v4 IDs, `(organization_id, idempotency_key)` uniqueness, and strict `503` fail-closed database outages.
