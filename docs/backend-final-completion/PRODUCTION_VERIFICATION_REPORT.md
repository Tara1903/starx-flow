# Production Verification Report

**Database Target:** Hosted Supabase `iotuxpcqewdzvqzncpad` (`StarX`, PostgreSQL 17.6+)
**Canonical Production Domain Verified:** `https://starx-flow.runs-on.dev` (promoted from `d70f2f6`+ / `dpl_DwiumHnjTerD9e9WXV1ZxfTZUSaZ`)
**Latest Ready Production Deployment Verified (`c10ea16`):** `https://starx-flow-ko12swpo6-tarasinghsikh1903-9152s-projects.vercel.app` (`dpl_AMarxosz1JjK2Rcj7MXFTLrrsoVS`, Ready Production, Node `24.x`, `8192 MiB`)
**Synthetic Isolated Workspace:** `d0f2253c-e660-4e6d-84b4-bae7c4f3997a` (`starx-acceptance-d806dd31@example.com`, zero customer data touched; existing owner `google_calendar` row in `connected_accounts` preserved untouched)

## 1. Hosted Database Migration & Advisor Verification (`iotuxpcqewdzvqzncpad`)
- **Applied Forward Migration:** `20261218010000_sxie_canonical_high_conflict_severity.sql` applied atomically and recorded in `supabase_migrations.schema_migrations`.
- **Conflict Remediation Readback:** Open conflicts on `workspace_knowledge_conflicts` transitioned cleanly from `1 medium / 0 high` before migration to **`3 high / 0 medium`** after canonical normalization (`pricing.a-consultation` + two cross-article `pricing.consultation` pairs).
- **Supabase Security Advisor:** **0 critical security errors**; only 2 external/platform warnings remain (`extension_in_public` for `pg_net`, `auth_leaked_password_protection`).

## 2. Direct Canonical Domain Verification (`https://starx-flow.runs-on.dev/`)
*(All HTTP calls below were executed directly against `https://starx-flow.runs-on.dev/` after owner promotion of `d70f2f6`+.)*

| Endpoint / Scenario | HTTP Status | Observed Behavior | Result |
|---|---|---|---|
| `GET /api/health` (cold / warm) | `200` / `200` | `database: "configured"`, `ai: "ready"`, `email: "configured"`, `nodeMajor: 24`, `pqcRuntimeSupported: true` (`1058.9ms` / `502.62ms`) | `PASS` |
| `GET /api/email/preview?type=otp` (anon) | `401` | Confirms `starx-flow.runs-on.dev` serves `d70f2f6`+ fail-closed guard | `PASS` |
| `GET /api/orders` / `POST /api/ai/sandbox` (anon) | `401` / `401` | Rejects unauthenticated callers | `PASS` |
| `POST /api/whatsapp/webhook` (no HMAC) / Twilio voice | `403` / `503` | Fail-closed WA HMAC; Twilio returns `DEFERRED_FEATURE` | `PASS` |
| Cross-tenant header (`11111111-...`) on `conflicts`, `orders`, `analytics/summary` | `403` / `403` / `403` | Strict selected-workspace tenant boundary enforced | `PASS` |
| `GET /api/sxie/conflicts` (synthetic owner) | `200` | Lists `3` open `high`-severity conflicts | `PASS` |
| `POST /api/ai/sandbox` (`"What is the consultation fee?"`) | `200` | `model: "sxie-conflict-guard"`, `requiresHumanHandoff: true`, `2201.82ms`, zero `$42`/`$45` leaked | `PASS` |
| `POST /api/ai/sandbox` (`"¿Cuánto cuesta una consulta?"`) | `200` | `model: "sxie-conflict-guard"`, `requiresHumanHandoff: true`, `1794.79ms`, Spanish conflict abstention | `PASS` |
| `POST /api/ai/sandbox` (`"How much is a follow-up visit?"`) | `200` | Live NVIDIA NIM (`nvidia/nemotron-3.5-bolt-e4b`), `2800.8ms`, cites `$25` | `PASS` |
| Ephemeral Gemini ingest + cleanup + `/api/integrations/health?probe=true` | `200` | `prodGeminiEmbeddingStatus: "LIVE_EMBEDDING_PRESENT"`; `google_gemini` `verified` (`gemini-3.8-flash` reachable) | `PASS` |
| `GET /api/integrations/google/oauth/authorize` & `microsoft/oauth/authorize` | `200` / `200` | Returns valid signed OAuth URLs (`accounts.google.com` w/ `calendar.events`; `login.microsoftonline.com` w/ `Calendars.ReadWrite`) + binding cookies | `PASS` |
| `GET /api/integrations/calendar?includeEvents=true` (isolated org) | `200` | Returns `connected: false`, `calendarsCount: 0` (owner's `connected_accounts` row untouched) | `PASS` |
| Core Authenticated APIs (`orders`, `tasks`, `team`, `analytics/summary`, `gdpr/export`, `knowledge`, `knowledge/gaps`, `email/preview`) | `200` | All endpoints returned `200 OK` on canonical domain with synthetic workspace header | `PASS` |

## 3. Creem Billing API & Updated `c10ea16` Production Deployment (`ko12swpo6`)
- **Creem Read-Only Catalog Check (₹0):** `GET https://api.creem.io/v1/products/search?page_number=1&page_size=5` returned `200 OK` with the configured `creem_live` key (`5` active StarX Flow products). No `creem_test_*` key is configured locally or in Vercel (`CREEM_MODE=live`), so live test-mode checkout charges remain skipped/blocked by design.
- **Latest `c10ea16` Production Build (`dpl_AMarxosz1JjK2Rcj7MXFTLrrsoVS` / `ko12swpo6`):** Verified directly via `npx vercel curl /api/integrations/health?probe=true`: `google_calendar` now accurately reports `"status": "disconnected"`, `"badgeLabel": "Disconnected"`, `"requiresExternalApproval": false`, reducing `pendingApproval` from `4` to `3` (Meta messaging channels only). Canonical `https://starx-flow.runs-on.dev/` currently remains pinned to the owner-promoted `e1aqo090d` (`d70f2f6`+) deployment until the owner promotes `ko12swpo6`.
