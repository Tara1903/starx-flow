# StarX Command 2.0 — System Architecture (Definitive 12-Division HQ)

**Status:** `REVISED_PHASE_0_PLANNING_ONLY` — zero implementation until explicit founder approval.

---

## 1. Dual-Domain Unified Founder Architecture

```mermaid
flowchart TB
  subgraph Identity["Single Identity (Supabase Auth: Password, Passkey, 8-char OTP, OAuth)"]
    U["Founder / Platform Operator Session"]
  end

  U --> PRX["src/proxy.ts (Next.js 16 headers, correlation ID, fast unauth redirect)"]
  PRX --> CTX["Server Context Resolver (signed HttpOnly starx-command-ctx cookie)"]

  subgraph DomainB["Domain B — StarX Command 2.0 (/command/*, /api/command/*)"]
    D1["01 Global Command Center"]
    D2["02 Intelligence Control"]
    D3["03 Secure Credential Vault"]
    D4["04 Website & Content"]
    D5["05 Commercial & Financial"]
    D6["06 Customer & Workspace"]
    D7["07 Growth, Sales & Marketing"]
    D8["08 Infrastructure & Reliability"]
    D9["09 Integration & Dev Platform"]
    D10["10 Platform Config & Automation"]
    D11["11 Security, Gov & Compliance"]
    D12["12 Executive Intelligence"]
  end

  subgraph DomainA["Domain A — Business Workspaces (/dashboard/*, /api/*)"]
    CW["StarX Command Workspace (reused CRM/Inbox/Sales Ops)"]
    TW["Customer Workspaces (strictly isolated)"]
  end

  CTX -->|"platform_user_roles"| DomainB
  CTX -->|"organization_members"| CW
  CTX -. "support_access_grants (TTL <= 240m, audited)" .-> TW
  D7 -. "Reuses, zero duplicate CRM" .-> CW

  subgraph SharedCore["Protected Shared Backend"]
    PG["Supabase PG 17.6 (Category A + RLS)"]
    AUD["Immutable platform_audit_logs"]
    CFG["Unified Config & Flag Engine (Div 10)"]
    APPR["Existing sxie_action_executions (domain_scope)"]
    AI["NVIDIA Lightning + Gemini Flash-Lite + ModelGateway"]
    FL["Fleet / receptionist_jobs + pg_cron + GitHub PQC Cron"]
    CR["Creem MoR + Billing Webhook Lease"]
  end

  DomainB --> PG
  DomainB --> AUD
  DomainB --> CFG
  D12 --> APPR
  D2 --> AI
  D2 --> FL
  D5 --> CR
```

**Five Separated Identity & Auth Taxonomies:**
1. **Platform Roles** (`platform_user_roles` → `platform_roles` → `platform_role_permissions`) — Domain B.
2. **Workspace Roles** (`organization_members.role`) — Domain A.
3. **Sales Actor Profiles** (`sales_agent_profiles`) — internal Command Workspace sales ops.
4. **AI Execution Identities** (`ai_agent`, `ai_executive`) — strictly bounded tool execution, **never** self-approving.
5. **Service Identities** (`service_identities`, PQC Ed25519 + ML-DSA-65) — machine-to-machine cron/internal ops.

---

## 2. Exact Twelve-Division Route Hierarchy

### Domain B UI Routes (`src/app/command/**`, server-gated `layout.tsx`, `noindex`, `no-store`)
| Div | Root Path | Subsections |
|---:|---|---|
| `01` | `/command` | Overview, `/command/actions` (Attention Queue), Global Search & `Ctrl/Cmd+K` |
| `02` | `/command/intelligence-control` | `/providers`, `/models`, `/routing`, `/evaluation`, `/fleet`, `/fleet/jobs/[jobId]`, `/sxie` |
| `03` | `/command/vault` | Inventory (9 categories), `/rotations`, `/expiration`, `/audit` |
| `04` | `/command/website` | `/pages`, `/pages/[pageKey]`, `/seo`, `/media`, `/publications`, `/monitoring` |
| `05` | `/command/commercial` | `/catalog`, `/pricing`, `/subscriptions`, `/entitlements`, `/offers`, `/financials`, `/reconciliation` |
| `06` | `/command/customers` | Directory, `/[userId]`, `/workspaces`, `/workspaces/[orgId]`, `/support-grants`, `/success`, `/demo-leads` |
| `07` | `/command/growth` | `/sales` (unified view over `/api/sales/v1/*` + Command Workspace CRM), `/star`, `/marketing`, `/intelligence` |
| `08` | `/command/infrastructure` | Overview, `/deployments`, `/releases` (Android + web read-only), `/schedulers`, `/incidents`, `/incidents/[id]`, `/recovery` |
| `09` | `/command/integrations` | Channels (8-state matrix), `/webhooks`, `/developer`, `/api-keys`, `/tester`, `/approvals` |
| `10` | `/command/platform-config` | Registry, `/flags`, `/automation`, `/history` |
| `11` | `/command/security` | Overview, `/roles`, `/audit`, `/sessions`, `/compliance` (GDPR/DSR/consent), `/alerts`, `/ai-security` |
| `12` | `/command/executive` | Console, `/reports`, `/actions`, `/approvals`, `/autonomy` |
| Meta | `/command/forbidden` | Least-privilege denied page displaying required permission key |

**Legacy Compatibility:** `/admin` → feature-flagged redirect to `/command` (post-parity); `/admin/login` → `/login?next=/command`; `/admin/setup` → `/command`; `/dashboard/sales` stays operational for Sales Ops operators sharing the exact same backend.

### Domain B API Namespace (`/api/command/**`)
One namespace aligned to the 12 divisions, reusing existing backend services (`IntegrationHealthService`, `keyRegistry`, `androidReleaseStore`, `salesApiService`, `founding100Engine`, `AgentFleetService`, `ModelGateway`, `ActionRegistry`, `enforceEntitlement`, `creemClient`). Existing `/api/admin/*` routes stay backward-compatible (with Phase 1 bug fixes!).

---

## 3. Specialized Architecture Modules
- **Website & Content (`Div 04`):** [WEBSITE_CONTENT_ARCHITECTURE.md](WEBSITE_CONTENT_ARCHITECTURE.md) (typed slot overlay CMS with compile-time TSX fallback; protects 3D WebGL scenes).
- **Governed Config (`Div 10`):** [CONFIGURATION_LIFECYCLE_SPEC.md](CONFIGURATION_LIFECYCLE_SPEC.md) (9-stage lifecycle unifying settings, thresholds, and `ai.routing.*`).
- **Executive Intelligence (`Div 12`):** [EXECUTIVE_INTELLIGENCE_SPEC.md](EXECUTIVE_INTELLIGENCE_SPEC.md) (least-privilege adapters, epistemic separation, Class A/B/C/D tools reusing `sxie_action_executions`).
- **Credential Vault (`Div 03`):** Dual-tier storage — runtime-rotatable AI/email secrets in AES-256-GCM DB vault (`enc:v1:...`, separate `ENCRYPTION_KEY`, unique nonces, key versioning, bounded probe, `grace` rollback + `env` fallback); root infra secrets (`SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`, `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `HYBRID_CRON_*`, `COMMAND_CONTEXT_SECRET`) stay strictly in Vercel/GitHub secret stores!
- **Next.js 16 `src/proxy.ts`:** Verify exact Next.js 16.4.6 `proxy.ts` spec in `node_modules/next/dist/docs/` before Phase 1 coding. Enforces `X-Robots-Tag: noindex`, `Cache-Control: no-store`, `x-correlation-id`, fast unauth redirect (never trusted as sole authorization).
