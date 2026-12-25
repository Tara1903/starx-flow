# Implementation Roadmap — Phase 6 (M00–M28)

> **STOP GATE:** Execution halts at **M02** pending owner approval + Phase 5.1 24h observation review (`>= 2026-12-24 17:45:32 IST`). All effort estimates are engineering-session estimates (₹0 external cost).

| Wave | Milestones | Core Deliverables | Dependencies | Est. Effort |
|---|---|---|---|---|
| **Wave 0 (Done)** | **M00–M02** | Read-only audit, 27 planning docs, `execution-state.json` checkpoint, owner approval gate | None | Done |
| **Wave 1: Foundation** | **M03** Unified Design System | CSS cascade dedupe, light/dark token parity in 9 UI primitives, `GlassSheet`/`GlassTooltip` a11y, `audit-design-consistency.ts` expansion, wrong-region literal fix, font scoping (D-601) | M02 Approval | 1 session |
| | **M04** Shared App Shell | `src/app/dashboard/layout.tsx`, persistent sidebar/topbar/mobile nav, breadcrumbs, profile menu, notification bell slot, AI button, remove eager Sales Ops probe, `/dashboard/:path*` in `proxy.ts`, retire `MobileFloatingNavigation` wrong labels | M03 | 1 session |
| | **M05** Workspace Context & State | `WorkspaceContextProvider` (zero-reload switch, `workspaceGeneration`, `AbortController`, store resets, single entitlement fetch), migrate 11 direct browser writes + fix unscoped `public:execution_logs` Realtime | M04 | 1 session |
| **Wave 2: Cockpit & AI** | **M06** Business OS Overview | Consolidated Overview BFF, honest per-block states (`ok`/`unavailable`/`stale`/`empty`), setup checklist, insights/approvals summary, resolve `BusinessOSSection` overlap (D-602) | M05 | 0.75 session |
| | **M07** Global AI Assistant | Single `AutopilotAssistant` mount in shared layout, validated `activeContext`, 5 distinct execution cards, `⌘J` trigger | M05 | 0.5 session |
| | **M08** Global Search & Palette | Entity-ID deep links (5 missing types), workspace currency, expanded `QUICK_NAV_ITEMS`, debounce/abort/a11y combobox | M05 | 0.5 session |
| | **M20** Notifications & Activity | Unified `/api/notifications`, topbar bell popover, dedupe, read/unread, preferences, deep links | M05 | 0.75 session |
| **Wave 3: Core Operations** | **M09** Unified Inbox | Channel states, honest Meta badges, delivery retry/error UI, notes, attachments, deep link `?conversationId=` | M05–M08 | 0.75 session |
| | **M10** CRM & Lifecycle | Customer profile links, pipeline/directory/sequences, canonical `owner_id`, AI-vs-fact badges, consent suppression banner | M05–M09 | 0.75 session |
| | **M11** Calendar & Appointments | Google/Outlook health, conflicts, TZ correctness, reminders, no-show recovery, `?appointmentId=` | M05, M10 | 0.5 session |
| | **M12** Orders & Tasks | Detail drawers, customer/conv linkage, canonical transitions, reminders, `?orderId=`/`?taskId=` | M05, M10 | 0.5 session |
| | **M13** Cross-Module Workflows | Verify all 8 linked flows end-to-end (idempotency + recovery + consent stop) | M09–M12 | 0.75 session |
| **Wave 4: AI, Connect & Admin** | **M14** Workforce Unification | Unify `AgentsSection` + `/dashboard/workforce` inside shared shell, preserve grandfathered agents & limits | M04–M05 | 0.75 session |
| | **M15** Autopilot & Approvals | Adopt shared shell, unify goals/objectives (`BusinessOSSection`), approvals badge sync, budgets/pause | M04–M07 | 0.75 session |
| | **M16** Automation & Recovery | Triggers/workflows/recovery/consent UX, failure visibility, duplicate prevention | M05, M10, M13 | 0.5 session |
| | **M17** StarX Connect | Adopt shared shell, fix stale `"Ready for M27"` labels, grants/keys/scopes/revocation/usage/security events | M04–M05 | 0.5 session |
| | **M18** Guided Onboarding | Server-API backed resumable 9-step flow, idempotent workspace/trial, honest Meta notices | M05 | 0.75 session |
| | **M19** Integrations Center | Unified 7-axis states, safe connect/disconnect, zero secret exposure, implemented vs planned | M04–M05 | 0.5 session |
| | **M21** Billing, Settings & Team | Canonical plans/add-ons, `isReadOnly` sidebar + banner, Team RBAC, GDPR, waivers, clean `SettingsSection` region display | M04–M05 | 0.75 session |
| **Wave 5: Quality & Release** | **M22** Performance Audit | Network waterfall, bundle sizes, zero idle DB/scheduler regression, font/render audit | M03–M21 | 0.5 session |
| | **M23** A11y & Responsive QA | WCAG 2.2 AA, dark/light × desktop/tablet/mobile authenticated Playwright screenshots | M03–M21 | 0.75 session |
| | **M24** Security & Commercial | Cross-tenant IDOR, workspace-switch race, RBAC/entitlement matrix, schema gate expansion, secret scan | M03–M21 | 0.75 session |
| | **M25** E2E Customer Acceptance | 5 business scenarios (Dental, Fabrication, Coaching, Restaurant, Service) | M22–M24 | 1 session |
| | **M26** Independent Final Audit | Separate reviewer/auditor pass, repair & retest findings | M25 | 0.75 session |
| | **M27** Production Approval Gate | Candidate SHA, diffs, hashes (expected 0 migrations), rollback plan — **STOP for owner sign-off** | M26 | 0.25 session |
| | **M28** Controlled Prod Verify | Protected GHA deploy, bounded hosted smoke, authenticated workflows, resource delta check | M27 Approval | 0.5 session |

**Total Estimated Scope:** ~16 focused engineering sessions across 5 sequential waves (plus Phase 5.1 observation review before Wave 1).
