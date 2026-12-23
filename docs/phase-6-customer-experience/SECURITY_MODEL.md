# Security Model — Phase 6

## 1. Non-Negotiable Boundaries
1. **Strict Tenant Isolation:** Every read, write, search, notification, assistant context lookup, and Realtime subscription binds strictly to the authenticated session's verified `organizationId` (never client-supplied `orgId` without membership verification).
2. **Zero Direct Browser Writes on Sensitive Tables:** Complete Phase 5.1's cleanup by migrating all 11 remaining direct browser mutations (`onboardingStore.ts` 7, `authStore.ts` 3, `agentStore.ts` 1) behind authenticated server APIs with explicit RBAC + Zod validation + audit logging.
3. **Org-Scoped Realtime Only:** Eliminate unscoped `supabase.channel('public:execution_logs')` (`authStore.ts:1330`). Every Realtime subscription MUST filter `organization_id=eq.${orgId}` and tear down synchronously on logout or workspace switch.
4. **Command / Admin Separation:** `/command/**`, `/admin/**`, `/api/command/**`, `/api/admin/**`, and `/api/sales/**` remain strictly outside the customer shell and sidebar. Remove the eager `GET /api/sales/v1/capabilities?probe=1` call from `DashboardSidebar.tsx:46`.
5. **No Client Secret Exposure:** Never pass Vault values, provider keys, OAuth signing secrets, or raw DB errors to the browser. Scrub error payloads via existing `apiError.ts`.

## 2. Role & Capability Enforcement
- Server-side authority always wins (`authenticateStaffRequest`, `enforceEntitlement`, `guardRestrictedSalesAccess`, `verifyCommandPermission`).
- UI visibility (`PermissionGate`, sidebar filtering) is strictly a UX hint, never the security boundary.
- Respect `owner`, `admin`, `manager`, `staff`, `member`, `viewer` ceilings consistently across Inbox, CRM, Calendar, Orders, Tasks, Workforce, Autopilot, Connect, Billing, and Team.
- `viewer` is strictly read-only across all mutations; `staff`/`member` cannot mutate Billing, Team roles, GDPR erasure, or StarX Connect admin keys.

## 3. Existing Phase 5.1 Controls to Preserve
- `npm run test:schema` CI gate (25 canonical tables, 17 RPCs, test fixture anti-drift).
- `connectCorsHeaders` explicit allowlist (`*` only on RFC `.well-known/*` discovery metadata).
- Per-isolate pre-auth failure throttle (`30` 401s / 60s / `ipHash`) + **explicit backlog gate:** add distributed edge/WAF rate limiting before unrestricted public launch (Cloudflare / Vercel WAF, since `src/lib/entitlements/rateLimiter.ts` is per-isolate in-memory `Map`).
- `X-Robots-Tag: noindex, nofollow, noarchive` + `x-correlation-id` extended to `/dashboard/:path*` in `src/proxy.ts`.
- `X-Frame-Options: DENY` preserved on `/command`, `/api/command`, `/oauth`.
- Existing emergency kill switches (`executive.autonomy_paused`, `connect.global_enabled`, `connect.mcp_enabled`, `connect.dev_api_enabled`, `SCHEDULER_RETENTION_ENABLED=false`).

## 4. M24 Verification Checklist
- Cross-tenant IDOR tests across `/api/dashboard/overview`, `/api/notifications`, `/api/search`, `/api/autopilot/chat` (`selectedEntityId` spoof), `/api/conversations/[id]`, `/api/onboarding`, `/api/agents/[id]/memories`.
- Workspace switch mid-flight race test (no data bleed from Org A into Org B).
- Role matrix (`owner` vs `admin` vs `staff` vs `viewer`) on every mutating customer route.
- Secret scan (`npm run scan:secrets`), RBAC suite (`npm run test:security`), schema suite (`npm run test:schema`), integrity suite (`npm run test:integrity`).
