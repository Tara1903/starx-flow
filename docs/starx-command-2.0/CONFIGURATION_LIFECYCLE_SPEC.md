# StarX Command 2.0 — Governed Configuration Lifecycle Specification

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
**Division:** `DIVISION 10 — PLATFORM CONFIGURATION & AUTOMATION` (`/command/platform-config`)  
**Unified Engine Principle:** Replaces separate ad-hoc config tables (merges `platform_ai_routing_config` from earlier Phase 0!) into **one** typed, versioned, auditable lifecycle engine covering platform defaults, operational thresholds, AI routing policies, trial settings, maintenance settings, notification policies, integration availability toggles, and automation schedules.

---

## 1. Mandatory Nine-Stage Lifecycle

```mermaid
flowchart LR
  D["1. Create Draft"] --> V["2. Validate (Zod + Invariants)"]
  V --> P["3. Preview / Simulate Impact"]
  P --> A["4. Authorize (RBAC + Step-Up)"]
  A --> PUB["5. Publish (Atomic TX + Version+1)"]
  PUB --> DIST["6. Distribute (Cache Bust + Signal)"]
  DIST --> VER["7. Verify (Post-Publish Read/Probe)"]
  VER --> MON["8. Monitor & Reconcile"]
  MON -. "Anomaly / Regression" .-> R["9. Restore (New Forward Version)"]
```

- **Drafts never affect production runtime.** Only `active_version_id` rows are read by runtime resolvers.
- **Optimistic Concurrency:** Every mutation requires `expectedVersion`; mismatched version returns `409 CONFIG_VERSION_CONFLICT` to prevent concurrent admin overwrites.
- **Idempotency:** Publication requests accept `Idempotency-Key` header; repeated submissions return the committed publication without incrementing version twice.

---

## 2. Database Contract (2 Core Config Tables + 1 Scoped Flag Table)

1. **`public.platform_config_entries`**
   - `key TEXT PRIMARY KEY` (namespaced: `platform.*`, `ai.routing.*`, `trial.*`, `ops.thresholds.*`, `notifications.*`, `maintenance.*`, `integrations.policy.*`, `automation.*`)
   - `domain TEXT NOT NULL`, `schema_key TEXT NOT NULL` (references strict Zod validator in `src/lib/command/configSchemas.ts`)
   - `active_version_id UUID`, `draft_version_id UUID`
   - `version INTEGER NOT NULL DEFAULT 1`
   - `is_protected_safe_default BOOLEAN NOT NULL DEFAULT false`
   - `requires_step_up BOOLEAN NOT NULL DEFAULT true`
   - `updated_at TIMESTAMPTZ`
2. **`public.platform_config_versions`** *(immutable snapshot lineage)*
   - `id UUID PK`, `config_key REFERENCES platform_config_entries(key)`, `version_number INTEGER NOT NULL`, `status TEXT NOT NULL CHECK (status IN ('draft','validated','scheduled','published','superseded','rolled_back','rejected'))`, `value JSONB NOT NULL`, `diff_redacted JSONB`, `validation_result JSONB`, `impact_preview JSONB`, `effective_at TIMESTAMPTZ`, `reason TEXT`, `created_by UUID`, `approved_by UUID`, `published_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.
3. **`public.feature_flags`** *(dedicated multi-scope targeting table)*
   - `key TEXT PRIMARY KEY`, `description TEXT`, `default_enabled BOOLEAN NOT NULL DEFAULT false`, `is_kill_switch BOOLEAN NOT NULL DEFAULT false`, `status TEXT NOT NULL CHECK (status IN ('draft','scheduled','active','paused','archived'))`, `scope_rules JSONB NOT NULL DEFAULT '[]'::jsonb` (ordered rules for `internal_user`, `workspace`, `plan`, `environment`, `global`), `effective_at TIMESTAMPTZ`, `version INTEGER NOT NULL DEFAULT 1`, `updated_by UUID`, `updated_at TIMESTAMPTZ`.
   - Flag version history also writes into `platform_config_versions` (using `config_key = 'flag.' || key` OR dedicated snapshot column) so **one** audit/rollback pattern governs both!

---

## 3. Authoritative Source Boundaries (Anti-Duplication)

| Setting | Stored Here? | Authoritative Source |
|---|---|---|
| Base plan prices (`$19`/`$29`/`$59`/`$99`), add-on SKUs, Creem product IDs | **NO** | `catalog_price_versions` / `src/lib/plans.ts` (Div 05) |
| Secret API keys & webhook signing secrets | **NO** | `platform_provider_credentials` / Vercel & GitHub secret stores (Div 03) |
| Platform roles & permissions | **NO** | `platform_roles` / `platform_role_permissions` / `platform_user_roles` (Div 11) |
| AI routing model IDs, priorities, fallbacks, timeouts, retries, reasoning caps | **YES** (`ai.routing.*`) | Validated against capability allowlists (`nvidiaModels.ts`, `geminiModels.ts`) |
| Operational thresholds (alert cutoffs, queue lag warning, grace display) | **YES** (`ops.thresholds.*`) | Validated safe min/max ranges |
| Maintenance mode (public banner, read-only toggle — **never locks out `/command` or `/api/health`**) | **YES** (`maintenance.*`) | Protected safe-default guard |
| Integration self-serve availability policy (e.g. Meta channels blocked until review approved) | **YES** (`integrations.policy.*`) | Cannot flip Meta channels to `available` unless verified approval evidence ID attached! |
| Trial default config (days = `7`, credit cap = `100`) | **Read-only mirror + gated draft** | Must propagate with `plans.ts` & commercial preview — never silently diverge! |

---

## 4. Scoped Feature Flag Evaluation Precedence
Evaluated deterministically server-side (`evaluateFeatureFlag(key, ctx)` with 15s TTL + immediate version-bump invalidation):
1. `is_kill_switch === true && active === false` → **`false`** (absolute stop)
2. Explicit `internal_user` rule matching `userId`
3. Explicit `workspace` rule matching `organizationId`
4. Explicit `plan` rule matching verified `planId`
5. Explicit `environment` rule matching `APP_ENV` (`production | preview | local`)
6. Explicit `global` rule
7. `default_enabled` (fail-safe default if DB unreachable!)

---

## 5. Cache Distribution & Invalidation Contract
- Every runtime config/flag resolver keeps a **short-TTL (15–30s) in-memory snapshot** keyed by `globalConfigVersion` (fetched via cheap single-row check or Postgres timestamp).
- Publication immediately calls `invalidateConfigCache(key)` in the handling instance AND `revalidateTag('platform-config')` for Next.js RSC caches.
- **No multi-instance stale-config blind spot > 30s**; critical kill switches (`fleet_emergency_stops`, `executive.autonomy_paused`, `ai.routing.disabled`) read directly from DB on every dispatch!

---

## 6. Hard Safety Boundaries
- **NO** arbitrary SQL editor.
- **NO** unrestricted shell / CLI command runner.
- **NO** arbitrary JavaScript evaluation (`eval`, `new Function`).
- **NO** generic raw database table CRUD editor.
- Protected invariants cannot be disabled (`auth.require_jwt`, `audit.enabled`, `health.endpoint_enabled`, `command.lockout_guard`, `meta.require_approval_for_self_serve`).
