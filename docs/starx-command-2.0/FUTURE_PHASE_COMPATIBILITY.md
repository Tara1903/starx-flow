# StarX Command 2.0 — Future-Phase Architectural Compatibility Report

**Status:** Documented foundation — Phases 3, 4, and 5 are **NOT** prematurely implemented here.

---

## Reusable Foundations Exposed by StarX Command 2.0

| Shared Surface | Implementation File(s) | Phase 3: Autopilot & Unified Tool Gateway | Phase 4: Agentic Workforce | Phase 5: StarX Connect |
|---|---|---|---|---|
| **Identity & 5-Taxonomy Separation** | `src/lib/command/permissions.ts`, `src/lib/command/auth.ts` | Separates human operator vs workspace vs AI vs service identities | Bind worker execution strictly to tenant or platform actor taxonomy | Third-party connector actors stay isolated from platform RBAC |
| **Authorization & Step-Up** | `verifyCommandPermission()`, `command_step_up_grants` | Tool actions requiring high-risk sign-off map cleanly to `stepUpScope` | Per-worker permission ceiling derived from allowlists | OAuth/webhook scope enforcement mirrors `platform_role_permissions` |
| **Action Registration & Approval Ledger** | `public.sxie_action_executions` + `src/lib/command/executive.ts` (`ADR-014`) | Reuses sealed approval snapshots & `domain_scope` / `executive_class` | Multi-step workforce proposals write directly to the same ledger | External plugin action requests inherit Class A/B/C/D classification |
| **Capability Discovery** | `src/lib/ai/nvidiaModels.ts`, `src/lib/integrations/healthService.ts` | Gateway queries model capabilities (`imageInput`, `providerSseStreaming`, `nativeToolCalling`) | Dynamic capability matching without hardcoding model quirks | 8-state health matrix provides uniform connector discovery contract |
| **Configuration & Flags** | `platform_config_entries`, `platform_config_versions`, `feature_flags` | Typed `ai.routing.*` and policy flags with optimistic locking | Per-plan/workspace rollout toggles | Connector beta/approval gates reuse `feature_flags` |
| **Credential Resolution** | `src/lib/command/vault.ts` (`platform_provider_credentials`) | Tier 1 runtime lookup with AES-256-GCM + env fallback | Scoped decrypted key retrieval inside server runtime only | Future per-tenant connector secrets reuse `enc:v2:` envelope |
| **Durable Execution & Queues** | `ai_fleet_jobs`, `background_jobs`, `creem_webhook_events` | Idempotent retry/cancel & single-settlement guarantees | Reuses Fleet worker lease model (zero second orchestrator) | Webhook replay & dead-letter model reusable for plugin events |
| **Immutable Audit** | `platform_audit_logs`, `recordCommandAudit()` | Every tool execution & denial appends redacted audit row | Full agent action attribution (`actor_type = 'ai_executive' | 'service'`) | Connector installs/revocations audited identically |
| **Budgets & Telemetry** | `AI_REFERENCE_COSTS`, `ModelGateway.stream()` usage accounting | Internal cost telemetry separated from flat `1 credit/turn` customer policy | Per-job token budget caps & circuit breakers | Per-connector API key rate limits (`consume_rate_limit_token`) |
