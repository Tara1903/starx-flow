# StarX Agentic Workforce V1 — Commercial & Resource Policy Proposal

**Status:** Milestone 00 — **NO NEW CHARGES OR PRICING ACTIVE.** Zero changes to customer billing without explicit founder approval.  
**Additional Expenditure Authorized:** **`₹0`**

---

## 1. Preserved Existing Commercial Baseline (Phase 1–3)

| Item | Existing Production Contract | Phase 4 Action |
|---|---|---|
| Interactive AI turn billing | Flat `1 credit/turn` | **PRESERVED UNCHANGED.** |
| Proactive monitoring, investigations & eligible recovery | Non-billable to customers (bounded by global + org monthly caps & UTC RPCs) | **PRESERVED UNCHANGED.** |
| Existing plan `ai_agents` limits (`src/lib/plans.ts`) | `trial: 1`, `single_platform: 3`, `starter: 5`, `growth: 15`, `pro: 30`, `free: 1` | **PRESERVED UNCHANGED** (see D-05 seed reconciliation). |
| Existing plan `active_workflows` limits | `trial: 3`, `single_platform: 10`, `starter: 25`, `growth: 100`, `pro: 250`, `free: 3` | **PRESERVED UNCHANGED.** |
| Platform / Internal Founder Workforce | Non-revenue internal scope (`domain_scope='platform'`) | **Zero fake paying subscriptions or revenue.** |
| Provider stack | Existing NVIDIA Lightning (default) + Gemini Flash-Lite (fallback) | **Zero new paid model providers.** |

## 2. Anti-Bypass Multi-Agent Resource Accounting

Multi-agent execution MUST NOT bypass customer credit/plan caps:
- Every LLM synthesis step inside a supervisor, specialist, or evaluator reserves conservative pre-inference tokens via `computeConservativeTokenReservation()` (Phase 3 `1f794e7` logic, reused verbatim) and hits `admit_autopilot_provider_inference` atomically!
- Every tool/external call reserves & attributes usage across **7 hierarchical dimensions** (`global`, `organization`, `workspace`, `team`, `agent`, `objective`, `execution`) in `workforce_budget_policies` + `autopilot_usage_attribution`.
- **Audit fix F-04:** Fix `budgetController.ts:337-343` where `roleUsage` currently sums ALL org rows instead of filtering by `agent_role_key`.
- **Measured consumption vs actual provider expenditure:** UI and Command commercial reports explicitly label `measured_credits` (internal quota units) vs `estimated_provider_tokens` vs `actual_provider_invoice_usd` (`unavailable` unless reconciled from provider billing dashboard — never fabricated!).

## 3. Proposed Safe Default Resource Ceilings (`₹0` Protection)

| Scope Level | Monthly Credits (Background) | Monthly Provider Requests | Monthly Provider Tokens | Max Concurrent Tasks | Max Retries / Node | Max Delegation Depth | External RPM |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Global (Platform Guard)** | `10,000` (existing) | `20,000` (existing) | `20,000,000` (existing) | `5` | `3` | `3` (hard `5`) | `120` |
| **Workspace Default (Org)** | `500` (existing) | `2,000` (existing) | `2,000,000` (existing) | `3` | `3` | `3` | `30` |
| **Team Default** | `250` | `800` | `800,000` | `2` | `2` | `3` | `20` |
| **Single Agent Default** | `100` | `400` | `400,000` | `1` | `2` | `2` | `15` |
| **Single Task Graph Run** | `25` | `30` | `120,000` | `3` parallel nodes | `2` | `3` (`max 25` nodes) | `15` |

*(All values configurable by Founder in Command 2.0; child ceilings NEVER exceed parent ceilings!)*

## 4. Realistic Workload Resource Estimates (Free/Current Tier Sizing)

| Scenario | Approx. LLM Calls | Est. Tokens (in+out) | Tool / External Calls | Expected Wall-Clock (Bounded Steps) |
|---|---:|---:|---:|---|
| Single deterministic check (stale leads / order status / no work) | `0` | `0` | `1` DB read | `50–250ms` |
| NL Agent Builder draft generation (preview) | `1` | `1,500–3,000` | `0` | `3–9s` (NVIDIA SSE) |
| 3-step sequential team run (Qualify → Quote → Schedule Check) | `2–3` | `4,000–9,000` | `3–5` internal | `10–25s` across 1–2 cron/step ticks |
| 6-step Fabrication cross-app workflow (incl. approval pause) | `3–5` | `8,000–16,000` | `6–8` (internal + Sheets/Cal) | Pauses cleanly at approval; active work `< 30s` |
| 100 active workspaces idle proactive scan (zero work) | `0` | `0` | `100` SQL index scans | `< 5s` total (zero-work skip!) |
| 10 active Level 5 orgs × 20 investigations/month | `200` | `~600K–1.2M` | `~400` | Well inside `20M` global ceiling (`~6%`) |

## 5. Seeded Fleet vs Plan Limit Proposal (Decision D-05)
- **Observed bug/tension (F-10):** `AgentFleetService.ensureDefaultFleet()` inserts `4` legacy agents (`receptionist`, `appointment`, `sales`, `support`), while `trial` allows `ai_agents: 1` and `single_platform: 3`.
- **Recommended Option A (zero disruption):** Do NOT delete/block existing workspaces' legacy 4 agents; introduce `is_custom_billable_slot` (default `false` for grandfathered core templates, `true` for newly created custom/Workforce-promoted agents) and enforce `plan.limits.ai_agents` strictly on newly created/promoted Workforce agents — while keeping `max_concurrent_tasks` and monthly provider budgets strictly capped per plan.
- **Alternative Option B:** Count ALL active agents strictly against `ai_agents` (requires deactivating 3 of 4 default agents on `trial` — may confuse existing trial onboarding).
- **Future optional monetization (NOT activated in Phase 4):** Dedicated Workforce add-on packs or higher team/MCP server quotas — documented as configurable entitlement hooks only, awaiting separate founder approval.
