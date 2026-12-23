# Data & API Contracts — Phase 6

## 1. Mandatory Schema & Migration Rules
- All queries, RPC calls, test fixtures, and TypeScript DB interfaces MUST pass `npm run test:schema` ([canonical-schema.json](../../tests/schema-contract/canonical-schema.json)).
- **Canonical column traps already enforced by CI:**
  - `public.leads.owner_id` *(never `assigned_to`)*
  - `public.conversations.assigned_to` & `unread_count`
  - `public.tasks.assignee_id` & `due_date` *(never `due_at`)*
  - `public.appointments.start_time` & `end_time` *(never `scheduled_at` / `duration_minutes`)*
  - `public.workspace_knowledge_gaps.{topic_label, occurrence_count, sample_questions, latest_question}` *(never `topic`, `occurrences`, `sample_question`)*
  - `public.organizations.slug` *(never `subdomain` or `is_active`)*
  - `public.subscriptions.amount` *(never `amount_minor`)*
  - `public.entitlement_overrides.override_value` *(never `value`)*
- **Never** substitute `0` / `[]` silently on database errors; return explicit `unavailable` flags or HTTP 500/503.

## 2. Existing Phase 5.1 Atomic RPCs (Reuse — Do Not Duplicate!)
- `get_organization_entitlements_snapshot(p_organization_id uuid)`
- `authenticate_and_admit_connect_request(...)`
- `get_sxie_workspace_anomaly_counts(p_org uuid, p_stale_cutoff timestamptz, p_day_ago timestamptz)`
- `upsert_workspace_insights_if_changed(p_rows jsonb)`
- `acquire_autopilot_scheduler_lease(...)`
- `get_scheduler_due_subsystems()`, `check_scheduler_fallback_needed()`, `mark_scheduler_subsystems_completed(...)`

## 3. Proposed Minimal API Additions / Fixes (Zero Schema Migration Planned!)
| Method & Path | Purpose | Schema Impact | Reuse |
|---|---|---|---|
| `GET /api/dashboard/overview` *(or extend `/api/sxie/overview`)* | Single BFF read aggregating KPIs, unread count, pending approvals, upcoming appointments, tasks, orders, insights, health, usage w/ per-block status | **None** | Reuses `get_organization_entitlements_snapshot`, `get_sxie_workspace_anomaly_counts`, existing tables |
| `GET/PATCH /api/notifications` | Unified customer notification feed (messages, appointments, approvals, failures, billing) + mark read / preferences | **None** (reads existing tables + `autopilot_notifications` / audit / insights) | Reuses `/api/mobile/v1/notifications/*` & `/api/autopilot/notifications` logic |
| `POST /api/onboarding` *(expand actions)* | Replace 7 direct browser `onboarding_progress` & `profiles` mutations in `onboardingStore.ts` | **None** | Existing `/api/onboarding` route |
| `DELETE /api/agents/[id]/memories` *(new/verify)* | Replace direct browser delete in `agentStore.ts:228` | **None** | Auth + org check |
| `PATCH /api/search` *(refine `GET /api/search`)* | Add entity-ID deep links (`appointmentId`, `taskId`, `orderId`, `docId`, `agentId`), workspace currency from `organizations.settings`, optional Workforce/Connect entities | **None** | Existing `src/app/api/search/route.ts` |
| `POST /api/conversations/[id]` *(verify `PATCH`)* | Already hardened in Phase 5.1 with validated `unreadCount` (`0..10000`) & org-scoped `UPDATE` | **None** | Existing route |

## 4. Database Migration Assessment
**Target: `0` new database migrations required for Phase 6 MVP!**
- Optional future additive index (ONLY if Phase 5.1 24h observation + M22 profiling prove needed, and subject to M27 owner approval): `pg_trgm` GIN indexes on `leads.name/email/phone` or `conversations.customer_name` for `/api/search` — **do not create speculatively**.
- Remember: **no** migration may be run until Phase 5.1 quiet 24h window closes AND owner approves exact SHA-256 allowlist at M27!
