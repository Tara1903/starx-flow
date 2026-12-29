# Route Inventory (75 Pages, 3 Layouts, 257 API Routes)

## 1. Customer Operational Routes (Phase 6 Primary Scope — 24 Pages + 20 Lazy SPA Sections)
| Route | File | LOC | Shell | Status |
|---|---|---:|---|---|
| `/dashboard` | `src/app/dashboard/page.tsx` | 174 | `DashboardLayout` (standalone) | Active (hosts 20 `?section=` screens) |
| `/dashboard/autopilot` | `src/app/dashboard/autopilot/page.tsx` | 1,193 | **None** (no shared sidebar/topbar) | Active — must adopt shared shell |
| `/dashboard/workforce` | `src/app/dashboard/workforce/page.tsx` | 794 | **None** (embeds `AgentsSection`) | Active — unify w/ `section=agents` |
| `/dashboard/connect` | `src/app/dashboard/connect/page.tsx` | 362 | **None** | Active — stale status labels |
| `/dashboard/settings` | `src/app/dashboard/settings/page.tsx` | 24 | Redirect → `?section=settings` | Active compatibility redirect |
| `/dashboard/sales` | `src/app/dashboard/sales/page.tsx` | 109 | **None** (restricted Sales Ops) | Internal/gated — separate from ordinary customer nav |
| `/app` | `src/app/app/page.tsx` | 33 | Entry/redirect | Inspect in M04 |
| `/chat` | `src/app/chat/page.tsx` | 81 | Customer/web chat | Public/embedded |
| `/oauth/consent` | `src/app/oauth/consent/page.tsx` | 25 | Dedicated consent | Active (Connect OAuth 2.1, `X-Frame-Options: DENY`) |
| `/docs/connect` | `src/app/docs/connect/page.tsx` | 131 | Public docs | Active (live banner updated Phase 5.1) |
| `/book/[orgId]` | `src/app/book/[orgId]/page.tsx` | 524 | Public customer-facing | Active (light theme override) |
| `/intake/[token]` | `src/app/intake/[token]/page.tsx` | 260 | Public customer-facing | Active |
| `/pay/[token]` | `src/app/pay/[token]/page.tsx` | 96 | Public customer-facing | Active |
| `/login` | `src/app/login/page.tsx` | 32 | Auth | Active |
| `/signup` | `src/app/signup/page.tsx` | 74 | Auth | Active |
| `/auth/reset-password` | `src/app/auth/reset-password/page.tsx` | 166 | Auth | Active |
| `/auth/verify-demo` | `src/app/auth/verify-demo/page.tsx` | 142 | Auth | Active |
| `/setup` (+8 steps) | `src/app/setup/**/page.tsx` | 1,711 | `src/app/setup/layout.tsx` (146 LOC) | Active (7 direct DB mutations in store!) |

Setup sub-routes: `/setup` (6), `/setup/welcome` (123), `/setup/account` (254), `/setup/ai` (300), `/setup/whatsapp` (391), `/setup/instagram` (259), `/setup/sms` (44), `/setup/test` (181), `/setup/launch` (153).

### Lazy SPA Sections Inside `/dashboard?section=...` (`src/screens/dashboard/`, 20 Files)
`overview` (`OverviewSection.tsx`, 79), `conversations` (`ConversationsSection.tsx`, 26), `crm` (`CrmSection.tsx`, 1,385), `calendar` (`CalendarSection.tsx`, 825), `orders` (`OrdersSection.tsx`, 562), `tasks` (`TasksSection.tsx`, 365), `knowledge` (`KnowledgeSection.tsx`, 1,227), `agents` (`AgentsSection.tsx`, 1,776 + `FleetExecutions.tsx`, 479), `playground` (`AIPlaygroundSection.tsx`, 20), `voice` (`VoiceSection.tsx`, 902 — simulation only), `os` (`BusinessOSSection.tsx`, 1,031), `workflows` (`WorkflowsSection.tsx`, 475), `workflow_editor` (`WorkflowEditor.tsx`, 1,037), `analytics` (`AnalyticsSection.tsx`, 235), `channels` (`ChannelsSection.tsx`, 18), `team` (`TeamSection.tsx`, 356), `settings` (`SettingsSection.tsx`, 2,769), `sales` (`SalesOpsSection.tsx`, 1,613).

## 2. Platform Admin / StarX Command Routes (STRICTLY SEPARATE — 18 Pages)
- `/admin` (189), `/admin/login` (215), `/admin/setup` (15)
- `/command` (501), `/command/autopilot` (490), `/command/commercial` (676), `/command/connect` (248), `/command/customers` (285), `/command/executive` (255), `/command/growth` (162), `/command/infrastructure` (184), `/command/integrations` (282), `/command/intelligence-control` (529), `/command/platform-config` (290), `/command/security` (161), `/command/vault` (315), `/command/website` (382), `/command/workforce` (294)
- Shell: `src/app/command/layout.tsx` (30 LOC, loads `Geist`, `robots: noindex`).

## 3. Public Marketing & Prototype Routes (33 Pages — Preserve Untouched)
- Core marketing: `/`, `/about`, `/company`, `/contact`, `/demo`, `/features`, `/how-it-works`, `/integrations`, `/pricing`, `/privacy`, `/product`, `/security`, `/support`, `/terms`.
- SEO/Verticals/Content: `/ai-agents`, `/ai-automation`, `/ai-customer-support`, `/business-workflow-automation`, `/compare/[competitorId]`, `/industries`, `/industries/[industryId]`, `/instagram-ai-automation`, `/resources`, `/resources/[deckId]`, `/resources/articles/[articleSlug]`, `/scenarios/ai-agents`, `/use-cases/whatsapp-automation`, `/whatsapp-ai-chatbot`.
- Prototypes (do not expose in customer nav): `/cursor-playground` (51), `/motion-prototype` (15), `/optical-studio` (17).

## 4. API Route Groups (`src/app/api/`, 257 `route.ts` Total)
- **Customer Business OS (168):** `addons`(2), `agents`(4), `ai`(2), `analytics`(1), `appointments`(2), `auth`(2), `automation`(1), `autopilot`(16), `billing`(5), `booking`(1), `chat`(2), `connect`(7), `conversations`(6), `crm`(16), `demo`(1), `developer`(1), `downloads`(1), `email`(1), `entitlements`(1), `gdpr`(2), `health`(1), `industries`(5), `intake`(4), `integrations`(32), `intelligence`(2), `jobs`(1), `knowledge`(5), `mcp`(1), `meta`(4), `mobile`(6), `onboarding`(1), `orders`(1), `payments`(1), `receptionist`(1), `search`(1), `settings`(1), `sxie`(11), `tasks`(2), `team`(3), `usage`(1), `voice`(1), `webhook`(2), `webhooks`(1), `whatsapp`(2), `workflows`(3), `workforce`(21).
- **Platform / Admin / Internal (68):** `command`(36), `admin`(8), `sales`(24).
- **System / Cron (1):** `cron`(1).
- **Note on missing route:** No unified customer `/api/notifications` web route (only `/api/autopilot/notifications` and `/api/mobile/v1/notifications/*`) and no consolidated `/api/dashboard/overview` BFF route (though `/api/sxie/overview` and `/api/mobile/v1/dashboard/summary` exist!).

## 5. Layouts & Middleware Proxy
- `src/app/layout.tsx` (148 LOC), `src/app/command/layout.tsx` (30 LOC), `src/app/setup/layout.tsx` (146 LOC). **Missing:** `src/app/dashboard/layout.tsx`.
- `src/proxy.ts` (55 LOC; Next 16 proxy replacement for `middleware.ts`): injects `x-correlation-id`, `X-Robots-Tag: noindex`, `Cache-Control: no-store`, and `X-Frame-Options: DENY` for `/command`, `/api/command`, `/oauth`. *(Note: `/dashboard/:path*` is NOT yet in `proxy.ts` matcher — recommend adding `X-Robots-Tag: noindex` + correlation ID in M04/M24.)*
