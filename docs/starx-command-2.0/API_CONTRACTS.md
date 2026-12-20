# StarX Command 2.0 — API Contracts (Twelve Divisions)

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
**Base Namespace:** `/api/command/*` (unified Domain B API across all 12 divisions).  
**Legacy Compatibility:** `/api/admin/*` stays online with Phase 1 bug fixes (`GET /api/admin/audit` preserves `tests/test-admin-audit.ts:27`).

---

## 1. Universal Contract Standards
- **Auth (`verifyCommandPermission`):** Dual Bearer + cookie JWT, returns `401` before body/DB validation (`400`/`422`/`503`).
- **CSRF:** Cookie-authenticated mutations require matching `Origin` or `Referer` origin (fail-closed `403 CSRF_ORIGIN_REQUIRED`).
- **Rate Limiting:** Wired to `public.distributed_rate_limit_buckets` (`consume_rate_limit_token` RPC): `120/min` reads, `30/min` mutations, `5/min` step-up & vault rotation.
- **Step-Up (`428 STEP_UP_REQUIRED`):** Checks unconsumed, unexpired `command_step_up_grants` (`10m` TTL) bound to user + session hash + scope.
- **Envelopes:** `{ ok: true, data, meta: { correlationId, freshness, asOf, pagination? } }` / `{ ok: false, error: { code, message, retryable, requiredPermission? }, correlationId }`. All errors sanitized via `sanitizeClientError()`.
- **Async States:** Explicit `requested | accepted | queued | running | completed | failed | cancelled` — never fake success on `202`.

---

## 2. Endpoints by Operational Division

### Div 01 — Global Command Center (`/api/command/{overview,actions,search,notifications}`)
- `GET /api/command/overview?range=7d|30d|90d` (`overview.read`) — real aggregates, explicit `null` + `reason` for unavailable metrics.
- `GET/POST/PATCH /api/command/actions` (`actions.read`/`actions.update`) — attention queue (dedupe, ack, assign, escalate, resolve).
- `GET /api/command/search?q=&types=` — permission-filtered across customers, workspaces, subscriptions, invoices, Fleet jobs, incidents, integrations, config versions, website entries, audit records.
- `GET /api/command/notifications`, `POST /api/command/notifications/[id]/read` — real operator notifications.

### Div 02 — Intelligence Control (`/api/command/ai/*`, `/api/command/fleet/*`, `/api/command/sxie/*`)
- `GET /api/command/ai/overview` (`ai.read`) — provider status, model capabilities, latency, errors, tokens, est. cost (`AI_REFERENCE_COSTS`), circuit states (`instance-local` tagged honestly!).
- `POST /api/command/ai/eval` (`ai.execute`) — isolated non-billed eval runner (grounded/JSON/tools/stream/multilingual).
- *(Routing policy edits reuse Div 10 `/api/command/config` key `ai.routing.*`!)*
- `GET /api/command/fleet/overview`, `GET /api/command/fleet/jobs`, `GET /api/command/fleet/jobs/[id]` (`fleet.read`).
- `POST /api/command/fleet/jobs/[id]/action` (`fleet.execute`/`approve` S) — `cancel | retry (receipt-checked) | approve | reject`.
- `POST /api/command/fleet/emergency-stop` (`fleet.suspend` S).
- `GET /api/command/sxie/overview` (`sxie.read` metadata only), `POST /api/command/sxie/outbox/[id]/replay` (`sxie.execute` S).

### Div 03 — Secure Credential Vault (`/api/command/vault/*`)
- `GET /api/command/vault` (`vault.read`) — masked metadata across all 9 credential categories (`encrypted_secret` **never** selected/returned!).
- `POST /api/command/vault/rotate` (`vault.rotate` S) — stages encrypted credential → bounded live probe → atomic swap (`active → grace`), abort on fail, redacted audit.
- `POST /api/command/vault/[id]/rollback` (`vault.rotate` S) — probes & swaps back `grace` row.
- `POST /api/command/vault/[id]/revoke` (`vault.revoke` S).

### Div 04 — Website & Content (`/api/command/website/*`)
- `GET/POST /api/command/website/entries`, `GET/PATCH /api/command/website/entries/[id]` (`website.read`/`update`) — typed draft editing (no raw HTML/JS).
- `POST /api/command/website/entries/[id]/validate` — schema, XSS, link, pricing & claim-truthfulness validator.
- `POST /api/command/website/entries/[id]/preview` — short-lived signed preview token (`noindex`).
- `POST /api/command/website/entries/[id]/publish` (`website.publish` S) — atomic pointer swap + `revalidatePath` + self-check.
- `POST /api/command/website/entries/[id]/restore` (`website.publish` S) — rollback to prior immutable version.
- `GET/POST/DELETE /api/command/website/media` (`website.media`) — validated upload + `409 ASSET_IN_USE` deletion guard.
- `GET /api/command/website/monitoring` (`website.read`) — route checks, broken internal links, SEO/meta/llms errors, honest `unavailable` traffic/rankings.

### Div 05 — Commercial & Financial (`/api/command/commercial/*`)
- `GET /api/command/commercial/financials` (`commercial.read`) — MRR/ARR, gross, discounts, taxes, fees, refunds, net proceeds, est. AI/infra expenditure (strictly separated!).
- `GET /api/command/commercial/subscriptions`, `GET /api/command/commercial/invoices` (`commercial.read`).
- `GET /api/command/commercial/webhooks`, `POST /api/command/commercial/webhooks/[id]/retry` (`billing.execute` S).
- `POST /api/command/commercial/reconcile` (`billing.execute` S) — idempotent Creem read comparison.
- `POST /api/command/commercial/refunds` (`billing.execute` S) — preview + guarded `createCreemRefund` + entitlement reversal (never auto-run in test!).
- `GET/POST /api/command/commercial/catalog`, `PATCH .../[id]`, `POST .../[id]/preview`, `POST .../[id]/publish` (`catalog.approve` S).
- `GET/POST /api/command/commercial/offers`, `POST .../[id]/transition` (`offers.approve` S — includes Founding 100 bridge, preserves historical commitments).
- `GET /api/command/commercial/entitlements/[orgId]`, `GET/POST .../overrides`, `POST .../overrides/[id]/revoke` (`entitlements.configure` S — JSONB support + `revoked_by` + audit).

### Div 06 — Customer & Workspace (`/api/command/customers/*`, `/api/command/workspaces/*`, `/api/command/support-grants/*`)
- `GET /api/command/customers`, `GET/PATCH /api/command/customers/[userId]`, `GET/PATCH /api/command/demo-leads`, `POST /api/command/notes`, `GET/POST/DELETE /api/command/saved-views`.
- `GET /api/command/workspaces`, `GET /api/command/workspaces/[orgId]`, `POST .../[orgId]/suspend` (`workspaces.suspend` S), `POST .../[orgId]/restore` (`workspaces.restore` S).
- `GET /api/command/customers/[userId]/success` — evidence-based onboarding/adoption/health indicators.
- `GET/POST /api/command/support-grants`, `POST .../[id]/revoke` (`support.access_sensitive` S, max 240m TTL).

### Div 07 — Growth, Sales & Marketing (`/api/command/growth/*`)
- `GET /api/command/growth/summary` (`growth.read`) — real pipeline, trial-to-paid, demo conversions, CAC (`unavailable` when spend data missing).
- `GET /api/command/growth/star` (`growth.read`) — Star status, active outreach pause flag, proposal queue (proxies existing `/api/sales/v1/*` with zero duplicated logic!).
- `GET/POST/PATCH /api/command/growth/marketing` (`growth.marketing`) — content calendar + campaign list (`campaigns` table) + explicit `metricool: { status: 'not_integrated' }`.

### Div 08 — Infrastructure & Reliability (`/api/command/infrastructure/*`, `/api/command/releases/*`, `/api/command/incidents/*`)
- `GET /api/command/infrastructure` (`infra.read`) — health, DB, `scheduler_dispatch_receipts` (`pg_cron` vs GitHub PQC), queue depths, `₹0` spend tracker.
- `GET /api/command/releases` (`releases.read`), `POST /api/command/releases/android` (`releases.deploy` S), `POST /api/command/releases/rollback-request` (`releases.deploy` S — audited request/incident, zero arbitrary shell).
- `GET/POST /api/command/incidents`, `GET/PATCH /api/command/incidents/[id]` (`incidents.*`) — 6-state lifecycle + append-only timeline.

### Div 09 — Integration & Developer Platform (`/api/command/integrations/*`, `/api/command/developer/*`)
- `GET /api/command/integrations` (`integrations.read`) — 8-state lifecycle matrix + Meta/Google/Microsoft external approval tracker.
- `POST /api/command/integrations/[key]/probe` (`integrations.execute`).
- `GET /api/command/integrations/webhooks`, `POST /api/command/integrations/webhooks/[id]/retry` (`integrations.execute`).
- `GET /api/command/developer/apis` (`developer.read`) — API catalog, version info, rate-limit posture.
- `GET/POST /api/command/developer/keys`, `POST /api/command/developer/keys/[id]/revoke` (`developer.manage` S) — creates SHA-256 hashed key (plaintext shown once at creation only!).
- `POST /api/command/developer/test` (`developer.manage`) — bounded allowlisted read-only test endpoint (zero unrestricted prod execution).

### Div 10 — Platform Configuration & Automation (`/api/command/config/*`, `/api/command/flags/*`, `/api/command/automation/*`)
- `GET/POST/PATCH /api/command/config`, `POST .../[key]/validate`, `POST .../[key]/publish` (S, `expectedVersion` + `Idempotency-Key`), `POST .../[key]/rollback` (S).
- `GET/POST/PATCH /api/command/flags` (`flags.configure` S — 5-scope targeting + kill-switch guards).
- `GET /api/command/automation`, `POST /api/command/automation/[id]/toggle` (`automation.execute` S — reuses existing `pg_cron` / Fleet!).

### Div 11 — Security, Governance & Compliance (`/api/command/context`, `/step-up`, `/roles/*`, `/audit/*`, `/security/*`)
- `GET/POST /api/command/context` — signed `HttpOnly` `starx-command-ctx` switcher (`platform | workspace | support`).
- `POST /api/command/step-up` — Passkey / AAL2 / Password re-auth (`10m` grant).
- `GET /api/command/roles`, `POST /api/command/roles/assign` (S), `POST /api/command/roles/revoke` (S).
- `GET /api/command/audit` (`audit.read`, federated `platform|sales|android|service_keys`), `POST /api/command/audit/export` (`audit.export` S, formula-safe).
- `GET /api/command/security/overview` (`security.read`), `POST /api/command/security/pqc/rotate` (`security.rotate` S), `POST /api/command/security/sessions/revoke` (`security.suspend` S), `GET /api/command/security/compliance` (GDPR/DSR/consent/retention).

### Div 12 — StarX Executive Intelligence (`/api/command/executive/*`)
- `GET/POST /api/command/executive/threads`, `GET /api/command/executive/threads/[id]`, `POST /api/command/executive/ask` (`executive.ask` — structured Facts/Estimates/Inferences/Missing/Actions).
- `GET/POST /api/command/executive/reports` (`executive.reports` — 8 types, scheduled via existing `cron/process-jobs`).
- `GET /api/command/executive/actions` (`executive.read` — reads `sxie_action_executions` `domain_scope='platform'`).
- `POST /api/command/executive/actions/[id]/review` (`executive.approve` S — `approve|reject`, **blocks AI self-approval**!).
- `POST /api/command/executive/autonomy/pause` (`executive.approve` S — emergency pause toggle).
