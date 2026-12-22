# StarX Connect V1 — Commercial & Resource Policy (M02)

**Additional Expenditure:** **`₹0`**  
**Pricing Changes:** **NONE.** No new Connect subscription tiers, API fees, or add-on charges introduced without explicit founder approval.

---

## 1. Preserved Canonical Entitlements (`src/lib/plans.ts`)

| Plan | Price | Workspaces | AI Agents | **`api_keys` (Enforced in Connect!)** | Monthly AI Credits |
|---|---|---:|---:|---:|---:|
| **Trial (7-day, once per owner via `connect_trial_ledger`)** | `$0` | `1` | `1` | **`1`** | `100` (non-renewable) |
| **Single Platform** | `$19/mo` (`$190/yr`) | `1` | `3` | **`2`** | `2,000` |
| **Starter** | `$29/mo` (`$290/yr`) | `1` | `5` | **`5`** | `4,000` |
| **Growth** | `$59/mo` (`$590/yr`) | `3` | `15` | **`15`** | `10,000` |
| **Pro** | `$99/mo` (`$990/yr`) | `5` | `30` | **`30`** | `20,000` |

## 2. Anti-Bypass & Zero Double-Charging Rules
1. **Entitlement Enforcement:** External requests pass through `loadOrganizationEntitlements()` + `enforceEntitlement()` — `read_only`/expired workspaces block mutations (`402`/`403`) cleanly while allowing read inspection.
2. **Trial Anti-Abuse:** `create_workspace` via Connect checks `connect_trial_ledger` (HMAC-SHA256 normalized verified email) — zero duplicate free trials!
3. **Zero Double-Charging:** `connect_usage_attribution.execution_id` is `UNIQUE`. When a Connect call delegates to Autopilot/Workforce `executeCapability()`, credits are reserved/settled **once** by `budgetController.ts` (Connect logs attribution metadata with `credits_attributed: 0` when delegating so totals are never summed twice!).
4. **Shared Rate Limits (DB-backed, `connect_rate_limit_buckets`):**
   - DCR `/register`: `10 req / min / IP`
   - OAuth `/token`: `30 req / min / client+IP`
   - MCP / REST read: `120 req / min / org` (plan-scaled in M24 if needed)
   - MCP / REST write: `30 req / min / org`
   - Widget `/api/chat`: `30 req / min / IP` (replaces serverless-broken in-memory map!)
5. **Non-Billable Internal Ops:** Schema discovery (`tools/list`), `get_platform_capabilities`, `get_subscription_plans`, `get_onboarding_status`, health/diagnostics, and revocation are non-billable (still rate-limited!).
6. **Provider Token Caveat (Carry-Forward):** `computeConservativeTokenReservation()` remains a `3 chars/token` heuristic until strengthened in Phase 6/8; Connect caps prompt/context size and enforces timeouts so free/configured provider capacity is never treated as unlimited.
7. **Future Commercial Proposal (Non-Binding, NOT Implemented):** Post-launch optional Developer Pro add-on (higher RPM / webhook egress / dedicated OAuth partner SLA) may be evaluated after adoption metrics justify it.
