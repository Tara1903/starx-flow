# Behavioral Reference Manifest — Language-Independent Contracts

**Companion Schema File:** [contracts.schema.json](file:///c:/Web%20Apps/starx-flow/docs/rust-migration-readiness/contracts.schema.json)  
**Golden Replay Fixtures:** [sxie-golden-fixtures.ts](file:///c:/Web%20Apps/starx-flow/tests/fixtures/sxie-golden-fixtures.ts)

## Canonical Cross-Language Rules (Next.js / Rust / Kotlin Multiplatform)
1. **Null vs Absent Fields:**
   - Response JSON keys that represent explicitly nullable database fields (`sourceUrl`, `verifiedAt`, `docAId`, `docBId`, `authoritativeDocId`, `nextCursor`, `expiresAt`) MUST serialize explicitly as `null` when unset; optional trace/diagnostic arrays MAY be omitted or empty (`[]`) cleanly per `contracts.schema.json`.
   - Strict `strict()` request validators reject unknown fields (`422` / `400`).
2. **Currency Precision:**
   - All financial amounts in API contracts and billing ledger calculations use integer minor units (`cents` / `paise`, e.g., `2900` = `$29.00`) or string currency metadata + explicit `currency` ISO-4217 code — never unrounded IEEE-754 floats for monetary settlement.
3. **Date & Timezone Semantics:**
   - Every wire timestamp uses UTC RFC 3339 / ISO-8601 (`YYYY-MM-DDTHH:mm:ss.sssZ`, Postgres `TIMESTAMPTZ`).
   - Workspace opening hours are stored with explicit IANA timezone identifier (`Europe/Berlin`, `UTC`, etc.) and evaluated via `Intl.DateTimeFormat` (`BusinessProfileService.isWithinBusinessHours`).
4. **Unicode & Full-Text Search Normalization:**
   - Content hashing normalizes CRLF to `\n`, collapses whitespace `\s+` to `' '`, trims ends, encodes UTF-8, and computes SHA-256 hex digest.
   - PostgreSQL FTS uses `'simple'` dictionary + `[[:alnum:]]{2,}` tokenization to preserve non-English scripts cleanly alongside `KnowledgeChunk.tsv` GIN indexing.
5. **Sorting, Pagination & Correlation:**
   - Default `limit = 25` (`min: 1`, `max: 100` on SXIE endpoints; `1..15` on knowledge retrieval).
   - Delta sync `/api/mobile/v1/sync` sorts strictly ascending by monotonically increasing `sync_change_log.seq` with inclusive/exclusive keyset `cursor`.
   - Every response sets `X-Correlation-ID` (propagated or `sxie_<uuid>`) and `Cache-Control: private, no-store`.
6. **Identifier Generation, Transactions & Idempotency:**
   - Resource IDs use UUID v4 (`gen_random_uuid()` / `crypto.randomUUID()`).
   - Mutating RPCs and `ActionRegistry` enforce `(organization_id, idempotency_key)` uniqueness with SHA-256 `input_digest` validation (`23505` / `409 IDEMPOTENCY_MISMATCH` on conflicting payload reuse; identical replay returns cached outcome).
