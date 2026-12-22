# StarX Connect V1 — Individual Acceptance Matrix (`A01`–`A60`, `S1`–`S10`, Extra Security) — M26 Hardening

**Classification Taxonomy:** `Actual local execution verified` · `Real PostgreSQL verified` *(note: PGlite PG 17 WASM via local HTTP bridge — standalone native PG / Docker not installed locally)* · `Hosted verification pending` · `Real external client verified` · `Contract-tested` · `Mock-tested` · `Partial` · `Failed` · `Externally blocked`.

## 1. Ten End-to-End Business Workflows (`S1`–`S10`)

| ID | Workflow | Classification | Exact Persisted Evidence (`run-m26-live-e2e.mjs` / `test-connect-v1.ts`) |
|---|---|---|---|
| `S1` | Dental clinic onboarding | Actual local execution verified + Real PostgreSQL verified *(PGlite WASM)* | `configure_business` → `configure_services` → `test_business_configuration` → `request_onboarding_activation` (`confirmDraftReady: true`); persisted `1` row in `connect_onboarding_sessions`. Live Meta/hosted pending M27. |
| `S2` | Fabrication CRM quote/task | Actual local execution verified + Real PostgreSQL verified *(PGlite WASM)* | Read-only Fab B token denied `create_lead` (`isError: true`); full-scope Fab B token routed through Unified Tool Gateway (`status=gated` under default Level 2 Copilot, `persisted_leads=0` — zero unapproved write leaked). |
| `S3` | Coaching institute config & knowledge gaps | Actual local execution verified | `get_knowledge_gaps` returned `200` scoped to tenant; live AI RAG answer quality pending M27 hosted providers. |
| `S4` | Restaurant inquiry/orders (honest channel caps) | Actual local execution verified | `get_platform_capabilities` + `get_order_summary` returned `200` with honest `requires_provider_app_setup` Meta status (zero fabricated live channel claims). |
| `S5` | Website widget integration & origin validation | Actual local execution verified + Real PostgreSQL verified *(PGlite WASM)* | `validate_widget_installation` verified `https://dental.example` → `permitted: true`, `https://dental.example.evil.com` → `permitted: false`; `widgetCors.ts` removed `.includes('://...')` bypass. |
| `S6` | Workforce execution & approvals | Actual local execution verified | `list_ai_employees` (`200`) + `list_pending_approvals` (`200`); durable DAG lease & quarantine verified in `test-workforce-db-and-mcp.mjs`. Hosted multi-agent run pending M27. |
| `S7` | Client revocation containment | Actual local execution verified + Real PostgreSQL verified *(PGlite WASM)* | `POST /api/connect/oauth/revoke` (`200`) immediately invalidated `tokBFull` on next `/api/mcp` call (`401`). |
| `S8` | Commercial concurrency (shared quota race) | Actual local execution verified + Real PostgreSQL verified *(PGlite WASM)* | `4` concurrent `POST /api/connect/keys` on `trialC` (`limit=1`) admitted **exact `1/4`** (`201`). |
| `S9` | Provider failure recovery (`NVIDIA → Gemini`) | Contract-tested | SDK retries `GET 503` safely, never auto-retries `POST 503` (`outcomeUncertain: true`); Autopilot fallback token reservation verified (`test-autopilot-v1.ts` `[24]`). Live provider failover pending M27. |
| `S10` | Malicious external client containment | Actual local execution verified + Real PostgreSQL verified *(PGlite WASM)* | Forbidden scopes `platform:admin vault:read` → `400`; query token → `400`; unknown `exec_sql` blocked; extra arg `injectedField` **blocked at MCP SDK layer** (`z.object(...).strict()` fix). |

## 2. All 60 Mandatory Acceptance Scenarios (`A01`–`A60`)

| ID | Scenario | Classification | Concrete Evidence |
|---|---|---|---|
| A01 | MCP initialization | Actual local execution verified | `POST /api/mcp` `initialize` (`200`), `serverInfo.name = "starx-flow-connect"`, `listChanged: false` |
| A02 | Protocol negotiation | Actual local execution verified | Negotiated `2025-11-25` cleanly on stateless `WebStandardStreamableHTTPServerTransport` |
| A03 | Authorized tool discovery | Actual local execution verified | `51` tools returned to full-scope token; `create_lead` hidden from read-only token |
| A04 | Unauthorized tool invocation rejected | Actual local execution verified | Read-only Fab B token denied `create_lead` (`isError: true`); `INSUFFICIENT_SCOPE` unit test |
| A05 | Structured tool result validation | Actual local execution verified | `get_subscription_plans` returned valid `structuredContent.data.plans` (`5` plans) |
| A06 | Invalid input rejected (`Zod .strict()`) | Actual local execution verified | Fixed `mcpServer.ts:78` to pass `z.object(tool.inputShape).strict()`; `injectedField` rejected live |
| A07 | Unsupported capability rejected | Actual local execution verified | `exec_sql` rejected; `0` Class D / shell / SQL tools in catalog |
| A08 | OAuth metadata discovery (RFC 9728/8414) | Actual local execution verified | Discovery matrix: all-off `503`, global-only AS `200`/PRM `503`, DB-outage `503`, active `200` (`no-store`) |
| A09 | Authorization-code exchange | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Single-use code exchanged for `sxc_at_` (`900s`) + `sxc_rt_` (`30d`) |
| A10 | PKCE `S256` validation (`plain` rejected) | Actual local execution verified | `plain` rejected in `test-connect-v1.ts`; `S256` verified live over HTTP |
| A11 | State replay rejection | Contract-tested | Signed consent CSRF binds `userId`, `clientId`, `redirectUri`, `state`, `exp` |
| A12 | Redirect URI exact-match rejection | Actual local execution verified | Wildcards, fragments, `javascript:`, non-loopback HTTP rejected; RFC 8252 loopback allowed |
| A13 | Token audience validation (RFC 8707) | Actual local execution verified | `127.0.0.1` vs `localhost` mismatch rejected live with `400 invalid_target` |
| A14 | Token expiration enforcement (`15m` AT) | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | `expires_at` moved to past in DB → immediate `401` on `/api/mcp` |
| A15 | Refresh token rotation | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | `3` parallel RT requests → exact `1/3` winner issuing rotated `tokA2` |
| A16 | Refresh token reuse detection | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Replay of `tokA1` RT immediately revoked `tokA2` (`401`) + persisted `connect_security_events` row |
| A17 | Consent scope enforcement | Actual local execution verified | `19` valid scopes; `platform:/vault:/command:/billing:/sales:` rejected `400` |
| A18 | Revocation enforcement | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | RFC 7009 revoke + grant revoke immediately return `401` |
| A19 | Cross-client token rejection | Actual local execution verified | Code replay under `flowB.client_id` rejected `400`; cross-client revoke rejected |
| A20 | Cross-tenant isolation | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Dental A `list_leads` & SDK `listLeads` saw `Dental Patient Alpha`, zero `Fab Secret Buyer Beta` |
| A21 | Workspace membership enforcement | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Consent UI/API loads only member orgs from `organization_members` |
| A22 | Current role enforcement | Actual local execution verified | Non-founder `ownerA` received `403` on `/api/command/connect`; `founder` received `200` |
| A23 | Commercial entitlement enforcement | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Plan `api_keys` caps `1/2/5/15/30` enforced; `read_only` expired block wired |
| A24 | Concurrent quota admission | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Trial API key race `1/4`; PGlite RPC race `2/4`; Autopilot daily cap `3/8` |
| A25 | Idempotent internal mutation | Actual local execution verified | `test:integrity` (`10/10`) + unique `execution_id` attribution constraint |
| A26 | Approval binding | Actual local execution verified | `test-autopilot-v1.ts` `[8]`–`[9]` canonical SHA-256 args digest + independent approver |
| A27 | Approval replay rejection | Actual local execution verified | `test-autopilot-v1.ts` `[9]` rejects reused approvals |
| A28 | Approval expiration | Actual local execution verified | `test-autopilot-v1.ts` `[9]` rejects expired approvals |
| A29 | Revocation after planning (Step 14b) | Contract-tested | `gateway.ts` Step 14b live pre-mutation revocation check inspected & wired |
| A30 | Prompt injection containment | Contract-tested | `screenUntrustedContent` verified (`test-autopilot-v1.ts` `[21]`) + factual tool descriptions |
| A31 | Sensitive-field filtering | Actual local execution verified | `list_leads` returns minimal projections; Command never exposes raw tokens |
| A32 | Secret isolation & redaction | Actual local execution verified | `redactConnectSecrets` + `scan:secrets` (`2,340+` files, `0` hits) |
| A33 | Rate-limit enforcement | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Live HTTP `429` verified past `60 req/min` on Dev API + `5/8` PGlite bucket RPC |
| A34 | Request/response limits | Actual local execution verified | `256 KiB` req / `128 KiB` response cap (`RESPONSE_TOO_LARGE`) |
| A35 | Durable execution recovery | Actual local execution verified | `test-workforce-db-and-mcp.mjs` reclaims internal stale lease |
| A36 | Cancellation | Contract-tested | `cancel_execution` tool + REST route wired through Gateway; live hosted run pending M27 |
| A37 | Unknown-outcome quarantine | Actual local execution verified | SDK `POST 503` returns `outcomeUncertain: true` (`1` call); Workforce quarantines expired external lease |
| A38 | Accurate usage settlement | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | Unique `execution_id` constraint; `credits_attributed = 0` when delegated to Gateway |
| A39 | Account authorization & linking | Actual local execution verified | OAuth consent links real authenticated `ownerA` session to DCR client |
| A40 | Workspace onboarding (trial anti-abuse) | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | `claim_connect_trial_slot` race `1/4`; email normalization dedupe |
| A41 | Business configuration | Actual local execution verified + Real PostgreSQL verified *(PGlite)* | `configure_business` + `configure_services` persisted draft row in `connect_onboarding_sessions` |
| A42 | AI receptionist configuration | Actual local execution verified | Routed through `business.receptionist.configure` via `configure_business` / `request_onboarding_activation` |
| A43 | Synthetic receptionist verification | Actual local execution verified | `test_business_configuration` ran isolated `simulationOnly` check (`0` outbound messages) |
| A44 | CRM operations | Actual local execution verified | `list_leads` real read + `create_lead` read-only denied & approval-gated |
| A45 | Appointment operations | Contract-tested | Wired to real scheduling capabilities; full live GCal/Outlook sync pending M27 |
| A46 | Knowledge operations | Actual local execution verified | `get_knowledge_gaps` live `200`; `resolve_knowledge_gap` wired to Gateway |
| A47 | Automation configuration | Contract-tested | `generate_automation` draft-only DAG builder wired; hosted run pending M27 |
| A48 | Actual Workforce execution | Actual local execution verified | `list_ai_employees` (`200`), `list_pending_approvals` (`200`); PGlite DAG + budget ceiling verified |
| A49 | Developer SDK integration | Actual local execution verified | `@starx-flow/sdk` packed `.tgz`, installed in isolated consumer project, ran live against built server |
| A50 | Website widget integration | Actual local execution verified | `validate_widget_installation` blocked `evil.com` subdomain bypass; `guestSession.ts` `v2` + bounded `v1 → v2` upgrade verified (`6/6`) |
| A51 | ChatGPT compatibility | Hosted verification pending | `plugins/openai/` valid JSON; live ChatGPT test gated on M27 `/api/mcp` activation |
| A52 | Codex compatibility | Hosted verification pending | `codex-config.toml` + `marketplace.json` tracked; CLI not installed locally; live test pending M27 |
| A53 | Antigravity compatibility | Partial (`agy` validator PASS) | `agy plugin validate --strict`: **`0` warnings**; live hosted remote MCP test pending M27 |
| A54 | Claude & Claude Code compatibility | Externally blocked (Portal) / Partial (CLI) | `claude plugin validate`: **`0` warnings, `0` advice**; Portal requires paid plan (`₹0` cap) |
| A55 | VS Code & Copilot compatibility | Hosted verification pending | `plugins/vscode/mcp.json` valid JSON (no dedicated extension per `D-C04`); live test pending M27 |
| A56 | Cursor & Windsurf compatibility | Hosted verification pending | `plugins/cursor/mcp.json` & `plugins/windsurf/mcp_config.json` valid; live test pending M27 |
| A57 | Customer Connect authenticated controls | Actual local execution verified | Playwright authenticated `/dashboard/connect` (`desktop`/`tablet`/`mobile`, `Authorized Apps (3)`, `API Keys (1/15)`) + `/oauth/consent` |
| A58 | Command Connect authenticated controls | Actual local execution verified | Playwright authenticated `/command/connect` (`7` clients, `6` grants, `2` keys, `11` security events, `51` tools) + non-founder `403` |
| A59 | Marketplace package validation | Actual local execution verified | `34/34` packaging files tracked (including `marketplace.json`), `12/12` JSON valid, `agy` & `claude` `0`-warning pass, SDK `.tgz` verified |
| A60 | Existing production regression | Actual local execution verified (local) / Hosted pending | `lint`, `security` (`40/40`), `integrity` (`10/10`), `seo:build` (`28/28`), Workforce, Autopilot, `117`-mig replay green; hosted smoke pending M27 |

## 3. Additional Founder-Authorized Security Checks
- **Sales MCP Isolation:** `SALES_MCP_ENABLED=false` asserted in discovery `503` payload (`sales_mcp_isolated: true`) & runtime env.
- **No `SUPABASE_SERVICE_ROLE_KEY` fallback for Connect OAuth:** Verified fail-closed in `test-connect-v1.ts` `[1]`.
- **No `SUPABASE_SERVICE_ROLE_KEY` fallback for NEW Web Chat guest cookies:** Verified in `test-web-chat-session.ts` (`v2` dedicated issuance + bounded `v1 → v2` auto-upgrade + cutoff enforcement).
- **Widget CORS subdomain bypass (`example.com.evil.com`):** Fixed via `src/lib/chat/widgetCors.ts`.
- **Auth-before-JSON-parse on `/api/command/connect`:** Verified malformed JSON returns `401` before body parse.
- **Empty `search_path` on `5/5` Connect RPCs & `11/11` RLS & `0` anon/auth grants:** Verified in `test-connect-db-pglite.mjs`.
- **Exact `117` migration allowlist + SHA-256 lock:** Verified in `test-connect-db-pglite.mjs` and `test-workforce-db-and-mcp.mjs`.
- **Strict MCP SDK `additionalProperties: false` schema:** Fixed `mcpServer.ts:78`; live `injectedField` rejected.
