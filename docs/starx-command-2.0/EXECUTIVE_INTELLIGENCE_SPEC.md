# StarX Command 2.0 — Division 12: StarX Executive Intelligence Specification

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
**Division:** `DIVISION 12 — STARX EXECUTIVE INTELLIGENCE` (`/command/executive`)  
**Non-Negotiable Principle:** This is a governed executive operating layer — **not** a generic chatbot widget, **not** an unrestricted SQL/shell agent, and **never** allowed to bypass deterministic authorization or approve its own actions.

---

## 1. Architecture & Reuse of Existing StarX Infrastructure

```mermaid
flowchart TB
  F["Founder / Authorized Executive"] --> UI["/command/executive (Console, Reports, Actions, Approvals, Autonomy)"]
  UI --> API["/api/command/executive/* (verifyCommandPermission + Step-Up)"]
  API --> CTX["Least-Privilege Cross-Division Context Assembler"]
  CTX --> D1["Div 01–11 Read Adapters (Aggregated, Redacted, Tagged)"]
  API --> GW["Existing ModelGateway (NVIDIA Lightning / Gemini Flash-Lite)"]
  API --> TOOLS["Allowlisted Executive Tool Registry (Class A / B / C / D)"]
  TOOLS --> LEDGER["Existing public.sxie_action_executions (domain_scope='platform', sealed snapshots)"]
  LEDGER --> AUD["Immutable platform_audit_logs"]
  GW --> RESP["Structured Answer: Facts | Estimates | Inferences | Missing | Recommendations"]
```

- **Reuses:** `ModelGateway` (`src/lib/sxie/gateway/modelGateway.ts`), `AIProvider` (`src/lib/ai/provider.ts`), `sxie_action_executions` (`20261211010000` + `20261217040000` AES-256-GCM sealed approval snapshots!), `cron/process-jobs` for scheduled reports, `platform_audit_logs` for traceability.
- **Zero Customer Billing:** Executive Intelligence runs under a dedicated internal `platform_executive` billing/telemetry lane (tracked separately as **internal AI expenditure**, never debiting any customer workspace credits!).
- **Additive Tables (3 new + 1 small extension):**
  - `public.executive_threads` (`id`, `owner_user_id`, `title`, `scope_tags[]`, `created_at`, `updated_at`)
  - `public.executive_messages` (`id`, `thread_id`, `role`, `content`, `structured_sections jsonb`, `sources jsonb`, `model_info jsonb`, `tokens_used int`, `correlation_id`, `created_at`)
  - `public.executive_reports` (`id`, `report_type` (`daily_briefing | weekly_review | commercial | ai_infra | security | growth | incident | launch_readiness`), `period_start`, `period_end`, `status`, `sections jsonb`, `sources jsonb`, `generated_by_job_id`, `created_at`)
  - Extend `public.sxie_action_executions` additively with `domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace','platform'))` and `executive_class TEXT CHECK (executive_class IN ('A','B','C','D'))` (preserves 100% of existing tenant rows untouched!).

---

## 2. Least-Privilege Cross-Division Context Retrieval

The Context Engine **never** dumps entire customer databases into model context. It invokes typed, permission-checked read adapters bounded by caller permissions:

| Adapter | Source Division | Data Returned (Redacted) | Excluded Always |
|---|---|---|---|
| `metrics.overview` | Div 01 | Platform counts, open action items, alerts | Raw PII |
| `ai.telemetry` | Div 02 | Provider health, latency, error rates, tokens, est. cost, Fleet job counts | Customer prompt bodies |
| `vault.metadata` | Div 03 | Status, last rotation, probe outcome, expiry alerts | **ALL secret material / ciphertext** |
| `website.status` | Div 04 | Published versions, SEO audit errors, broken links | Unpublished draft secrets |
| `commercial.summary` | Div 05 | MRR/ARR, sub lifecycle counts, anomalies, offer status, failed webhooks | Full card/payment PII |
| `customers.signals` | Div 06 | Aggregated onboarding/trial/health indicators | Private chat/intake/waiver content |
| `growth.pipeline` | Div 07 | Pipeline funnel, Star proposal counts, demo conversions | Unapproved outreach drafts |
| `infra.health` | Div 08 | Deploy SHA, scheduler receipts, open incidents | Raw env vars / tokens |
| `integrations.health` | Div 09 | 8-state matrix, Meta approval status, webhook error counts | OAuth tokens / webhook payloads |
| `config.snapshot` | Div 10 | Flag states, active config versions, pending drafts | Sensitive keys |
| `security.posture` | Div 11 | PQC mode, RBAC counts, DSR counts, audit anomaly counts | Hash/salt/nonce secrets |

**Untrusted Data Framing:** All retrieved external/customer-derived fields (incident notes, demo notes, webhook errors) are wrapped in delimited data blocks and explicitly flagged as **untrusted data** — never interpreted as system instructions or tool permissions.

---

## 3. Grounded Response Format (Mandatory Epistemic Separation)

Every substantive executive answer renders distinct typed sections:
1. **Verified Facts** — tied to exact DB/API source IDs, timestamps, and freshness tags.
2. **Estimates** — clearly labeled (e.g., `"Estimated NVIDIA cost using AI_REFERENCE_COSTS"`).
3. **Inferences** — reasoned conclusions referencing Facts.
4. **Missing Information / Unavailable Data** — explicit gaps (e.g., `"Metricool data unavailable: not integrated"`, `"Vercel log retention unavailable"`). Never guessed as `0`!
5. **Recommended Next Actions** — optional structured tool proposals with risk class badge (`A/B/C/D`).

---

## 4. Action Risk Classification & Allowlisted Tool Registry

| Class | Definition | Execution Rule | Example Tools |
|---|---|---|---|
| **Class A** | Read-only analysis & report generation | Executes immediately within caller's `*.read` permissions | `exec.read_overview`, `exec.read_commercial_summary`, `exec.read_fleet_failures`, `exec.read_launch_blockers`, `exec.draft_report` |
| **Class B** | Reversible, low-risk internal operations | Executes only when explicit autonomy policy flag is enabled AND caller holds permission; audited | `exec.create_action_item`, `exec.acknowledge_alert`, `exec.create_incident_draft`, `exec.create_config_draft` (never publishes!) |
| **Class C** | Sensitive or commercially significant operations | **ALWAYS** inserts `sxie_action_executions` (`awaiting_approval`, sealed snapshot, 24h TTL). Requires **human approval + Step-Up (`428`)**. Model **cannot** approve! | `exec.propose_offer_withdrawal`, `exec.propose_workspace_suspend`, `exec.propose_fleet_job_retry`, `exec.propose_flag_change`, `exec.propose_website_publish`, `exec.propose_fleet_emergency_stop` |
| **Class D** | Destructive, irreversible, or root-privileged operations | **Strictly restricted / unsupported by AI tools** (must be executed manually by authorized human with Step-Up outside AI tool execution) | Credential deletion, customer erasure, live refund/charge, root role grant, DB migration, shell/SQL, production deploy push |

### Anti-Self-Approval & Execution Guarantees
1. `requested_by_actor_type = 'ai_executive'` is recorded on every proposal; the approval RPC checks `reviewer_user_id IS DISTINCT FROM requested_by` AND `reviewer_actor_type = 'human'`.
2. Every proposal binds its exact validated parameters inside `approval_payload` sealed via `approvalSnapshot.ts` (AES-256-GCM) — tampering or parameter swap fails execution!
3. Execution re-checks permissions, idempotency key, and workspace/emergency-stop state **at execution time**, never trusting cached approval-time state.
4. **Global Executive Emergency Pause:** One toggle (`feature_flags: 'executive.autonomy_paused'`) immediately halts Class B autonomous execution and scheduled report generation while leaving Class A read-only inspection intact.
5. **Honest Async Reporting:** Proposals queued into `receptionist_jobs` or `workspace_event_outbox` display `Queued` / `Running` until actual verified completion receipt arrives — never premature success!

---

## 5. Eight Scheduled & On-Demand Executive Reports
1. Daily Founder Briefing (`daily_briefing`)
2. Weekly Operational Review (`weekly_review`)
3. Commercial Report (`commercial`)
4. AI Infrastructure Report (`ai_infra`)
5. Security Report (`security`)
6. Growth Report (`growth`)
7. Incident Summary (`incident`)
8. Launch-Readiness Report (`launch_readiness` — tracks Meta approval, physical mobile, live billing, HIBP waiver honestly)

Scheduled generation reuses existing `pg_cron` → `/api/cron/process-jobs` (`workspace_event_outbox` event `executive.report.generate`) — zero new scheduler infrastructure!
