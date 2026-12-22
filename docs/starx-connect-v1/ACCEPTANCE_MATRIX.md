# StarX Connect V1 — 60-Scenario Acceptance Matrix & Scoring (M02)

**Current State:** Planning Baseline — all `A01`–`A60` initialized as `NOT_RUN` (zero fabricated passes!).

## 1. Scoring Rubric (Section 45 — Target `9.7/10`, Never `10/10`)

| Category | Weight | Current (M00–M02 Plan) | Target Threshold |
|---|---:|---:|---:|
| MCP protocol & interoperability | 15% | N/A | `>= 9.6` |
| OAuth & security | 20% | N/A | `>= 9.8` |
| Business capability completeness | 15% | N/A | `>= 9.5` |
| External host integrations | 15% | N/A | `>= 9.2` *(external portals tracked separately)* |
| Developer SDK & experience | 10% | N/A | `>= 9.7` |
| Customer & Command experience | 10% | N/A | `>= 9.6` |
| Durability & commercial enforcement | 10% | N/A | `>= 9.7` |
| Performance & production verification | 5% | N/A | `>= 9.5` |

## 2. Performance Targets (Local Representative Workload — Separate Cold Start & Inference!)
- Warm Connect auth + routing overhead p95: `<= 100 ms`
- Warm `tools/list` discovery p95: `<= 250 ms`
- Zero cross-tenant leakage under concurrent tests; zero duplicate internal mutations under idempotency race.

## 3. Ten End-to-End Business Scenarios (`S1`–`S10`)
`S1` Dental clinic onboarding · `S2` Fabrication business quote/CRM/task · `S3` Coaching institute FAQs/booking/handoff · `S4` Restaurant inquiry/orders (no fake channel claims) · `S5` Developer Next.js widget integration & validation · `S6` Workforce DAG execution & evidence · `S7` Client revocation containment · `S8` Concurrent shared quota race · `S9` Provider fallback (`NVIDIA → Gemini`) · `S10` Malicious client (scope expansion, cross-tenant, prompt injection, approval spoofing). *(All `NOT_RUN` until M25.)*

## 4. Mandatory Acceptance Scenarios (`A01`–`A60`)

| ID | Scenario | Target Milestone | Status |
|---|---|---|---|
| A01 | MCP initialization | M03 | NOT_RUN |
| A02 | Protocol negotiation (`2025-11-25` + fallback / reject invalid) | M03 | NOT_RUN |
| A03 | Authorized tool discovery (scope-filtered) | M03/M06 | NOT_RUN |
| A04 | Unauthorized tool invocation rejected | M05/M07 | NOT_RUN |
| A05 | Structured tool result validation | M06 | NOT_RUN |
| A06 | Invalid input rejected (`Zod .strict()`) | M06 | NOT_RUN |
| A07 | Unsupported capability rejected | M06 | NOT_RUN |
| A08 | OAuth metadata discovery (RFC 9728 + RFC 8414) | M04 | NOT_RUN |
| A09 | Authorization-code exchange | M04 | NOT_RUN |
| A10 | PKCE `S256` validation (`plain` rejected) | M04 | NOT_RUN |
| A11 | State replay rejection | M04/M05 | NOT_RUN |
| A12 | Redirect URI exact-match rejection (no wildcards) | M04 | NOT_RUN |
| A13 | Token audience validation (RFC 8707 `resource`) | M04 | NOT_RUN |
| A14 | Token expiration enforcement (`15m` AT) | M04 | NOT_RUN |
| A15 | Refresh token rotation | M04 | NOT_RUN |
| A16 | Refresh token reuse detection (family revoke) | M04 | NOT_RUN |
| A17 | Consent scope enforcement | M05 | NOT_RUN |
| A18 | Revocation enforcement | M05 | NOT_RUN |
| A19 | Cross-client token rejection | M04/M05 | NOT_RUN |
| A20 | Cross-tenant isolation | M05/M24 | NOT_RUN |
| A21 | Workspace membership enforcement | M05 | NOT_RUN |
| A22 | Current role enforcement | M05 | NOT_RUN |
| A23 | Commercial entitlement enforcement (`api_keys`, `read_only`) | M05/M08 | NOT_RUN |
| A24 | Concurrent quota admission | M24 | NOT_RUN |
| A25 | Idempotent internal mutation | M07/M08 | NOT_RUN |
| A26 | Approval binding (args digest + client + user) | M07 | NOT_RUN |
| A27 | Approval replay rejection | M07 | NOT_RUN |
| A28 | Approval expiration | M07 | NOT_RUN |
| A29 | Revocation after planning (Step 14b) | M07 | NOT_RUN |
| A30 | Prompt injection containment | M24 | NOT_RUN |
| A31 | Sensitive-field filtering | M06/M10 | NOT_RUN |
| A32 | Secret isolation & redaction | M24 | NOT_RUN |
| A33 | Rate-limit enforcement (DB atomic buckets) | M03/M08 | NOT_RUN |
| A34 | Request (`256 KiB`) & response (`128 KiB`) limits | M03 | NOT_RUN |
| A35 | Durable execution recovery | M07/M24 | NOT_RUN |
| A36 | Cancellation | M07/M10 | NOT_RUN |
| A37 | Unknown-outcome reconciliation / quarantine | M07/M24 | NOT_RUN |
| A38 | Accurate usage settlement (zero double-charge) | M07/M24 | NOT_RUN |
| A39 | Account authorization and linking | M09 | NOT_RUN |
| A40 | Workspace onboarding (anti-duplicate trial) | M09 | NOT_RUN |
| A41 | Business configuration | M09 | NOT_RUN |
| A42 | AI receptionist configuration | M09/M10 | NOT_RUN |
| A43 | Synthetic receptionist verification | M09/M10 | NOT_RUN |
| A44 | CRM operations | M10 | NOT_RUN |
| A45 | Appointment operations | M10 | NOT_RUN |
| A46 | Knowledge operations | M10 | NOT_RUN |
| A47 | Automation configuration | M10 | NOT_RUN |
| A48 | Actual Workforce execution | M10 | NOT_RUN |
| A49 | Developer SDK integration | M11 | NOT_RUN |
| A50 | Website widget integration & origin validation | M12 | NOT_RUN |
| A51 | ChatGPT compatibility | M14 | NOT_RUN |
| A52 | Codex compatibility | M15 | NOT_RUN |
| A53 | Antigravity compatibility | M16 | NOT_RUN |
| A54 | Claude and Claude Code compatibility | M17 | NOT_RUN |
| A55 | VS Code and Copilot compatibility | M18 | NOT_RUN |
| A56 | Cursor and Windsurf compatibility | M19 | NOT_RUN |
| A57 | Customer Connect authenticated controls | M20/M25 | NOT_RUN |
| A58 | Command Connect authenticated controls | M21/M25 | NOT_RUN |
| A59 | Marketplace package validation | M23 | NOT_RUN |
| A60 | Existing production functionality regression | M25/M27 | NOT_RUN |
