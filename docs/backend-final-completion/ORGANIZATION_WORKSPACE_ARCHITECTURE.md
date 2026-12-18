# Organization & Multi-Workspace Architecture

Implementation files:
- [`src/lib/entitlements/enforceEntitlement.ts`](../../src/lib/entitlements/enforceEntitlement.ts) (`resolveBillingOrganizationId`)
- [`src/app/api/team/workspaces/route.ts`](../../src/app/api/team/workspaces/route.ts) (`GET`, `POST`, `PATCH`, `DELETE`)
- [`src/lib/crm/crmApi.ts`](../../src/lib/crm/crmApi.ts), [`src/app/dashboard/page.tsx`](../../src/app/dashboard/page.tsx)
- [`src/lib/crm/leadScope.ts`](../../src/lib/crm/leadScope.ts) (`leadWorkspaceFilter`)

## 1. Billing & Tenant Ownership Model

1. **Billing Organization Inheritance (Anti-Trial-Farming):**
   - Primary workspace owns the active subscription (`subscriptions.organization_id`).
   - Secondary operational workspaces created via `POST /api/team/workspaces` (`action: 'create'`) store `settings.billingOrganizationId = <parent_billing_org_id>` and `settings.createdByUserId`.
   - `resolveBillingOrganizationId(organizationId)` verifies that BOTH the child workspace and `candidateParent` share a genuine `'owner'` membership in `organization_members` before inheriting parent subscription entitlements—preventing spoofing or child workspaces spawning fresh `7-day` free trials.
   - Workspace count quota (`limits.workspaces`: `1` on Trial/Single/Starter, `3` on Growth, `5` on Pro) counts non-archived owned workspaces (`settings.archivedAt` absent) billed under `billingOrgId`.

2. **Operational Lifecycle & Data Preservation:**
   - **Select (`POST /api/team/workspaces`, `action: 'select'`):** Re-authenticates via `authenticateStaffRequest(req, { targetOrganizationId })`, verifies membership, rejects archived workspaces (`409 WORKSPACE_ARCHIVED`), and binds the `starx_active_org` HTTP-only workspace cookie for that user.
   - **Rename (`PATCH /api/team/workspaces`):** Authenticates admin role before schema validation (`401` prior to `422`), enforces `requireWriteAccess: true`, updates `organizations.name`.
   - **Archive (`DELETE /api/team/workspaces`):** Authenticates owner role first (`401` prior to `422`), blocks archiving the primary billing workspace (`409 CANNOT_ARCHIVE_PRIMARY`), sets `settings.archivedAt` without deleting CRM leads, inbox history, or billing ledger records, and switches session cookie back to `billingOrgId`.

3. **Strict Data Isolation Boundaries:**
   - Authenticated routes require an active membership row in `organization_members` matching the selected workspace.
   - `leadWorkspaceFilter(organizationId, userId)` permits `organization_id.is.null` legacy personal contacts ONLY inside the owner's matching personal workspace (`organizationId === userId`) and strictly `organization_id.eq.<orgId>` inside all organization workspaces.
   - `GET /api/gdpr/export` scopes `workflows` and `execution_logs` explicitly to `.eq('organization_id', orgId)`.
