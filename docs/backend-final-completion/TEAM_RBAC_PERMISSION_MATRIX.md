# Team & RBAC Permission Matrix

Implementation files:
- [`src/lib/team/teamService.ts`](../../src/lib/team/teamService.ts) (`inviteMember`, `acceptInvite`, `revokeOrRemove`, `updateMemberRole`)
- [`src/app/api/team/route.ts`](../../src/app/api/team/route.ts) (`GET`, `POST`, `PATCH`, `DELETE`)
- [`src/app/api/team/accept/route.ts`](../../src/app/api/team/accept/route.ts)
- [`src/lib/auth/platformAdmin.ts`](../../src/lib/auth/platformAdmin.ts) (`verifyPlatformAdmin`)
- [`src/lib/sales/capabilityProfile.ts`](../../src/lib/sales/capabilityProfile.ts) (`guardRestrictedSalesAccess`)

## 1. Workspace Roles & Platform Admin Matrix

| Action / Resource | Unauthenticated | Customer `agent` / `member` | Workspace `admin` | Workspace `owner` | Platform Admin (`profiles.role = 'admin'`) |
|---|---|---|---|---|---|
| View workspace team list (`GET /api/team`) | `401` | `200` (scoped) | `200` | `200` | `200` if member |
| Invite member (`POST /api/team`) | `401` | `403` | `201` (quota-gated) | `201` (quota-gated) | `403` unless workspace admin/owner |
| Accept invite (`POST /api/team/accept`) | `401` | Email-matched atomic RPC (`ACCEPTED`/`EMAIL_MISMATCH`/`EXPIRED`) | Same | Same | Same |
| Promote/demote `member` ↔ `admin` (`PATCH /api/team`) | `401` | `403` | `403` (owner required for admin) | `200` | `403` unless workspace owner |
| Transfer ownership to `owner` (`PATCH /api/team`) | `401` | `403` | `403` | `200` (atomic promote + demote self to `admin`) | `403` unless workspace owner |
| Self role change (`target.user_id === actorUserId`) | `401` | `403` | `403 SELF_ROLE_CHANGE_FORBIDDEN` | `403 SELF_ROLE_CHANGE_FORBIDDEN` | Blocked |
| Demote final owner | `401` | `403` | `403` | `409 LAST_OWNER_PROTECTED` | Blocked |
| Create / Archive workspace (`POST` / `DELETE /api/team/workspaces`) | `401` | `403` | `403` | `201` / `200` (Growth/Pro) | `403` unless owner |
| Rename workspace (`PATCH /api/team/workspaces`) | `401` | `403` | `200` (non-read-only) | `200` (non-read-only) | `403` unless admin |
| Billing checkout / Portal (`POST /api/billing/*`) | `401` | `403` | `200` | `200` | `403` unless member admin/owner |
| Platform Infra Health (`GET /api/admin/integrations/health`) | `401` | `403` | `403` | `403` | `200` |
| Platform Commercial Admin (`GET/POST /api/admin/commercial`) | `401` | `403` | `403` | `403` | `200` |

## 2. Seat Metering & Restricted Sales Profiles

- Seat reservation (`reserve_team_invitation_seat` RPC) reads live `loadOrganizationEntitlements(resolvedOrg, { requireConfirmedRead: true }).limits.team_members` (`2` trial, `3` single_platform, `5` starter, `15` growth, `30` pro) and atomically counts existing `organization_members` + active `pending` invites inside PostgreSQL.
- `guardRestrictedSalesAccess` restricts internal restricted sales operator accounts across `team_invites`, `billing_checkout`, `destructive_crm`, `sequence_execution`, and `outbound_messaging`.
