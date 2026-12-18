# Multi-Workspace Verification Report

## 1. Verified Capabilities & Controls
- **Creation & Plan Gating:** `POST /api/team/workspaces` (`action: 'create'`) enforces `owner` role, `multiple_workspaces` (`Growth` `$59` max `3`, `Pro` `$99` max `5`; `Trial`, `Single Platform`, and `Starter` capped at `1`), and binds `settings.billingOrganizationId` to the owner's primary billing organization.
- **Anti-Trial-Farming Inheritance:** `resolveBillingOrganizationId` in [`src/lib/entitlements/enforceEntitlement.ts`](../../src/lib/entitlements/enforceEntitlement.ts) verifies shared `'owner'` membership on both child and parent organizations before inheriting parent plan limits and lifecycle lockouts.
- **Rename & Archival Without Data Loss:** `PATCH /api/team/workspaces` renames the active workspace; `DELETE /api/team/workspaces` blocks archiving the primary billing workspace (`409 CANNOT_ARCHIVE_PRIMARY`), stamps `settings.archivedAt` on secondary workspaces while preserving CRM/inbox/billing history, and `POST` `action: 'select'` rejects archived workspaces (`409 WORKSPACE_ARCHIVED`).
- **Pre-Validation Auth Boundary:** Both `PATCH` and `DELETE` authenticate staff/role identity (`401`/`403`) prior to schema validation (`422`), verified by automated tests after fixing an initial pre-auth `422` leak.
- **Dashboard Switcher & Inline Create UX:** Updated [`WorkspaceSelection`](../../src/lib/crm/crmApi.ts) and [`src/app/dashboard/page.tsx`](../../src/app/dashboard/page.tsx) to support inline creation when `canCreateWorkspace === true`.

## 2. Verification Results
- `tests/test-backend-commercial-multiworkspace-rbac.ts` (`6/6 PASS`): verified plan workspace caps (`1`/`3`/`5`), `Growth` & `Pro` `multiple_workspaces` entitlement gating, fail-closed `401` across `GET/POST/PATCH/DELETE /api/team/workspaces`, and `leadWorkspaceFilter` strict isolation (`organization_id.eq.<org>` without `organization_id.is.null` leakage).
- `tests/test-database-security-remediation.ts` (`10/10 PASS`): verified PostgreSQL RLS `leads` policy blocks sibling-org access, ex-member access, and preserves legacy personal records strictly inside matching personal workspaces.
- `tests/test-intake-and-gdpr.ts` (`4/4 PASS`): verified `GET /api/gdpr/export` strict org-scoping across `workflows` and `execution_logs`.
