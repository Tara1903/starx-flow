# StarX Flow — Sales Operations & Founding 100 Staging Runbook

> **Isolation Guarantee:** Staging runs strictly on branch `feat/sales-ops-founding-100-staging` and Vercel Preview deployments. Production (`main`, `https://starx-flow.runs-on.dev`), live checkouts, live Meta messaging, and customer PII remain untouched.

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
- Protected Resource Metadata: `GET <STAGING_URL>/.well-known/oauth-protected-resource`
- Authorization Server Metadata: `GET <STAGING_URL>/.well-known/oauth-authorization-server`
- Dynamic Client Registration: `POST <STAGING_URL>/api/sales/v1/oauth/register` (allowlists ChatGPT connector redirect URIs + localhost test loopback, enforces PKCE `S256` and MCP audience `<STAGING_URL>/api/mcp`).
- Token Exchange: `POST <STAGING_URL>/api/sales/oauth/token` (`authorization_code` + PKCE `code_verifier` only; `password` grant rejected; mints 1-hour `sxf_mcp_*` scoped token without exposing Supabase admin/service keys).

## 4. Manual JSON Fallback Procedure

1. In `/dashboard/sales` → **Review Queue**, click **Generate Snapshot** (`POST /api/sales/v1/snapshots/export`) to produce `sales-snapshot.v1.json`.
2. Star returns `sales-proposals.v1.json` constrained by `snapshot_id`, closed enums, and `client_ref` UUIDs.
3. Paste/upload JSON into **Fallback Import** to queue items for human founder/editor diff inspection and selective Apply.

## 5. Rollback Procedure

1. **Instant Containment:** Toggle **Engage Emergency Kill Switch** in `/dashboard/sales` → Governance (sets `emergency_kill_switch = true`).
2. **Account Revocation:** Set `is_active = false` on Star's row in `sales_agent_profiles` and `revoked_at = now()` on any rows in `sales_oauth_tokens`.
3. **Code/Deployment Rollback:** Delete the staging Vercel preview deployment or checkout `main`; no production data or billing tables were modified.
