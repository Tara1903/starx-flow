# Current State Audit (`cfac2059efc1db6e0052ca272bb5e06902153918`)

Audit performed directly against `C:\Web Apps\starx-flow-sxie` (branched from `main` @ `cfac205`).

## 1. Repository & Infrastructure State
- **Primary Web Stack:** Next.js `16.4.6` (webpack build), React `19.0.1`, TypeScript `~5.8.2`, Zod `4.6.7`, `@supabase/supabase-js` `^2.118.0`.
- **Database:** Supabase PostgreSQL (`supabase/migrations/001` through `20261210020000_pqc_service_policies_and_ops.sql`, `72`+ migrations), extensions `vector` & `btree_gist` relocated to `extensions` schema (`20261209040000`), `pg_cron` + `pg_net` (`010_production_pg_cron_scheduler.sql`).
- **Cron & Workers:** GitHub Actions `cron-process-jobs.yml` (`*/5 * * * *`, Hybrid Ed25519 + ML-DSA-65 signed requests -> `/api/cron/process-jobs`), Supabase `pg_cron` (1 min), Vercel cron (`0 8 * * *` fallback). Legacy Deno Edge Functions exist in `supabase/functions/{ai-processor,process-queue,send-email,stripe-webhook,whatsapp-webhook}`.
- **Security Foundation:** Staff + Admin + Sales PQC (`starx-hybrid-sig-v1`) authentication, strict `leads` RLS workspace isolation (`20261209060000`), `sanitizeClientError`, SSRF DNS+CIDR guards in `DocumentParser`.

## 2. Observed Architectural Strengths
- Parallel 5-layer context concept exists (`AIContextAssembler`) alongside 7-layer prompt firewall (`promptComposer.ts`).
- Atomic RPCs already exist for usage (`record_durable_usage_events`), appointment reservation (`reserve_workspace_appointments_atomically`), job leasing (`receptionistJobScheduler.ts`), and knowledge gap deduplication (`record_workspace_knowledge_gap`).
- Existing Creem compliance & content-safety filtering (`enforceAgentInputSafety` / `GEMINI_SAFETY_SETTINGS`) verified (`25/25`).

## 3. Confirmed Architectural Gaps & Debt Requiring SXIE 2.0 Modernization
1. **Fragmented Orchestration (`orchestrator.ts`, `1023` lines):** Mixes transport-adjacent channel rules, in-memory `inMemoryConversations` Map, lead resolution, CRM sync, workflow triggers, quota loading, and trace persistence without typed domain service separation or durable plan persistence.
2. **Legacy Split-Brain Paths:** `supabase/functions/ai-processor/index.ts` and `process-queue/index.ts` read legacy single-user `workflows` & `job_queue` tables bypassing org scoping, `ToolExecutor`, RAG, and entitlements.
3. **Knowledge Ingestion & Retrieval Ceilings (`multiTenantRAG.ts`):** Only embeds the first `12` chunks per document; stores JSON `{ model, values }` embeddings instead of normalized searchable metadata + vector column/FTS hybrid; fetches up to `120` raw chunks per turn into Node.js for JS cosine computation; lacks source versioning, staleness invalidation, contradiction detection, and graph relationships.
4. **Prompt Token Bloat:** Baseline 7-layer prompt + context averages **~2,610 tokens** even for a minimal 3-service / 2-FAQ test business with empty CRM/memories/workflows (`baseline-sxie-bench.mjs`), serial `CustomIndustryService` query after `Promise.all`, and unconditional `MetaCatalogService.searchProducts` call.
5. **Missing First-Class Subsystems:** No PostgreSQL Knowledge Graph (`kg_entities`, `kg_edges`), no governed Memory lifecycle (working/semantic/episodic/operational TTL + GDPR purge coverage), no persistent multi-step Plan Engine, no risk-classified `ActionRegistry` with human approval queue, no durable Event Outbox (`workspace_event_log`), no Proactive Insights or Statistical Predictive Engine, and no standardized multiplatform Sync cursor/delta endpoint.
6. **Workspace Analytics Org-Scope Quirk:** `src/app/api/analytics/summary/route.ts` lines 91 & 98 short-circuit `workflows` and `tasks` queries to `personalOnly` when `organization_id` is set (`scope ? personalOnly : ...`) instead of workspace-scoped queries.
