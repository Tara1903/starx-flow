# StarX Command 2.0 — Architecture Decision Log (Reassessed ADR-001 to ADR-014)

**Status:** `APPROVED_FOR_EXECUTION` (2026-12-20) — Founder approved Revised Phase 0 plan with final architectural decisions recorded below.

---

### ADR-001 — Domain B Route Namespace (`/command` + `/api/command/*`) — **REAFFIRMED**
- Keep `/command` (12 exact divisions) and `/api/command/*`; keep `/api/admin/*` backward-compatible (fixing P0 bugs in P1) and add a feature-flagged redirect `/admin → /command` once parity is verified. Reuses `/dashboard/sales` backend under Div 07 (`/command/growth`).

### ADR-002 — Dedicated Immutable `platform_audit_logs` — **REAFFIRMED**
- Keep `audit_logs` & `GET /api/admin/audit` intact (`tests/test-admin-audit.ts:27`); add Category A `platform_audit_logs` (nullable `target_organization_id`, `BEFORE UPDATE OR DELETE` trigger, zero client access) + federated explorer over `sales_audit_logs`, `android_release_audit_logs`, `service_key_audit_logs`.

### ADR-003 — Spatial Command Typography & Color Tokens — **APPROVED (Geist + Geist Mono Scoped to Command)**
- **Founder Decision (2026-12-20):** Load **`Geist`** (`next/font/google`) alongside existing **`Geist_Mono`** (`--font-sx-mono`) scoped strictly to `/command/**`, preserving existing graphite/emerald foundations (`liquid-emerald.css`, `consoleSurface.ts`), light/dark themes, and customer/external-website typography with zero global font overhead.

### ADR-004 — 9-Role Permission RBAC & 5-Taxonomy Separation — **REAFFIRMED & EXPANDED**
- Expanded to explicitly separate **5** taxonomies (`platform`, `workspace`, `sales`, `AI execution`, `service`) and cover Div 04 (`website.*`), Div 07 (`growth.*`), Div 09 (`developer.*`), Div 10 (`automation.*`), Div 12 (`executive.*`). Dropped redundant `platform_permissions` table (typed TS catalog + CHECK constraints).

### ADR-005 — Next.js 16 `src/proxy.ts` + Multi-Layer Enforcement — **REAFFIRMED**
- Verify Next.js `16.4.6` `proxy.ts` convention in `node_modules/next/dist/docs/` prior to P1 coding. Header hardening, `x-correlation-id`, fast redirect; authoritative checks in RSC layout + API handlers.

### ADR-006 — Dual-Tier Secure Credential Vault (Div 03) — **APPROVED WITH SECURITY REQUIREMENTS**
- **Founder Decision (2026-12-20):** Tier 1 encrypted runtime AI/email credentials using AES-256-GCM (`enc:v1:...`), unique CSPRNG nonces, encryption-key separation (root key never stored alongside ciphertexts), key versioning, master-key rotation, restricted server decryption, transactional activation, concurrency lock, bounded probe validation, `grace` rollback, redacted audit. Tier 2 root infrastructure secrets remain strictly in Vercel/GitHub secret stores.

### ADR-007 — Unified Catalog/Offers Reusing `plans.ts` & `founding100_*` — **REAFFIRMED & STRENGTHENED**
- Added fix for newly discovered `f100_campaigns_read` overly permissive RLS (`USING (true)`, `20261207100000:506`). Founding 100 remains unpublished unless founder authorizes; webhook bridge connected persistently.

### ADR-008 — Preserve Flat 1-Credit Charging Policy — **REAFFIRMED (Matches Definitive Spec Section 2)**
- Live SQL (`20261219020000`/`030000`) flat **1 credit/turn** policy stays untouched unless separately authorized. Update `AI_REFERENCE_COSTS` strictly for **internal estimated AI infrastructure expenditure**, clearly separated from customer billing!

### ADR-009 — Explicit MB Unit Labels (MiB vs MB) — **REAFFIRMED**
- Do not retroactively shrink customer storage quotas; show exact unit semantics in Div 05.

### ADR-010 — TypeScript SXIE Default & Deprecated Edge Functions — **REAFFIRMED**
- Keep TypeScript default (`wave1.ts:24-27`); flag legacy Edge functions (`ai-processor`, `process-queue`, `stripe-webhook`) as `deprecated_ungoverned`.

### ADR-011 — `₹0` Additional Expenditure & External Constraints — **REAFFIRMED**
- Reuse `distributed_rate_limit_buckets` (no Redis), PG/Vercel logs (no Sentry/Datadog), owner-declined HIBP documented honestly w/ compensating controls. Zero real charges/refunds in testing.

### ADR-012 — Hybrid Typed-Slot Overlay CMS for Division 04 — **APPROVED**
- **Founder Decision (2026-12-20):** Typed JSON/Markdown slots with compile-time TSX fallback, protecting 3D WebGL, scroll choreography, and `feat/external-site-redesign`. Supports drafts, preview, publish, rollback, media ref-guard, SEO/AEO/GEO/LLMO, truthful validation; **zero** unrestricted HTML/JS.

### ADR-013 — **NEW:** Merge AI Routing Into Div 10 Unified Config Engine (`platform_config_entries`)
- **Context:** Reassessing earlier 22 tables showed `platform_ai_routing_config` duplicated Div 10's versioned config lifecycle.
- **Decision:** Drop `platform_ai_routing_config`; store validated `ai.routing.*` configs in `platform_config_entries` + `platform_config_versions`.

### ADR-014 — Reuse `public.sxie_action_executions` for Division 12 Approvals — **APPROVED**
- **Founder Decision (2026-12-20):** Extend `sxie_action_executions` (`domain_scope`, `executive_class`, `requested_by_actor_type`) with sealed snapshots, deterministic auth, anti-self-approval, and full audit — zero redundant approval ledger.

### ADR-015 — `ModelGateway.stream()` Genuine Streaming Implementation — **APPROVED**
- **Founder Decision (2026-12-20):** Replace buffered 48-char slicing with genuine provider-backed incremental SSE streaming (disconnect/abort, backpressure, error/timeout propagation, token accounting, settlement consistency, no duplicate charging, tool/JSON compat). Preserve direct NVIDIA/Gemini streaming; explicitly label non-streaming modes instead of simulating SSE.

### ADR-016 — Metricool Integration-Ready (`not_integrated`) & Conditional Marketing Table — **APPROVED**
- **Founder Decision (2026-12-20):** Include marketing content planning in Division 07 (`marketing_content_items` only where existing tables fall short). Provide integration-ready Metricool adapter/connection architecture marked strictly `not_integrated` / disconnected until valid auth & real connectivity exist (`₹0` spend).
