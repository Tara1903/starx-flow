# Phase 6 Requirements — Unified Customer Experience & Business OS Integration

## 1. Mission & Non-Negotiable Constraints
Unify Phases 1–5.1 into a cohesive, production-ready customer-facing AI Business Operating System without rebuilding working engines, degrading security, or adding cost.

- **Budget:** `₹0` additional expenditure (no paid services, no new DBs/queues/notification vendors).
- **Phase 5.1 Protection:** Preserve `hnd1` Vercel region, `ap-northeast-1` Supabase, `1m` gated `pg_cron` cadence, `SCHEDULER_RETENTION_ENABLED=false`, atomic RPCs (`get_organization_entitlements_snapshot`, `authenticate_and_admit_connect_request`, `get_sxie_workspace_anomaly_counts`, `upsert_workspace_insights_if_changed`, `acquire_autopilot_scheduler_lease`), org-scoped Realtime, and `npm run test:schema`.
- **Quiet Observation:** Do not query/mutate/load-test production until at least `2026-12-24 17:45:32 IST` and owner reviews Phase 5.1 24h deltas.
- **Public Marketing Protection:** Preserve public website storytelling, WebGL scenes, SEO metadata, and `/pricing` canonical plans (`$19/$29/$59/$99`).
- **Command Separation:** Never expose `/command/**`, `/api/command/**`, `/admin/**`, `/api/admin/**`, or internal Sales Ops tools inside the customer shell.
- **External Restrictions:** Meta App Review pending (no premature WhatsApp/Instagram/Messenger public activation); official ChatGPT plugin publication postponed.
- **No Second Engines:** AI assistant, Workforce, Connect, and Automation must route through existing SXIE / Unified Tool Gateway / Workforce / Autopilot engines.
- **Approval Gate:** Stop at M02 until explicit owner approval; stop again at M27 before any production mutation or deployment.

## 2. Milestone Scope (M00–M28)
- **M00–M02 (Current, Authorized):** Read-only repository audit, 27 persistent planning docs, architecture report & owner approval gate.
- **M03:** Unified design system consolidation (graphite/emerald, light/dark/system, CSS cascade cleanup, remove hardcoded dark/wrong-region literals).
- **M04:** Shared `src/app/dashboard/layout.tsx` application shell (persistent sidebar, responsive mobile nav, breadcrumbs, workspace switcher, profile menu, search, notification bell, approvals badge, AI assistant entry, shortcuts, role/entitlement visibility).
- **M05:** Unified workspace context & state (eliminate `window.location.reload()` workspace switch, abort stale fetches, tenant-scoped cache keys, clean Realtime lifecycle, consistent date/TZ/currency).
- **M06:** Business OS Overview (consolidated server-side summary BFF reusing `/api/sxie/overview` & analytics, distinguish zero/unavailable/stale/loading, drill-downs).
- **M07:** Global StarX Intelligence assistant (`AutopilotAssistant` context-aware across active module/record, single mount per shell, proposal vs execution states, gateway enforcement).
- **M08:** Global search & command palette (`CommandCenter` + `/api/search` deep links w/ entity IDs, workspace currency, debounced bounded queries, keyboard/a11y).
- **M09:** Unified Inbox (channel connection state, honest Meta gating, retry/error states, internal notes, attachments, server-only mutations).
- **M10:** CRM & customer lifecycle (pipeline, directory, profiles, linked conversations/appointments/orders/tasks, canonical `owner_id`, AI vs verified facts).
- **M11:** Calendar & appointments (Google/Outlook health, availability, conflicts, TZ correctness, reminders, no-show recovery).
- **M12:** Orders & tasks (canonical state transitions, customer/conversation links, reminders, AI proposals, audit history, zero invented payments/inventory).
- **M13:** Cross-module workflows (8 required end-to-end flows with idempotency and linked record integrity).
- **M14:** Agentic Workforce unification (merge overlapping `AI Workforce` + `Workforce V1` navigation into coherent workspace views preserving grandfathered agents & limits).
- **M15:** Autopilot & approvals (autonomy levels, plans, approvals, executions, verified outcomes, pause controls, budget visibility).
- **M16:** Automation & business recovery (triggers, workflows, consent-aware messaging, no-show/reputation recovery, failure/retry visibility).
- **M17:** StarX Connect integration (clients, grants, keys, scopes, usage, revocation, security events, honest host statuses — replace stale `"Ready for M27"` copy).
- **M18:** Guided resumable onboarding (migrate 7 direct browser `supabase` writes to server API, idempotent workspace/trial provisioning, honest Meta notices).
- **M19:** Integrations center (exact 7-axis states, safe connect/disconnect, zero secret exposure, implemented vs planned).
- **M20:** Notifications & activity (global topbar bell, unified customer `/api/notifications`, dedupe, read/unread, preferences, deep links, zero paid vendors).
- **M21:** Billing, settings, team, GDPR & waivers (canonical Creem plans/add-ons, `useEntitlements` single source, roles, invites, security, export/erasure).
- **M22:** Performance & resource efficiency audit (preserve Phase 5.1 gains, zero idle DB/scheduler increase, bundle/render audit).
- **M23:** Accessibility & responsive verification (WCAG 2.2 AA target, desktop/tablet/mobile authenticated flows).
- **M24:** Security & commercial verification (RLS, isolation, role/entitlement gates, CORS/CSRF/rate-limit, expanded `npm run test:schema`).
- **M25:** End-to-end customer acceptance (5 business scenarios: Dental, Fabrication, Coaching, Restaurant, Service).
- **M26:** Independent final audit.
- **M27:** Production release approval gate (stop for explicit owner authorization).
- **M28:** Controlled production verification (no auto-start of Phase 7).

## 3. Target Acceptance Score
Evidence-supported **`>= 9.7 / 10`** (never 10/10); critical security, tenant-isolation, unauthorized-execution, commercial-enforcement, or data-loss defects block acceptance unconditionally.
