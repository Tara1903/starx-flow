# 03 — Feature, Role & API Coverage Matrix (M00 Baseline)

Repository contains **~195 API route handlers** (`src/app/api/**/route.ts`) and **~75 page routes** (`src/app/**/page.tsx`). Only **6** mobile-specific endpoints exist under `/api/mobile/v1/*`. Native clients reuse verified first-party REST/Bearer endpoints directly without rebuilding business logic.

| Product Area | Web Route(s) | Verified Backend API Contract(s) | Full (9) | Watch (2) | TV (2) | Offline Policy | Current `mobile/` |
|---|---|---|---|---|---|---|---|
| Auth & Onboarding | `/login`, `/signup`, `/setup/*` | `/api/auth/otp/{send,verify}`, `/api/onboarding`, `/api/onboarding/checklist`, Supabase GoTrue | Full | Paired | QR/device-code | Online-only | Partial (numeric OTP bug) |
| Workspaces & Team | `/dashboard/settings`, `/signup/invite` | `/api/team`, `/api/team/workspaces`, `/api/team/accept`, `/api/entitlements` | Full | Active org label | Scoped org | Cached meta (read) | Missing |
| Business OS Overview | `/dashboard` | `/api/dashboard/overview`, `/api/mobile/v1/dashboard/summary`, `/api/sxie/overview` | Full | Glance KPIs | Read-only 10ft | Cached w/ stale tag | Partial (`agents:[]` bug) |
| Unified Inbox | `/dashboard` (Inbox) | `/api/conversations`, `/api/conversations/[id]/{messages,presence,suggest,summary}` | Full | Quick reply/alert | Count only | Drafts + read cache | Partial |
| Channels & Integrations | `/dashboard`, `/setup/*` | `/api/integrations/{channels/connect,channels/verify,health,catalog/*,instagram/*,messenger/*,whatsapp/*,email/*}` | Full | Status alert | None | Online-required | Missing |
| CRM & Pipelines | `/dashboard` (CRM) | `/api/crm/{leads,deals,pipelines,sequences,filters,duplicates,customers/*,finder/*}` | Full | Alert only | Aggregate only | Read cache + safe tasks | Partial |
| Calendar & Booking | `/dashboard`, `/book/[orgId]` | `/api/appointments`, `/api/appointments/[id]`, `/api/integrations/{calendar,google/*,microsoft/*}` | Full | Agenda/remind | Privacy agenda | Read cache | Partial |
| Orders | `/dashboard` (Orders) | `/api/orders`, `/api/payments/[token]` | Full | Alert only | Aggregate only | Read cache | Partial |
| Billing & Subscriptions | `/dashboard/settings`, `/pricing` | `/api/billing/{checkout,portal,invoices,subscription,webhook}`, `/api/addons/*`, **`/api/webhook/creem`** (`polar` = `410`) | Full (browser checkout) | Alert only | None | Online-only (never queue) | Missing |
| AI Workforce | `/dashboard/workforce` | `/api/workforce/{agents,teams,runs,budgets,connections,mcp,memory,observability,templates,impact,builder/*,workflows/*}`, `/api/agents/*` | Full | Approval view | Summary only | Online-only approvals | Partial (legacy) |
| Autopilot | `/dashboard/autopilot` | `/api/autopilot/{objectives,plans,policies,executions,approvals,chat,conversations,health,impact,memory,notifications,proactive,quotations,roles,waitlist}` | Full | Eligible approval | Summary only | Online-only approvals | Missing |
| Intelligence & Knowledge | `/dashboard` (KB) | `/api/sxie/{overview,actions,compute,conflicts,events/replay,insights,learning,plans}`, `/api/knowledge/*`, `/api/ai/{activity,sandbox}` | Full | None | None | Read cache | Partial (`AiPlayground`) |
| Automation / Workflows | `/dashboard` (Workflows) | `/api/workflows`, `/api/workflows/[id]`, `/api/workflows/templates`, `/api/automation/recovery` | Full | Status alert | Summary only | Read cache | Partial |
| StarX Connect | `/dashboard/connect`, `/oauth/consent` | `/api/connect/{grants,keys,oauth/*}`, `/api/mcp` (`503` gated) | Full | None | None | Online-only | Missing |
| Analytics | `/dashboard` (Analytics) | `/api/analytics/summary` (uses Phase 5.3 single-trip SQL RPC) | Full | Key KPIs | Read-only charts | Read cache w/ stale | Partial |
| Settings, Privacy & GDPR | `/dashboard/settings` | `/api/settings/profile`, `/api/gdpr/{export,delete}`, `/api/intake/*` | Full | Prefs | Idle lock | Online-only GDPR | Partial |
| Notifications & Command | `/dashboard`, `/command/*` | `/api/notifications`, `/api/mobile/v1/notifications/*`, `/api/search`, `/api/command/*` (owner/role-gated) | Full | Alerts + quick action | Indicators | Feed cache | Partial (FCM only) |
| Sales Ops (restricted) | `/dashboard/sales` | `/api/sales/v1/*` (strictly role-gated) | Role-gated | None | None | Online-only | Missing |
| Sync & Releases | — | `/api/mobile/v1/sync`, `/api/mobile/v1/releases/latest` | Full | Limited | Limited | Cursor sync | Partial |

> **Rule:** Platform-owner `/api/admin/*` and `/api/command/*` surfaces must **never** be exposed to ordinary tenant accounts. Voice simulation (`/api/voice/simulate`) remains gated OFF (`NEXT_PUBLIC_ENABLE_VOICE_SIMULATION=false`, D-603).
