# StarX Agentic Workforce V1 — Security & Threat Model

**Status:** Milestone 00 — Mandatory Gate Design (24 Sec. 42 attack vectors mapped to deterministic controls).

---

## 1. Trust Boundaries

| Boundary | Assumption | Enforcement Mechanism |
|---|---|---|
| **Browser / Mobile → Next.js API** | Untrusted caller; may forge `orgId`, `agentId`, `role`, `permissions`, `approvalId`. | Server session auth + workspace membership check + `verifyCommandPermission()` for Command. Never trust client-supplied scope or actor fields. |
| **Model Output → Unified Tool Gateway** | Untrusted text; vulnerable to prompt injection from external emails/docs/MCP tools. | Strict Zod schema validation, actor/scope from server `TrustedExecutionContext`, Step 14b policy/pause/hash revalidation, bound approval digests. |
| **External MCP Server / REST API → StarX** | Hostile by default: poisoned descriptions, schema mutations, SSRF redirects, oversized responses, secret-harvesting probes. | `egressGuard.ts` + `mcp/client.ts` quarantine + `schema_sha256`/`description_sha256` pinning + response byte/time caps + `screenUntrustedContent()`. |
| **Customer Connection Secrets vs Platform Vault** | Blast-radius isolation required. | `ENCRYPTION_KEY` HKDF-derived `enc:v2:` for customer connections (`workforce_external_connections`) vs `VAULT_ENCRYPTION_KEY` for platform Tier 1 credentials (`platform_provider_credentials`). Zero raw tokens in model context, API JSON, logs, traces, or memory. |
| **Platform Operator vs Customer Tenant** | Strict data minimization & privacy. | Command operators see metadata, health, statuses, token counts, and redacted errors — **NOT** raw customer conversation contents or external OAuth tokens. |

## 2. Outbound Egress & SSRF Defense (`src/lib/workforce/egressGuard.ts`)

Every outbound call from Custom REST adapters, Webhook checks, and Remote MCP clients MUST pass:
1. **Protocol allowlist:** `https:` ONLY in production (`http://127.0.0.1` permitted strictly inside `NODE_ENV === 'test'` loopback harness with explicit opt-in flag).
2. **Hostname validation:** Reject literal IP bypasses (`0x7f000001`, decimal IPs, octal IPs, `localhost`, `*.local`, `*.internal`, `metadata.google.internal`).
3. **DNS resolution + pinning (DNS Rebinding Defense):** Resolve A/AAAA records via `node:dns/promises` `lookup({ all: true, verbatim: true })`, reject the entire request if **ANY** returned IP falls into blocked CIDRs:
   - IPv4: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16` (cloud metadata!), `172.16.0.0/12`, `192.0.0.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `224.0.0.0/4`, `240.0.0.0/4`.
   - IPv6: `::/128`, `::1/128`, `::ffff:0:0/96` (unwrapped & checked against IPv4 list!), `fc00::/7`, `fe80::/10`, `ff00::/8`.
   - Connect using the validated pinned IP (custom `lookup` callback in `undici`/Node `https` agent preserving TLS SNI + cert verification — eliminates TOCTOU DNS rebinding!).
4. **Manual Redirect Validation:** Set `redirect: 'manual'`; follow at most `3` redirects, re-running full URL + DNS + CIDR validation on every `Location` hop; **strip `Authorization`, `Cookie`, and API key headers on cross-origin redirect!**
5. **Resource Bounds:** Per-request timeout (`<= 10s` default, max `30s`), streaming response byte cap (`<= 256 KB` default, max `1 MB`), reject compressed zip-bombs.

## 3. MCP Tool Poisoning & Schema-Drift Defense

1. **Discovery Isolation:** `tools/list` results are sanitized (control chars stripped, instruction-override regex screened via `detectMaliciousMemoryPayload`, length bounded) and persisted with status `quarantined_pending_review`.
2. **Zero Auto-Write:** Newly discovered tools can **never** mutate external state or run autonomously without explicit human owner/admin approval binding `(mcp_server_id, tool_name, approved_schema_sha256, approved_description_sha256, assigned_risk_class)`.
3. **Drift Suspension:** On refresh or pre-invocation check, any change to `server_identity_hash`, `schema_sha256`, or `description_sha256` immediately flips tool to `drift_suspended`, blocks execution (`TOOL_SCHEMA_DRIFT`), logs immutable audit event, and notifies admin for reapproval.
4. **Model Context Hygiene:** Poisoned tool descriptions cannot override system instructions; only sanitized short summaries are exposed to planners, wrapped in untrusted-data framing.

## 4. Credential Broker & OAuth 2.1 Hardening

- **Encryption:** `enc:v2:<iv12-hex>:<tag16-hex>:<ct-hex>` using HKDF-SHA256(`ENCRYPTION_KEY`, info=`"starx-customer-conn-v2"`). **Fails closed** if `ENCRYPTION_KEY` missing in production (fixes audit finding F-02). Dual-read `enc:v1:` for existing rows only.
- **No Plaintext / No Root Key Fallback:** Customer connection writes reject empty/plaintext values and never derive keys from `SUPABASE_SERVICE_ROLE_KEY` or `JWT_SECRET`.
- **OAuth 2.1 + PKCE:** `OAuthStateManager` extended with S256 `code_challenge`, encrypted `code_verifier`, exact `redirect_uri` match (allowlisted origin), HttpOnly `SameSite=Lax` cookie session binding, 10-min TTL, atomic one-time `consume_oauth_state` RPC.
- **Broker Interface:** `withConnectionCredential(grant, fn)` verifies tenant + agent grant + connection status + scope + non-expiry, decrypts strictly inside server memory scope, executes callback, discards buffer, scrubs any leaked secret substring from errors/logs via `stripSecretsFromText()`.
- **Refresh Lock:** `refresh_lock_until` prevents concurrent workers from invalidating rotating OAuth refresh tokens.

## 5. Authorization, Delegation & Privilege Intersection

- Effective permission set = strict intersection across **Actor ∩ Org ∩ Workspace ∩ Department ∩ Team ∩ Agent Version ∩ Connection Grant ∩ OAuth Scopes ∩ Objective ∩ Capability Risk Class**.
- Supervisor delegation intersects child permissions with parent effective permissions — **delegation can NEVER expand privilege**.
- **Cycle / Loop Prevention:** Max delegation depth `3` (hard ceiling `5`), visited-agent/node-key cycle detector, DAG topological sort before queuing, max tasks per graph `25` (hard ceiling `100`), max wall clock, max communication messages per run.
- **Version Reauthorization:** Editing an active agent's permissions, tools, autonomy level, connection grants, or budget creates a new `draft` version with `requires_reauth = true` — active version stays locked until approved.
- **Live Revocation:** In-flight task graphs hold immutable version snapshots for reproducibility, **while Step 14b re-checks live emergency pause, agent status, team status, connection revocation, and approval validity immediately before every mutation.**

## 6. Security Test Matrix (Section 42 — 24 Vectors)

| # | Threat Vector | Primary Control | Planned Test Scenario (M20–M21) |
|---|---|---|---|
| 1 | Cross-tenant connection access | RLS + `organization_id` server bind | `U`: Org A attempts Org B `connectionId` → `403/404`. |
| 2 | Agent privilege escalation | No wildcard + intersection | `C`: Agent asks undeclared tool → `PERMISSION_DENIED`. |
| 3 | Supervisor privilege escalation | Child ∩ Parent intersection | `Q`: L2 supervisor delegates L4 write → blocked/approval required. |
| 4 | Unauthorized tool discovery | Admin RBAC + workspace bind | Non-admin / foreign org `mcp/discover` → `403`. |
| 5 | Unauthorized tool execution | Gateway + grant check | Unapproved MCP tool → `TOOL_QUARANTINED`. |
| 6 | OAuth token leakage | Select column allowlist + broker | API responses/JSON scans assert zero token fields/prefixes. |
| 7 | Secret exposure in model context | `stripSecretsFromText` + broker | Inject fake canary token in tool output → scrubbed before prompt. |
| 8 | SSRF (private IP / metadata) | `egressGuard.ts` CIDR block | `127.0.0.1`, `10.0.0.1`, `169.254.169.254`, `[::1]`, `[::ffff:127.0.0.1]`, decimal IP → blocked. |
| 9 | DNS rebinding | Pinned lookup + SNI | Controlled resolver flips public → `127.0.0.1` → blocked pre-connect. |
| 10 | Malicious redirects | `redirect: 'manual'` + hop check | 302 to `169.254.169.254` or cross-origin header leak → blocked/stripped. |
| 11 | Tool poisoning | Sanitize + quarantine + screen | `M`: Evil MCP description trying prompt override → flagged & quarantined. |
| 12 | Tool schema changes | SHA-256 hash pinning | `L`: Mutate `inputSchema` post-approval → `drift_suspended`. |
| 13 | External prompt injection | `screenUntrustedContent()` + framing | `N`: Malicious doc commands DB wipe/email send → neutralized. |
| 14 | Unauthorized data exfiltration | Destination allowlist + data minimization | Block unapproved external endpoint / full-table dump. |
| 15 | Unauthorized external writes | Explicit write approval + autonomy L2 | `I`: Write without approval → `approval_required`. |
| 16 | Approval replay | Atomic single-consume digest | `S`: Reuse consumed `approvalId` → `403`. |
| 17 | Expired approvals | `expires_at` check | Expired approval → `403`. |
| 18 | Policy version drift | Step 14b version match | `T`: Bump policy version post-plan → `POLICY_CHANGED_PRE_EXECUTION`. |
| 19 | Revoked connections | Live grant + connection status check | `AO`: Revoke mid-graph → queued step halted. |
| 20 | Concurrent budget races | Atomic PG RPCs / advisory locks | `Z`: 8-worker parallel race hits exact cap split. |
| 21 | Infinite delegation attempts | Depth cap + cycle check | `R`: `A → B → A` rejected pre-execution. |
| 22 | Duplicate mutations | `idempotency_key` + `23505` guard | `AC`: Duplicate webhook/retry executes once. |
| 23 | Audit tampering | `prevent_platform_audit_mutation()` | Attempt UPDATE/DELETE on audit row → `P0001`. |
| 24 | Customer→platform scope escalation | `domainScope` + `verifyCommandPermission` | `AJ`: Customer invokes `command.*` or `/api/command/workforce/*` → `401/403`. |

## 7. Known Accepted Limitations (Transparently Disclosed)
- **Supabase HIBP leaked-password protection** requires paid Pro+ plan (explicitly declined by owner); compensating checks active in `src/lib/auth/passwordStrength.ts` (not equivalent to server-side HIBP).
- **2 immutable-audit-pinned empty suspended `SYN` org shells** remain from Phase 3 because `prevent_platform_audit_mutation()` must never be weakened.
