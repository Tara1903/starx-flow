# StarX Flow — Sales Operations & Founding 100 Staging Runbook

> **Isolation Guarantee:** Staging runs strictly on branch `feat/sales-ops-founding-100-staging` and dedicated staging Vercel project `starx-flow-staging` (`https://starx-flow-staging.vercel.app`, `prj_SMEE82z5dBJvlPASg6CdzbTwgLN2`). Production (`main`, `https://starx-flow.runs-on.dev`), live checkouts, live Meta messaging, and production customer PII remain untouched.

## 0. Staging URL & Supabase Binding

- **Stable HTTPS Staging URL:** `https://starx-flow-staging.vercel.app` (`X-Robots-Tag: noindex, nofollow, noarchive`)
- **Dedicated Browser Login & Sales UI:** `https://starx-flow-staging.vercel.app/login?returnUrl=/dashboard/sales`
- **Dedicated MCP Endpoint:** `https://starx-flow-staging.vercel.app/api/mcp`
- **Isolated Staging Supabase Requirement:** Link `starx-flow-staging` ONLY to a dedicated staging Supabase project (never `iotuxpcqewdzvqzncpad`). Once the staging Supabase project slot is unlocked/provisioned:
  1. Push migrations exclusively to staging (`npx supabase link --project-ref <STAGING_REF>` then `npx supabase db push`).
  2. Set `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SALES_CURSOR_SECRET`, and `SALES_OAUTH_CODE_SECRET` on Vercel project `starx-flow-staging` and redeploy `starx-flow-staging`.
  3. Create confirmed staging users (Founder + Star) and execute `scripts/seed-sales-staging.ts`.

## 1. Staging Flag Matrix (Defaults Safe / Off)

| Flag / Column | Staging Default | Purpose |
| --- | --- | --- |
| `SALES_ALLOW_EXTERNAL_ACTIONS` / `allow_external_actions` | `false` | Blocks outbound WhatsApp, Instagram, Email, sequences, team invites, and external calendar writes for restricted actors. |
| `FOUNDING100_LIVE` / `founding100_live` | `false` | Keeps Founding 100 restricted to staging/test simulation (`creem_test_*`). |
| `SALES_CHECKOUT_LIVE` / `checkout_live` | `false` | Prevents live money checkout creation from Sales Operations. |
| `SALES_AUTONOMOUS_ROUTINE_CRM` / `autonomous_routine_crm` | `false` | Forces restricted sales-agent accounts into the human **Review Queue** rather than direct CRM writes. |
| `SALES_EMERGENCY_KILL_SWITCH` / `emergency_kill_switch` | `false` (toggleable live) | Immediately suspends all Sales writes, proposals, approvals, holds, and checkout attempts. |

## 2. Restricted Account Setup Procedure (For Star Browser Access)

1. Apply additive migration `supabase/migrations/20261207100000_sales_ops_and_founding_100.sql` to the staging Supabase project.
2. Create a dedicated staging auth user for Star (e.g., `star-sales-staging@starxflow.test`) with email confirmed via Supabase Auth Admin or invited as workspace `member` (standard `agent` role — never `owner` or `admin`).
3. Bind the dedicated `sales_proposer` capability profile via **Dashboard → Sales Ops → Governance & Kill Switch** OR run:
   ```bash
   STAGING_SALES_ORG_ID=<org-uuid> STAGING_FOUNDER_USER_ID=<founder-uuid> STAGING_STAR_USER_ID=<star-uuid> npx tsx scripts/seed-sales-staging.ts
   ```
4. Resulting `sales_proposer` privileges for Star:
   - **Allowed:** Read minimal workspace leads & bounded timelines, export `sales-snapshot.v1.json`, submit `sales-proposals.v1` drafts into Review Queue (`/dashboard/sales` or `/api/sales/v1/review-batches`), calculate non-binding Founding 100 previews (`/api/sales/v1/offers/preview`), read bounded <=90d reports.
   - **Denied (`403`):** Direct CRM mutations (`/api/crm/leads`, `/api/crm/deals`, `/api/tasks`), applying review batches (`/apply`), outbound messaging (`/api/crm/leads/[id]/actions`, `/api/conversations/[id]/messages` external, `/api/integrations/email/send`, `/api/integrations/instagram/send`), sequences, calendar writes, team invites, Founding 100 approvals/issuance/checkout/revocation, and billing checkout.
5. **Star Login URL:** `<STAGING_URL>/login?returnUrl=/dashboard/sales` using standard email + password or magic link authentication (no weakened auth bypasses).

## 3. Scoped OAuth / MCP Connector Preparation (Future Phase 2B Activation)

When activating direct ChatGPT Dot MCP connectivity against `<STAGING_URL>/api/mcp`:
- Protected Resource Metadata: `GET https://starx-flow-staging.vercel.app/.well-known/oauth-protected-resource`
- Authorization Server Metadata: `GET https://starx-flow-staging.vercel.app/.well-known/oauth-authorization-server`
- Dynamic Client Registration: `POST https://starx-flow-staging.vercel.app/api/sales/v1/oauth/register` (allowlists ChatGPT connector redirect URIs + localhost test loopback, enforces PKCE `S256` and MCP audience `https://starx-flow-staging.vercel.app/api/mcp`).
- Token Exchange: `POST https://starx-flow-staging.vercel.app/api/sales/oauth/token` (`authorization_code` + PKCE `code_verifier` only; `password` grant rejected; mints 1-hour `sxf_mcp_*` scoped token without exposing Supabase admin/service keys).
- Exposed Tools (`contracts/sales-tools-manifest.v1.jsonl`): `crm.leads.list`, `crm.activities.list`, `crm.leads.propose_create`, `crm.leads.propose_patch`, `crm.activities.propose_append`, `tasks.follow_ups.list`, `tasks.follow_ups.propose`, `founding100.offer.preview`, `founding100.offer.status`, `sales.reports.summary`.

## 4. Manual JSON Fallback Procedure

1. In `/dashboard/sales` → **Review Queue**, click **Generate Snapshot** (`POST /api/sales/v1/snapshots/export`) to produce `sales-snapshot.v1.json`.
2. Star returns `sales-proposals.v1.json` constrained by `snapshot_id`, closed enums, and `client_ref` UUIDs.
3. Paste/upload JSON into **Fallback Import** to queue items for human founder/editor diff inspection and selective Apply.

## 5. Rollback Procedure

1. **Instant Containment:** Toggle **Engage Emergency Kill Switch** in `/dashboard/sales` → Governance (sets `emergency_kill_switch = true`).
2. **Account Revocation:** Set `is_active = false` on Star's row in `sales_agent_profiles` and `revoked_at = now()` on any rows in `sales_oauth_tokens`.
3. **Code/Deployment Rollback:** Delete the staging Vercel preview deployment or checkout `main`; no production data or billing tables were modified.
