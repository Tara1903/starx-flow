# Production Verification Report

**Database Target:** Hosted Supabase `iotuxpcqewdzvqzncpad` (`StarX`, PostgreSQL 17.6+)
**Deployed Candidate Verified:** `https://starx-flow-41btg5hcu-tarasinghsikh1903-9152s-projects.vercel.app` (`dpl_B4DoJiPcTQCcsrwJ83ijxeKLSzYo`, commit `d70f2f6`, Ready Production, Node `24.x`, `8192 MiB`)
**Synthetic Isolated Workspace:** `d0f2253c-e660-4e6d-84b4-bae7c4f3997a` (`starx-acceptance-d806dd31@example.com`, zero customer data touched)

## 1. Hosted Database Migration & Advisor Verification (`iotuxpcqewdzvqzncpad`)
- **Applied Forward Migration:** `20261218010000_sxie_canonical_high_conflict_severity.sql` applied atomically and recorded in `supabase_migrations.schema_migrations`.
- **Conflict Remediation Readback:** Open conflicts on `workspace_knowledge_conflicts` transitioned cleanly from `1 medium / 0 high` before migration to **`3 high / 0 medium`** after canonical normalization (`pricing.a-consultation` + two cross-article `pricing.consultation` pairs).
- **Supabase Security Advisor:** **0 critical security errors**; only 2 external/platform warnings remain (`extension_in_public` for `pg_net`, `auth_leaked_password_protection`).

## 2. Live Deployment Verification (`dpl_B4DoJiPcTQCcsrwJ83ijxeKLSzYo` via `vercel curl`)
*(Note: timings below were measured via `npx vercel curl`, so each wall time includes Vercel CLI protection-bypass invocation overhead alongside HTTP execution.)*

| Endpoint / Scenario | HTTP Status | Observed Behavior | Result |
|---|---|---|---|
| `GET /api/health` (cold / warm) | `200` / `200` | `database: "configured"`, `ai: "ready"`, `email: "configured"`, `nodeMajor: 24`, `pqcRuntimeSupported: true` (`4441.94ms` / `3281.38ms` CLI-wrapped) | `PASS` |
| `GET /api/email/preview?type=otp` (anon) | `401` | Production preview endpoint rejects unauthenticated callers | `PASS` |
| `GET /api/orders` (anon) | `401` | Rejects anonymous caller | `PASS` |
| `POST /api/ai/sandbox` (anon) | `401` | Rejects anonymous caller | `PASS` |
| `POST /api/whatsapp/webhook` (no HMAC) | `403` | Fail-closed signature enforcement | `PASS` |
| `POST /api/integrations/twilio/voice/webhook` | `503` | Returns `DEFERRED_FEATURE` | `PASS` |
| `GET /api/sxie/conflicts` (synthetic owner) | `200` | Lists `3` open `high`-severity conflicts | `PASS` |
| `POST /api/ai/sandbox` (`"What is the consultation fee?"`) | `200` | `model: "sxie-conflict-guard"`, `requiresHumanHandoff: true`; never quotes `$42` or `$45` | `PASS` |
| `POST /api/ai/sandbox` (`"¿Cuánto cuesta una consulta?"`) | `200` | `model: "sxie-conflict-guard"`, `requiresHumanHandoff: true`; Spanish conflict blocked cleanly | `PASS` |
| `POST /api/ai/sandbox` (`"How much is a follow-up visit?"`) | `200` | Live NVIDIA NIM (`nvidia/nemotron-3.5-bolt-e4b`), `handoff: false`, cites `$25` | `PASS` |
| Core Authenticated APIs (`orders`, `tasks`, `team`, `analytics/summary`, `gdpr/export`, `knowledge`, `knowledge/gaps`, `email/preview`) | `200` | All 8 endpoints returned `200 OK` with selected synthetic workspace header | `PASS` |

## 3. Canonical Domain Promotion Status (`starx-flow.runs-on.dev`) — `EXTERNAL_BLOCKED`
- `https://starx-flow.runs-on.dev/api/email/preview?type=otp` still returned `200` after `d70f2f6` built, confirming `starx-flow.runs-on.dev` continues to route to the older prior deployment.
- `vercel alias set https://starx-flow-41btg5hcu-... starx-flow.runs-on.dev` cannot run from the connected `tarasinghsikh1903-9152s-projects` CLI account (`You don't have access to the domain starx-flow.runs-on.dev`). The domain owner/administrator must point `starx-flow.runs-on.dev` to `dpl_B4DoJiPcTQCcsrwJ83ijxeKLSzYo` (or `starx-flow-git-main-tarasinghsikh1903-9152s-projects.vercel.app`).
