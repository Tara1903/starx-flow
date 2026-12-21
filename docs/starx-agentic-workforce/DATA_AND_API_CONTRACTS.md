# StarX Agentic Workforce V1 — Data & API Contracts

**Status:** Milestone 00 Proposed Schema & API Surface (4 additive SQL migrations total, `110 → 114` local; `70 → 74` hosted only after explicit authorization).

---

## 1. Reused Existing Tables (Unchanged Ownership)

- `public.organizations`, `public.organization_members`, `public.profiles`
- `public.agents` (extended additively — single canonical agent identity!)
- `public.fleet_emergency_stops`, `public.receptionist_jobs`, `public.ai_intelligence_traces`
- `public.connected_accounts` (`UNIQUE (organization_id, provider)` preserved untouched!)
- `public.oauth_states` (extended additively with PKCE columns!)
- `public.workflows`, `public.leads`, `public.appointments`, `public.orders`, `public.tasks`, `public.conversations`, `public.knowledge_documents`
- `public.sxie_memories`, `public.workspace_event_outbox`, `public.workspace_insights`, `public.workspace_knowledge_gaps`
- `public.autopilot_*` (all 23 tables incl. `autopilot_executions`, `autopilot_approvals`, `autopilot_policies`, `autopilot_budget_*`, `autopilot_investigation_counters`, `autopilot_impact_events`)
- `public.platform_audit_logs` (strictly immutable trigger preserved!), `public.platform_provider_credentials` (Tier 1 Vault — separate from customer connections!), `public.command_step_up_grants`

## 2. Candidate Additive Database Migrations (4 Files)

### Migration 1: `20261222010000_workforce_v1_core_registry.sql`
- **`ALTER TABLE public.agents`:** `domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace','platform'))`, `department_key TEXT`, `template_key TEXT`, `lifecycle_state TEXT NOT NULL DEFAULT 'active' CHECK (lifecycle_state IN ('draft','validation','testing','approval','activation','running','paused','suspended','degraded','archived','version_replacement'))`, `active_version_id UUID`, `autonomy_level SMALLINT NOT NULL DEFAULT 2 CHECK (autonomy_level BETWEEN 1 AND 5)`, `prohibited_actions TEXT[] NOT NULL DEFAULT ARRAY[]::text[]`, `working_hours_json JSONB`, `objectives_json JSONB NOT NULL DEFAULT '[]'::jsonb`, `escalation_user_ids UUID[] NOT NULL DEFAULT ARRAY[]::uuid[]`, `memory_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb`, `budget_limits_json JSONB NOT NULL DEFAULT '{}'::jsonb`, `quality_criteria_json JSONB NOT NULL DEFAULT '{}'::jsonb`, `recovery_policy_json JSONB NOT NULL DEFAULT '{}'::jsonb`, `is_custom_billable_slot BOOLEAN NOT NULL DEFAULT false`. *(Safe defaults preserve every existing row and legacy trigger `protect_fleet_config()`.)*
- **`workforce_agent_versions`:** `id`, `agent_id REFERENCES public.agents(id) ON DELETE CASCADE`, `domain_scope`, `organization_id`, `version_num INT`, `snapshot_json JSONB` (immutable full config/perms/tools/prompt/budget/autonomy), `config_digest TEXT`, `lifecycle_state`, `requires_reauth BOOLEAN`, `approved_by UUID`, `approved_at TIMESTAMPTZ`, `created_by UUID`, `created_at TIMESTAMPTZ`, `UNIQUE (agent_id, version_num)`.
- **`workforce_connection_grants`:** `id`, `domain_scope`, `organization_id`, `agent_id REFERENCES public.agents(id) ON DELETE CASCADE`, `agent_version_id`, `connection_kind TEXT CHECK (connection_kind IN ('legacy_connected_account','workforce_external_connection'))`, `connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE CASCADE`, `external_connection_id UUID` (FK added in Mig 2), `allowed_operations TEXT[]`, `denied_operations TEXT[]`, `max_risk_class TEXT CHECK (max_risk_class IN ('class_a_read','class_b_draft','class_c_approval'))`, `allowed_scopes TEXT[]`, `status TEXT CHECK (status IN ('active','paused','revoked'))`, `granted_by UUID`, `revoked_at TIMESTAMPTZ`, `UNIQUE` composite.
- **Trigger update:** Extend `protect_fleet_config()` (or sibling `protect_workforce_config()`) so `authenticated`/`anon` cannot directly mutate `lifecycle_state`, `active_version_id`, `autonomy_level`, `domain_scope`, or `prohibited_actions` via PostgREST — server API only!

### Migration 2: `20261222020000_workforce_v1_connections_and_mcp.sql`
- **`ALTER TABLE public.oauth_states`:** `code_challenge TEXT`, `code_challenge_method TEXT CHECK (code_challenge_method IN ('S256'))`, `encrypted_code_verifier TEXT`, `requested_scopes TEXT[]`, `connection_instance_id UUID`.
- **`workforce_external_connections`:** `id`, `domain_scope`, `organization_id`, `provider_key TEXT`, `instance_label TEXT`, `auth_kind TEXT CHECK (auth_kind IN ('oauth2','oauth2_pkce','api_key','bearer_token','webhook_only','none'))`, `adapter_kind TEXT CHECK (adapter_kind IN ('native','custom_rest','mcp_remote'))`, `linked_connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE SET NULL`, `base_url TEXT` (HTTPS only, validated), `encrypted_credentials TEXT` (`enc:v2:` ONLY — no plaintext!), `encryption_key_version TEXT DEFAULT 'v2'`, `secret_fingerprint TEXT`, `secret_last4 TEXT`, `granted_scopes TEXT[]`, `token_expires_at TIMESTAMPTZ`, `refresh_lock_until TIMESTAMPTZ`, `status TEXT CHECK (status IN ('pending_setup','connected','degraded','expired','revoked','paused','unavailable'))`, `readiness_tier TEXT`, `health_json JSONB`, `last_checked_at TIMESTAMPTZ`, `last_error_redacted TEXT`, `rate_limit_rpm INT`, `UNIQUE (organization_id, provider_key, instance_label)`.
- **`workforce_mcp_servers`:** `id`, `domain_scope`, `organization_id`, `connection_id UUID REFERENCES workforce_external_connections(id) ON DELETE CASCADE`, `endpoint_url TEXT`, `transport TEXT CHECK (transport IN ('streamable_http','sse_legacy'))` *(NO `stdio`!)*, `protocol_version TEXT`, `server_name TEXT`, `server_version TEXT`, `server_identity_hash TEXT`, `capabilities_json JSONB`, `last_negotiated_at TIMESTAMPTZ`, `health_status TEXT`, `timeout_ms INT DEFAULT 10000 CHECK (timeout_ms BETWEEN 1000 AND 30000)`, `max_response_bytes INT DEFAULT 262144 CHECK (max_response_bytes <= 1048576)`, `status TEXT CHECK (status IN ('active','paused','drift_suspended','revoked','error'))`.
- **`workforce_discovered_tools`:** `id`, `mcp_server_id UUID REFERENCES workforce_mcp_servers(id) ON DELETE CASCADE`, `organization_id`, `tool_name TEXT`, `capability_id TEXT` (e.g. `mcp.<serverId8>.<sanitizedTool>`), `description_sanitized TEXT`, `description_sha256 TEXT`, `input_schema_json JSONB`, `output_schema_json JSONB`, `schema_sha256 TEXT`, `is_mutating_hint BOOLEAN`, `assigned_risk_class TEXT CHECK (assigned_risk_class IN ('class_a_read','class_b_draft','class_c_approval','class_d_prohibited'))`, `approval_state TEXT NOT NULL DEFAULT 'quarantined_pending_review' CHECK (approval_state IN ('quarantined_pending_review','approved_read','approved_write','drift_suspended','revoked'))`, `approved_by UUID`, `approved_at TIMESTAMPTZ`, `approved_schema_sha256 TEXT`, `approved_description_sha256 TEXT`, `last_seen_at TIMESTAMPTZ`, `UNIQUE (mcp_server_id, tool_name)`.
- **`ALTER TABLE workforce_connection_grants`** add FK `external_connection_id REFERENCES workforce_external_connections(id) ON DELETE CASCADE`.

### Migration 3: `20261222030000_workforce_v1_teams_tasks_eval.sql`
- **`workforce_teams`:** `id`, `domain_scope`, `organization_id`, `name`, `department_key`, `industry_template_key`, `supervisor_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL`, `objective_id UUID REFERENCES public.autopilot_objectives(id) ON DELETE SET NULL`, `status TEXT CHECK (status IN ('draft','active','paused','archived'))`, `max_delegation_depth INT NOT NULL DEFAULT 3 CHECK (max_delegation_depth BETWEEN 1 AND 5)`, `max_tasks_per_run INT NOT NULL DEFAULT 25 CHECK (max_tasks_per_run BETWEEN 1 AND 100)`, `max_wall_clock_seconds INT NOT NULL DEFAULT 3600`, `budget_credits_monthly INT`, `created_by UUID`, `updated_at TIMESTAMPTZ`.
- **`workforce_team_members`:** `team_id`, `agent_id`, `organization_id`, `team_role TEXT CHECK (team_role IN ('supervisor','specialist','reviewer'))`, `allowed_handoff_agent_ids UUID[]`, `joined_at TIMESTAMPTZ`, `PRIMARY KEY (team_id, agent_id)`.
- **`workforce_task_graphs`:** `id`, `domain_scope`, `organization_id`, `team_id`, `root_agent_id`, `objective_id`, `plan_id`, `correlation_id UUID`, `parent_graph_id UUID`, `trigger_source TEXT`, `idempotency_key TEXT`, `state TEXT CHECK (state IN ('draft','queued','running','awaiting_approval','paused','partially_completed','unknown_external_outcome','completed','failed','cancelled','expired'))`, `delegation_depth INT DEFAULT 0`, `version INT DEFAULT 1`, `budget_credits INT`, `credits_used INT DEFAULT 0`, `deadline_at TIMESTAMPTZ`, `snapshot_json JSONB` (immutable agent versions + policy version at admission), `result_summary_json JSONB`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`, `UNIQUE (domain_scope, idempotency_key)`.
- **`workforce_task_nodes`:** `id`, `graph_id REFERENCES workforce_task_graphs(id) ON DELETE CASCADE`, `organization_id`, `node_key TEXT`, `agent_id`, `agent_version_id`, `capability_id TEXT`, `execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE SET NULL`, `depends_on_keys TEXT[]`, `condition_json JSONB`, `input_redacted_json JSONB`, `output_redacted_json JSONB`, `checkpoint_json JSONB`, `state TEXT CHECK (state IN ('pending','ready','awaiting_approval','running','verifying','retry_scheduled','paused','unknown_external_outcome','completed','failed','skipped','cancelled','dead_letter'))`, `lease_owner TEXT`, `lease_token TEXT`, `lease_expires_at TIMESTAMPTZ`, `heartbeat_at TIMESTAMPTZ`, `attempts INT DEFAULT 0`, `max_attempts INT DEFAULT 3`, `error_code TEXT`, `error_message_redacted TEXT`, `verified BOOLEAN DEFAULT false`, `UNIQUE (graph_id, node_key)`.
- **`workforce_agent_messages`:** `id`, `graph_id`, `organization_id`, `correlation_id`, `parent_execution_id`, `from_agent_id`, `to_agent_id`, `to_human_user_id`, `message_type TEXT CHECK (message_type IN ('task_assignment','context_reference','information_request','progress_update','tool_request','result_submission','verification_request','approval_request','failure','escalation','cancellation','completion'))`, `payload_redacted_json JSONB`, `provenance_json JSONB`, `delegation_depth INT`, `created_at TIMESTAMPTZ`.
- **`workforce_evaluations`:** `id`, `domain_scope`, `organization_id`, `agent_id`, `graph_id`, `node_id`, `execution_id`, `evaluator_kind TEXT CHECK (evaluator_kind IN ('deterministic','model_assisted','human'))`, `checks_json JSONB`, `passed BOOLEAN`, `score NUMERIC(4,3)`, `findings_json JSONB`, `created_at TIMESTAMPTZ`.
- **`ALTER TABLE public.sxie_memories` (additive if absent):** `agent_id UUID`, `team_id UUID`, `objective_id UUID`, `task_graph_id UUID` (keeps existing memory engine 100% compatible!).
- **`ALTER TABLE public.workflows` (additive):** `workforce_graph_template_json JSONB`, `workflow_version INT DEFAULT 1`.

### Migration 4: `20261222040000_workforce_v1_budgets_and_caps.sql`
- **`ALTER TABLE public.autopilot_usage_attribution`:** `agent_id UUID`, `agent_role_key TEXT`, `team_id UUID`, `task_graph_id UUID`, `task_node_id UUID`, `connection_id UUID`, `provider_requests INT DEFAULT 0`, `tool_calls INT DEFAULT 0`.
- **`workforce_budget_policies`:** `id`, `domain_scope`, `organization_id`, `scope_level TEXT CHECK (scope_level IN ('global','organization','workspace','team','agent','objective','execution'))`, `scope_ref TEXT`, `monthly_credits_limit INT`, `monthly_provider_requests_limit INT`, `monthly_provider_tokens_limit BIGINT`, `monthly_tool_calls_limit INT`, `max_concurrent_tasks INT DEFAULT 3`, `max_retries_per_node INT DEFAULT 3`, `max_delegation_depth INT DEFAULT 3`, `rate_limit_rpm INT DEFAULT 30`, `is_paused BOOLEAN DEFAULT false`, `UNIQUE (domain_scope, scope_level, scope_ref)`.
- **`service_role`-only `SECURITY DEFINER` RPCs (`SET search_path = ''`):** `claim_workforce_task_nodes(...)`, `complete_workforce_node_and_unblock(...)`, `admit_workforce_budget_slot(...)`, `quarantine_expired_external_leases(...)`.
- **RLS + Grants on ALL new tables:** RLS enabled, zero `anon`/`PUBLIC` grants, workspace membership scoping (`auth_user_org_ids()`) for customer reads, `service_role`-only for mutations & secrets (NEVER select `encrypted_credentials` to client!).

## 3. REST API Contracts (Additive, Zero Breaking Changes)

### Customer Workforce APIs (`/api/workforce/**`, auth via `authenticateStaffRequest`, workspace-bound, `Cache-Control: no-store`)
- `GET/POST /api/workforce/agents` — list/create (versioned draft)
- `GET/PATCH/DELETE /api/workforce/agents/[id]` — detail, update (creates version if material), archive
- `POST /api/workforce/agents/[id]/lifecycle` — validate, test (dry-run), request approval, activate, pause, suspend, rollback, duplicate
- `GET /api/workforce/agents/[id]/versions` — version history & diff
- `POST /api/workforce/builder/generate` — NL prompt → structured validated preview draft (never auto-activates)
- `GET/POST /api/workforce/teams` & `/api/workforce/teams/[id]` — teams, departments, supervisor, memberships, pause
- `GET/POST /api/workforce/runs` & `/api/workforce/runs/[id]` — task graphs, DAG status, step execution, pause/resume/cancel, messages, evaluations
- `GET/POST /api/workforce/connections` & `/api/workforce/connections/[id]` — list (metadata only, ZERO secrets), create custom REST/OAuth slot, test, revoke, pause
- `POST /api/workforce/connections/[id]/oauth/start` & `GET /api/workforce/connections/oauth/callback` — PKCE + HMAC + session-bound OAuth
- `GET/POST /api/workforce/connections/[id]/grants` — per-agent connection & scope grants
- `GET/POST /api/workforce/mcp` & `POST /api/workforce/mcp/[id]/discover` & `POST /api/workforce/mcp/[id]/tools/[toolId]/approve` — register remote HTTPS MCP server, discover tools (quarantined by default), approve/revoke tool hash
- `GET/POST /api/workforce/memory` & `DELETE /api/workforce/memory/[id]` — inspect, correct, delete scoped agent memory
- `GET/POST /api/workforce/workflows/generate` & `/api/workforce/workflows/[id]/test` — NL workflow preview & safe synthetic test
- `GET /api/workforce/templates` — 12 specialist roles, 12 industry teams, 6 cross-app workflows
- `GET /api/workforce/observability` & `GET /api/workforce/impact` & `GET /api/workforce/budgets`

### StarX Command Workforce APIs (`/api/command/workforce/**`, auth via `verifyCommandPermission` + step-up where required)
- `GET/POST /api/command/workforce/overview` — global workforce KPIs (redacted, data-minimized)
- `GET/POST /api/command/workforce/agents` — platform/founder agents + read-only customer fleet metadata (no raw customer chat/secrets!)
- `GET/POST /api/command/workforce/teams` — internal founder teams
- `GET/POST /api/command/workforce/mcp` — platform MCP server registry & tool governance
- `GET/POST /api/command/workforce/connections` — integration catalog & connection health
- `GET/POST /api/command/workforce/runs` — monitoring, delegation traces, recovery/quarantine actions
- `GET/POST /api/command/workforce/budgets` — global & per-org ceilings, usage attribution
- `GET/POST /api/command/workforce/evaluations` — evaluation summaries & quality gates
- `GET/POST /api/command/workforce/templates` — agent & industry template management
- `POST /api/command/workforce/emergency` — step-up global/org/team/agent/connection pause/resume
- **Bugfix:** `src/app/api/command/fleet/route.ts` migrated from nonexistent `ai_fleet_jobs` to `public.receptionist_jobs` (`job_type = 'agent_execution'`).

## 4. Compatibility With Existing StarX Flow & Future StarX Connect
- Existing `/api/agents/**`, `/api/autopilot/**`, `/api/integrations/**`, and mobile KMP endpoints keep exact wire shapes.
- Capability descriptors export JSON Schema (`zod/v4` `z.toJSONSchema()`), risk class, scopes, and idempotency policy cleanly for future Phase 5 StarX Connect consumption.
