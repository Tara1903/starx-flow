# StarX Command 2.0 — Master Requirements (Definitive Revision)

**Program Status:** `REVISED_PHASE_0_PLANNING_ONLY` — awaiting explicit founder approval before Phase 1.  
**Supersedes:** Earlier reconstructed 12-area Phase 0 draft (all verified repository audits, security findings, commercial findings, and evidence preserved intact).  
**Repository:** `c:/Web Apps/starx-flow` (`Tara1903/starx-flow`)  
**Current Branch / Local HEAD:** `feat/backend-final-completion` @ `1e2a686` (`2` commits ahead of `origin/main` `f7a52a1`; local `main` at `cfac205`)  
**Live Production Release:** `f7a52a1ac5782ab4154f3b3424ea4cedf8baf822` · Vercel `dpl_nytxTj4nU6ZkxdVUknscojmNM9MV` · `https://starx-flow.runs-on.dev/`  
**Additional Expenditure Authorization:** `₹0` (zero new paid services, subscriptions, or upgrades)  
**Target Quality Gate:** Evidence-based weighted score `>= 9.7 / 10` (never `10 / 10`; cannot override any failed mandatory gate).

---

## 1. Product Vision

StarX Command 2.0 is the **founder's unified digital headquarters** — the centralized operating system for managing the entire StarX Flow company, product, AI infrastructure, website, growth operations, and commercial ecosystem. It is **not** merely a redesigned admin dashboard or database viewer.

Where external providers impose unavoidable restrictions (e.g., Meta App Review, Supabase Pro+ HIBP, Vercel root env vars, Metricool external-only tool), StarX Command exposes clear status, diagnostics, and authorized controls rather than pretending those limits do not exist.

---

## 2. Protected Production Baseline (Verified 2026-12-20)

| Baseline Capability | Evidence Reference | Protection Rule |
|---|---|---|
| NVIDIA Nemotron 3.5 Lightning (`nvidia/nemotron-3.5-lightning-30b-a3b`) | `src/lib/ai/nvidiaModels.ts:2`, receipt `36103cfa-01ff-40d7-b721-a3818d16b893` | Preserve default routing, bounded reasoning, explicit `stream: false` JSON path, inactive Bolt option. |
| Gemini generation, fallback & embeddings | `src/lib/ai/geminiModels.ts:1-3`, receipt `5dba94c4-2341-4cb2-99e8-542b96eba4ee` | Preserve `gemini-flash-lite-latest`, `gemini-embedding-001` (768-dim), `sxie-conflict-guard`. |
| Native provider tool calling & structured JSON | Receipt `2791b228-2ceb-46dd-bb65-c3b32e333569` (2 NVIDIA 200s, 1 `lookupCustomer`) | Preserve `DURABLE_FLEET_TOOLS` allowlist, Zod schemas, `beforeTool()` fence. |
| Provider SSE streaming (distinguished!) | Direct NVIDIA 4-frame SSE probe (346 ms, 30 tokens) | **Do not confuse** verified provider-level SSE with `ModelGateway.stream()` buffered 48-char slicing deficiency (`modelGateway.ts:258`). |
| Scheduled Fleet execution & settlement | Job `7a65c712-12a8-4d94-9d75-f5ab84989464`, **2,634 provider tokens**, receipt `daffe758-b8fd-4a02-8ecc-4b6434d3feb9` | Preserve single-claim idempotency, `fleet_begin_execution`, `settle_fleet_execution`. |
| Live billing & flat 1-credit policy | `src/lib/plans.ts` (`$0`/7d, `$19/$190`, `$29/$290`, `$59/$590`, `$99/$990`), SQL `20261219020000`–`030000` | Preserve flat **1 credit/turn** customer charging policy unless founder separately authorizes change; keep internal token-cost telemetry separate. |
| Automated production release | GitHub Actions `50602666837` (`check.yml` 35 node checks + `vercel-deploy.yml`) | Preserve `vercel@65.14.0`, Node 24 PQC check, `deploymentEnabled.main: false`. |
| Database & migrations | Supabase `iotuxpcqewdzvqzncpad` (`PG 17.6`), `57` hosted ledger entries, `97` local SQL files | Additive forward-only migrations; never replay mismatched old IDs or modify `docs/audit/`. |
| TypeScript SXIE runtime & auth | `src/lib/sxie/native/wave1.ts:24-27`, `otpService.ts`, `passkey.ts` | Keep TypeScript default; preserve **8-character OTP** and passkey auth. |
| Live assets & restrictions | Owner org `215ae89e-...` (Google/Outlook), reviewer org `16d2ff94-...`, paused customer outreach | Never disconnect live tokens, alter reviewer exemption, or send unapproved customer outreach. |

---

## 3. Exactly Twelve Primary Operational Divisions

*(Supersedes the previous 12-area list; zero merges, omissions, or reductions.)*

| # | Official Division Name | Route | Companion Spec |
|---:|---|---|---|
| `01` | **Global Command Center** | `/command` | [DIVISION_CAPABILITY_MATRIX.md](DIVISION_CAPABILITY_MATRIX.md) |
| `02` | **Intelligence Control** | `/command/intelligence-control` | [DIVISION_CAPABILITY_MATRIX.md](DIVISION_CAPABILITY_MATRIX.md) |
| `03` | **Secure Credential Vault** | `/command/vault` | [WORKFLOW_SPECIFICATIONS.md](WORKFLOW_SPECIFICATIONS.md) |
| `04` | **Website & Content** | `/command/website` | [WEBSITE_CONTENT_ARCHITECTURE.md](WEBSITE_CONTENT_ARCHITECTURE.md) |
| `05` | **Commercial & Financial** | `/command/commercial` | [DATABASE_CONTRACTS.md](DATABASE_CONTRACTS.md) |
| `06` | **Customer & Workspace** | `/command/customers` | [WORKFLOW_SPECIFICATIONS.md](WORKFLOW_SPECIFICATIONS.md) |
| `07` | **Growth, Sales & Marketing** | `/command/growth` | [DIVISION_CAPABILITY_MATRIX.md](DIVISION_CAPABILITY_MATRIX.md) |
| `08` | **Infrastructure & Reliability** | `/command/infrastructure` | [WORKFLOW_SPECIFICATIONS.md](WORKFLOW_SPECIFICATIONS.md) |
| `09` | **Integration & Developer Platform** | `/command/integrations` | [API_CONTRACTS.md](API_CONTRACTS.md) |
| `10` | **Platform Configuration & Automation** | `/command/platform-config` | [CONFIGURATION_LIFECYCLE_SPEC.md](CONFIGURATION_LIFECYCLE_SPEC.md) |
| `11` | **Security, Governance & Compliance** | `/command/security` | [PERMISSION_MATRIX.md](PERMISSION_MATRIX.md) |
| `12` | **StarX Executive Intelligence** | `/command/executive` | [EXECUTIVE_INTELLIGENCE_SPEC.md](EXECUTIVE_INTELLIGENCE_SPEC.md) |

Full requirement-by-requirement traceability is maintained in [REQUIREMENTS_TRACEABILITY_MATRIX.md](REQUIREMENTS_TRACEABILITY_MATRIX.md).

---

## 4. Non-Negotiable Architecture & Safety Constraints

1. Unified founder experience with **one identity** (`Supabase Auth`), uniting Platform Administration (**Domain B**) and StarX Flow's Command Workspace (**Domain A** internal ops) as **strictly separate security domains**.
2. Zero duplicate CRM, inbox, tasks, calendar, sales, approval ledger, or job orchestration engines.
3. No fake data, fabricated analytics, simulated curves, or placeholder controls. Unavailable data renders `Unavailable`, never `0`.
4. No plaintext secret exposure; root infrastructure secrets stay in Vercel/GitHub secret stores.
5. No arbitrary SQL editor, unrestricted shell, arbitrary JS execution, or unrestricted raw DB table editing.
6. No unrestricted AI authority: Class A/B/C/D tool governance; **model can never approve its own restricted actions**; prompt injection cannot escalate privileges.
7. Preserve existing customer functionality, flagship 3D external website, `feat/external-site-redesign`, `docs/audit/`, unrelated dirty files, flat 1-credit charging policy, paused customer outreach, and **8-character OTP**.
8. `₹0` additional expenditure target; zero real customer charges/refunds during testing.
9. Explicit `Discover → Inspect → Validate → Authorize → Preview impact → Confirm → Execute → Verify → Audit → Report outcome` lifecycle on every operational workflow.
