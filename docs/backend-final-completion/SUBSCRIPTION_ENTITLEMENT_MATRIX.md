# Subscription Entitlement Matrix (`CANONICAL_PLANS` v1.0.0)

Source of truth: [`src/lib/plans.ts`](../../src/lib/plans.ts), [`src/lib/entitlements/entitlementEngine.ts`](../../src/lib/entitlements/entitlementEngine.ts), [`src/lib/entitlements/enforceEntitlement.ts`](../../src/lib/entitlements/enforceEntitlement.ts).

## 1. Canonical Plans & Commercial Pricing

| Dimension | Free Trial (`trial`) | Single Platform (`single_platform`) | Starter (`starter`) | Growth (`growth`) | Pro (`pro`) |
|---|---|---|---|---|---|
| Monthly USD | `$0` (7 days) | `$19/mo` | `$29/mo` | `$59/mo` | `$99/mo` |
| Annual USD (2 months free) | N/A | `$190/yr` | `$290/yr` | `$590/yr` | `$990/yr` |
| Channels | 5 platforms (1 connected each) | 1 chosen channel (`selectedPlatform`) | All 5 channels | All 5 channels | All 5 channels |
| Workspaces | `1` | `1` | `1` | `3` | `5` |
| Team members | `2` | `3` | `5` | `15` | `30` |
| AI credits / month | `100` (non-renewable) | `2,000` | `4,000` | `10,000` | `20,000` |
| AI agents | `1` | `3` | `5` | `15` | `30` |
| CRM contacts | `100` | `2,500` | `5,000` | `25,000` | `100,000` |
| Knowledge sources | `3` | `10` | `25` | `100` | Unlimited / catalog cap |
| Active workflows | `3` | `10` | `25` | `100` | Pro cap |
| Analytics history window | `7 days` | `90 days` | `180 days` | `365 days` | Full Pro window |
| Can purchase add-ons | `false` (`403`) | `true` | `true` | `true` | `true` |

## 2. Server-Enforced Feature Flags & API Gateways

| Feature Flag | Minimum Plan | Enforcing Server Route(s) |
|---|---|---|
| `multiple_workspaces` | `growth` (`$59`) | `POST /api/team/workspaces` |
| `unified_cross_channel_inbox` | `starter` (`$29`) | Unified inbox & multi-channel routes |
| `cross_platform_automation` | `starter` (`$29`) | `POST/PATCH /api/workflows`, `POST /api/crm/sequences` (`channel='multi'`) |
| `digital_waivers`, `health_intake_forms` | `starter` (`$29`) | `GET/POST /api/intake/templates`, `POST /api/intake/requests` |
| `advanced_analytics` | `growth` (`$59`) | `GET /api/analytics/summary?scope=advanced` |
| `custom_reporting`, `highest_queue_priority` | `pro` (`$99`) | `GET /api/analytics/summary?scope=custom` |
| `ai_knowledge_base`, `ai_knowledge_sources` limit | `trial`+ (quota-gated) | `POST /api/knowledge/ingest` |
| `crm_sequences` | `trial`+ (channel & limit-gated) | `POST /api/crm/sequences`, `POST /api/crm/sequences/[id]/enroll` |
| `google_calendar`, `outlook_calendar` | `trial`+ (calendar quota + read-only gate) | `POST /api/integrations/calendar`, `GET/POST /api/appointments` |
| Single Platform channel isolation | `single_platform` | `enforceEntitlement({ channel })` across messaging, workflows, sequences, email |
| Expired / Read-only write protection | Any expired/cancelled non-exempt org | `enforceEntitlement({ requireWriteAccess: true })` (CRM, agents, intake, workflows, settings, team) |
| Billing checkout recovery on expired workspace | Owner/Admin | Intentionally exempt from `requireWriteAccess` so workspace can upgrade/renew via Creem |
| Protected Meta Reviewer Workspace | Exempt (`16d2ff94-4ff4-4909-a93b-25ffcb12df29`) | Preserved exempt from trial/read-only lockouts via `PROTECTED_REVIEWER_ORG_IDS` |
