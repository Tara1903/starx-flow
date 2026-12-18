# StarX Flow — Backend Architecture

## 1. Runtime & Service Topology
- **Web/API Plane:** Next.js `16.4.6` App Router (`src/app/api/**/route.ts`, `175` route files), deployed on Vercel Node `24.x` (`8192 MiB`).
- **Relational & Auth Plane:** Supabase PostgreSQL (`iotuxpcqewdzvqzncpad`), Row-Level Security bound to `organization_members` & `organization_id`, service-role admin client (`supabaseAdmin`) for verified multi-tenant routes & workers.
- **Native Acceleration:** Optional Wave-1 Rust N-API addon (`crates/sxie-wave1`, `src/lib/sxie/native/wave1.ts`, `typescript` default / `rust` / `shadow`), keeping TypeScript as the runtime default until explicit promotion.
- **Edge Functions (`5` deployed):** `ai-processor` (v19), `process-queue` (v8), `send-email` (v8), `stripe-webhook` (v8, legacy compatibility), `whatsapp-webhook` (v11).

## 2. Core Data & Control Planes
1. **Auth, RBAC & Tenancy (`src/lib/auth/serverAuth.ts`, `src/lib/sales/capabilityProfile.ts`):**
   - Cookie/Bearer JWT + selected `x-organization-id` / workspace resolution against `organization_members` and Star restricted sales capability guard.
   - `starx-hybrid-sig-v1` dual Ed25519 + ML-DSA-65 cryptographic verification on `/api/cron/process-jobs` (`hybrid_optional`).
2. **Intelligence & Knowledge Plane (`src/lib/rag/`, `src/lib/sxie/`, `src/lib/ai/`):**
   - Ingest -> chunk/embed (`MultiTenantRAG`) -> deterministic fact/entity extraction (`factExtractor.ts`) -> knowledge publication & conflict detection -> hybrid vector + keyword + graph retrieval (`HybridRetrievalEngine`) -> budget-managed context (`AIContextAssembler` + `PromptComposer`) -> provider routing (`ModelGateway` -> `AIProvider` across NVIDIA & Gemini) -> trace + knowledge gap detection + governed memory writeback.
3. **Execution, Durable Workflows & Outbox (`src/lib/workflows/`, `src/lib/jobs/`, `src/lib/sxie/events/`, `src/lib/inbox/`):**
   - Action plan & policy guard -> durable approval request (`sxie_action_approvals`) -> domain outbox (`sxie_domain_outbox` with `FOR UPDATE SKIP LOCKED` lease claiming) -> `sxieWorker` / `jobBatchProcessor` -> external provider reconciliation & receipt linking.
4. **Commercial Billing & Entitlements (`src/lib/entitlements/`, `src/app/api/billing/`):**
   - Creem checkout/portal/webhooks, idempotent entitlement enforcement (`db_writes_per_min`, `ai_requests`, `file_uploads_per_min`, etc.), durable usage ledger.
