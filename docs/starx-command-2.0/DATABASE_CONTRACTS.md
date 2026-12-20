# StarX Command 2.0 — Database Contracts (Reassessed & Consolidated)

**Status:** `REVISED_PHASE_0_PLANNING_ONLY` — zero migrations written until founder approval.  
**Reassessment Note:** Per Section 7, we **did not** blindly keep all 22 earlier proposed tables. We **dropped/merged 2 redundant tables** (`platform_permissions`, `platform_ai_routing_config`), **reused existing authoritative tables** (`sxie_action_executions`, `distributed_rate_limit_buckets`, `campaigns`, `leads`, `demo_requests`, `sales_*`, `founding100_*`, `provider_webhook_events`, `android_releases`, `service_signing_keys`), and **added only strictly justified tables** for the previously omitted divisions (`Website & Content`, `Developer Platform`, `Executive Intelligence`).

**Net Total:** **26 justified Category A tables** across Phases 1–9 (vs 22 incomplete earlier), plus **6 additive table alterations** and **1 RLS bug fix** (`f100_campaigns_read`).  
Every new table enforces Category A: `ENABLE ROW LEVEL SECURITY; REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT ... TO service_role;`. Zero `SECURITY DEFINER` executable by `anon`/`authenticated`. Must pass `test-rbac-and-ui-security.ts:291-344`, `test-database-security-remediation.ts`, `test-migration-replay.mjs`, and PG `17.12` TCP replay.

---

## 1. Reassessment Ledger (Dropped / Merged vs Added vs Kept)

| Table | Verdict | Justification |
|---|---|---|
| `platform_permissions` | **DROPPED** | Static permission keys live in typed TS catalog (`CHECK` validated) — zero dynamic permission drift. |
| `platform_ai_routing_config` | **MERGED → `platform_config_entries`** | Reuses Div 10's unified 9-stage config lifecycle (`ai.routing.*`) instead of a duplicate versioned table! |
| `sxie_action_executions` | **EXTENDED (not duplicated!)** | Reuses existing `20261211010000` + `20261217040000` AES-256-GCM sealed approval snapshots for Div 12 Class C executive actions! |
| `distributed_rate_limit_buckets` | **REUSED (existing)** | Already exists in `20261206100000`; wire into TS rate limiter! |
| `leads`, `crm_deals`, `campaigns`, `sales_*`, `founding100_*`, `demo_requests` | **REUSED (existing)** | Zero duplicate CRM or campaign tables for Div 07. |
| `android_releases`, `provider_webhook_events`, `service_signing_keys` | **REUSED (existing)** | Zero duplicate release/webhook/PQC tables. |
| `website_content_entries`, `website_content_versions`, `website_media_assets` | **ADDED (3, Div 04)** | Zero CMS/media tables exist today (`56` static routes). |
| `marketing_content_items` | **ADDED (1 optional, Div 07, P7)** | Only if founder wants content calendar rows separate from `campaigns`; no CRM duplication. |
| `developer_api_keys` | **ADDED (1, Div 09, P6)** | Closes real `plans.ts` `api_keys` quota gap (`used: null` today). |
| `executive_threads`, `executive_messages`, `executive_reports` | **ADDED (3, Div 12, P9)** | Persistent executive conversation/briefing store; actions reuse `sxie_action_executions`. |

---

## 2. Additive Alterations to Existing Tables & RLS Fixes

1. **`public.organizations`** (Div 06): `status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','archived'))`, `suspended_at`, `suspended_by`, `suspension_reason`, `suspension_scope JSONB DEFAULT '{}'`.
2. **`public.subscription_addons`** (Div 05): `provider_subscription_id TEXT`, `billing_cycle TEXT`, `paid_amount_minor BIGINT`, partial unique indexes `uq_subscription_addons_org_order` & `uq_subscription_addons_provider_sub`.
3. **`public.invoices`** (Div 05): nullable `gross_amount_minor`, `discount_amount_minor`, `tax_amount_minor`, `provider_fee_minor`, `refunded_amount_minor DEFAULT 0`, `net_proceeds_minor`, `fx_rate_snapshot JSONB`, `commercial_receipt_id TEXT`. Existing `amount` untouched.
4. **`public.entitlement_overrides`** (Div 05): `revoked_by`, `previous_value JSONB`, `override_kind CHECK (override_kind IN ('limit','feature_flag','channel','plan_tier'))`.
5. **`public.sxie_action_executions`** (Div 12): `domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace','platform'))`, `executive_class TEXT CHECK (executive_class IN ('A','B','C','D'))`, `requested_by_actor_type TEXT NOT NULL DEFAULT 'user' CHECK (requested_by_actor_type IN ('user','ai_agent','ai_executive','system'))`.
6. **Existing Function & Data Fixes (forward-only):**
   - `public.set_manual_workspace_billing`: add `'single_platform'` to allowlist.
   - `public.business_receptionist_profiles` (`215ae89e-...`): update `"10 workspaces"` → `"5 workspaces"` (matching `plans.ts:819`).
   - **RLS FIX — `public.founding100_campaigns`:** Replace overly permissive `f100_campaigns_read ... USING (true)` (`20261207100000:506`) so ordinary customer accounts cannot enumerate draft/internal campaigns!
   - **RLS Audit — `public.audit_logs`:** Inspect callers of `"Authenticated users can insert audit logs"` (`20261126110000:512`) and tighten before relying on client-safe logs.

---

## 3. Complete List of 26 New Category A Tables (Phased)

| Phase | Division(s) | Tables (Count) | Key Purpose & Guarantees |
|---|---|---|---|
| **P1** | `11` | `platform_roles`, `platform_role_permissions`, `platform_user_roles`, `platform_audit_logs`, `command_step_up_grants`, `support_access_grants` **(6)** | Normalized 9-role RBAC (seed maps `super_admin`→`founder_owner`, `admin`→`platform_admin`); `platform_audit_logs` engine-level `BEFORE UPDATE OR DELETE` trigger; 10m step-up; max-240m support grants. |
| **P2–P3** | `01`, `06` | `command_action_items`, `command_notifications`, `command_internal_notes`, `command_saved_views` **(4)** | Deduplicated attention queue (`source_dedupe_key UNIQUE`), operator read-state inbox, polymorphic notes, reusable table view presets. |
| **P4** | `05` | `catalog_price_versions`, `commercial_offers`, `commercial_offer_redemptions`, `commercial_reconciliation_runs` **(4)** | Versioned pricing (`draft/scheduled/active/paused/withdrawn/archived`), Founding 100 bridge (`legacy_f100_campaign_id`), immutable redemptions, reconciliation snapshots. |
| **P5** | `03` | `platform_provider_credentials` **(1)** | AES-256-GCM (`enc:v1:...`), unique nonces, key version, `masked_hint`, `staged/active/grace/retired/revoked`, bounded probe status. **Zero raw secret column.** *(AI routing stored in `platform_config_entries`!)* |
| **P6** | `08`, `09` | `platform_incidents`, `platform_incident_events`, `developer_api_keys` **(3)** | 6-state incident lifecycle + append-only timeline; SHA-256 hashed developer API keys (`prefix`, `scopes[]`, `expires_at`, `revoked_at`). |
| **P7** | `04`, `07` | `website_content_entries`, `website_content_versions`, `website_media_assets`, `marketing_content_items` **(4)** | Typed slot CMS w/ immutable versions + Storage ref-count delete protection + optional content calendar (no CRM duplication!). |
| **P8** | `10` | `platform_config_entries`, `platform_config_versions`, `feature_flags` **(3)** | Unified 9-stage config lifecycle (covers `ai.routing.*`, thresholds, maintenance, policies) + immutable history + 5-scope flags. |
| **P9** | `12` | `executive_threads`, `executive_messages`, `executive_reports` **(3)** | Persistent executive threads/reports; proposals reuse extended `sxie_action_executions`. |

**Exact Verified Count:** **`28` new Category A tables** (`27` if `marketing_content_items` is deferred or merged into `campaigns` metadata — explicitly marked optional in P7!). Every single table serves a distinct, non-duplicated operational contract across the 12 divisions.

*(Full column-level DDL contracts for `website_*`, `platform_config_*`/`feature_flags`, and `executive_*` live in [WEBSITE_CONTENT_ARCHITECTURE.md](WEBSITE_CONTENT_ARCHITECTURE.md), [CONFIGURATION_LIFECYCLE_SPEC.md](CONFIGURATION_LIFECYCLE_SPEC.md), and [EXECUTIVE_INTELLIGENCE_SPEC.md](EXECUTIVE_INTELLIGENCE_SPEC.md).)*

---

## 4. Transactional RPCs
- `public.assign_platform_role(...)` / `public.revoke_platform_role(...)` — blocks self-grant & last-`founder_owner` removal.
- `public.suspend_workspace(...)` / `public.restore_workspace(...)` — atomic status + optional `fleet_emergency_stops` + audit.
- `public.withdraw_commercial_offer(...)` — atomic withdrawal preserving historical redemptions.
- `public.rotate_provider_credential(...)` — atomic `staged → active` & `active → grace` swap after probe succeeds.
- `public.publish_platform_config(...)` — optimistic-lock version check + atomic pointer swap + snapshot.
- `public.publish_website_content(...)` — atomic version pointer swap + media ref-count maintenance.
- `public.get_command_overview_metrics(p_window_days int)` — returns explicit `NULL` for unavailable metrics (never coalesces missing data to `0`).
- `public.command_search_entities(...)` — bounded, parameterized, permission-filtered search across all 10 searchable entity classes.
