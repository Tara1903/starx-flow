# StarX Connect V1 — Security Threat Model (M02)

**Trust Posture:** Fail-closed. External assistant input, tool arguments, client metadata, CIMD documents, and external documents are **untrusted**. LLMs **never** enforce security policy.

| # | Threat Vector | Primary Mitigation | Enforcement Layer | Verification |
|---:|---|---|---|---|
| 1 | OAuth authorization-code interception | Mandatory PKCE `S256` (`plain` rejected), 5-min TTL, single-use DB atomic consume | `oauthServer.ts`, `connect_oauth_auth_codes` | A09, A10 |
| 2 | PKCE downgrade | Reject missing `code_challenge`, non-`S256` method, or `< 43` char verifier | `oauthServer.ts` | A10 |
| 3 | State replay | Cryptographic `state` echoed & bound to consent CSRF cookie + single-use nonce | `consent.ts`, `/oauth/consent` | A11 |
| 4 | Redirect URI manipulation | Exact string match vs registered/CIMD `redirect_uris`; **zero wildcards** | `clientRegistry.ts` | A12 |
| 5 | Open redirects | Reject `javascript:`, `data:`, fragments, userinfo, non-HTTPS (except RFC 8252 loopback) | `clientRegistry.ts` | A12 |
| 6 | Token theft | 15-min AT TTL, SHA-256 hashed at rest, `Authorization` header only (query-string `400`) | `oauthServer.ts`, `/api/mcp` | A14, A32 |
| 7 | Refresh token reuse | `family_id` rotation; reuse of rotated RT immediately revokes entire family + security alert | `connect_oauth_tokens` | A15, A16 |
| 8 | Audience confusion | RFC 8707 `resource` bound to `https://starx-flow.runs-on.dev/api/mcp` | `oauthServer.ts`, `authContext.ts` | A13 |
| 9 | Cross-client token replay | Token binds `client_id` + `grant_id`; mismatched client rejected | `authContext.ts`, `/revoke` | A19 |
| 10 | Cross-tenant access | Explicit `organization_id` from grant/key (never from tool input!) + Postgres RLS | `authContext.ts`, RLS | A20, A21 |
| 11 | Confused deputy | No token passthrough to Google/Outlook/MCP/Supabase; `service_role` never issued externally | `gatewayAdapter.ts` | A13, A19 |
| 12 | Privilege escalation | 12-way restrictive intersection; external scopes exclude `platform:*`/`vault:*`/`command:*` | `authContext.ts`, `permissions.ts` | A17, A22 |
| 13 | Scope expansion | Refresh/call cannot widen scopes beyond `connect_oauth_grants.approved_scopes` | `oauthServer.ts`, `authContext.ts` | A17 |
| 14 | Client impersonation | Verify CIMD HTTPS origin match; display warning for unverified DCR clients (never trust `client_name`) | `clientRegistry.ts`, `/oauth/consent` | A08, A51 |
| 15 | Unauthorized tool discovery | `tools/list` filters strictly by caller's effective scopes & live availability | `/api/mcp` | A03 |
| 16 | Tool schema manipulation | Generated read-only canonical catalog + strict Zod `.strict()` validation | `toolCatalog.ts` | A05, A06 |
| 17 | Prompt injection | Screen knowledge/external text with existing injection guard; never auto-approve from model text | `gateway.ts`, `contextAndMemory.ts` | A30 |
| 18 | Tool-result injection | Structured envelopes, strip control instructions, label untrusted data explicitly | `contracts.ts` | A30 |
| 19 | Malicious external client metadata | Zod strict schema, length caps, sanitize strings, render text-only (no `dangerouslySetInnerHTML`) | `clientRegistry.ts`, `/oauth/consent` | A06, A30 |
| 20 | Sensitive-data exfiltration | Minimal projections (`list_leads`, `search_contacts`), strip emails/phones where unneeded, redact secrets | `contracts.ts`, `stripSecretsFromText()` | A31, A32 |
| 21 | Approval spoofing | Never accept `approved: true` from MCP args; require trusted StarX UI approval row | `approvalEngine.ts` | A26 |
| 22 | Approval replay | Single-use SHA-256 bound approval row (`autopilot_approvals`), atomic consume | `approvalEngine.ts` | A27 |
| 23 | Duplicate execution | Required `Idempotency-Key` + unique constraint in `autopilot_executions` | `gateway.ts` | A25 |
| 24 | Idempotency collision | Digest payload check; conflicting payload with same key returns `409 Conflict` | `gateway.ts` | A25 |
| 25 | Resource exhaustion | `256 KiB` req body cap, `128 KiB` output cap, `25s` timeout, max `100` limit | `/api/mcp`, `rateLimit.ts` | A34 |
| 26 | Rate-limit bypass | Atomic Postgres `connect_rate_limit_buckets` (replaces serverless-broken in-memory map!) | `rateLimit.ts` | A33 |
| 27 | Concurrent quota bypass | Existing atomic DB reservation RPCs + `connect_trial_ledger` unique owner hash | `budgetController.ts`, `20261223020000` | A24 |
| 28 | Session fixation | Rotate/require fresh Supabase Auth session cookie on `/oauth/consent`, HttpOnly `SameSite=Lax` | `/oauth/consent` | A09 |
| 29 | Session hijacking | `Secure` + `HttpOnly` + short-lived 15m AT + revoke UI in `/dashboard/connect` | `oauthServer.ts` | A18 |
| 30 | Origin validation / CORS | Explicit allowlist CORS on OAuth/MCP; dynamic `Vary: Origin` on hardened widget API | `proxy.ts`, `/api/chat*` | A50 |
| 31 | DNS rebinding / SSRF | CIMD HTTPS fetch routed exclusively through `egressGuard.ts` (DNS pin, private IP block, `AbortSignal`) | `clientRegistry.ts` | A08 |
| 32 | Secret leakage | SHA-256 hashed tokens/keys, `stripSecretsFromText()`, `scan:secrets` + Push Protection hygiene | All Connect modules | A32 |
| 33 | Audit tampering | `connect_security_events` append-only trigger blocking `UPDATE`/`DELETE` | `20261223010000` | A18, A58 |
| 34 | Webhook replay | Existing HMAC/Svix timestamp checks preserved | Existing webhooks | A60 |
| 35 | Malicious file ingestion | No arbitrary file upload in Connect V1; text knowledge size-capped & screened | `knowledge` tools | A30, A34 |
| 36 | Unsupported protocol neg. | Reject unknown JSON-RPC / MCP versions cleanly without stack trace leak | `/api/mcp` | A02 |
| 37 | Stale auth after revocation | Step 14b live check of `connect_oauth_grants.revoked_at` & `developer_api_keys.status` before executing | `gateway.ts`, `authContext.ts` | A18, A29 |
