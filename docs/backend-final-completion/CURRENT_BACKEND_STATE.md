# Current Backend State (Baseline `097147a` / Prod `8f9e059`)

## 1. Verified Production State
- **Deployment:** `dpl_6YXRnUtp7WPkSpzrZXu4WHFEJkYy` (Vercel Production, Node `24.22.3`, `8192 MiB`), serving commit `8f9e059`.
- **Health Endpoint:** `GET /api/health` returns `200` with `{ status: "ok", checks: { database: "configured", ai: "ready", email: "configured" }, cryptography: { nodeMajor: 24, pqcRuntimeSupported: true } }`.
- **Original 1.0 Launch Gates:** `4 / 12` (`3.3/10`) in `docs/development/execution-state.json` (`starxFlow10LaunchCheckpoint`), blocked primarily by Gate 8 (disputed synthetic pricing `$42` vs `$45` answered confidently in live sandbox) plus incomplete live verification of Gemini/workflows/approvals/outbox/cron/Creem/privacy on production.

## 2. Confirmed Root-Cause Defects Blocking Backend Completion
1. **Disputed Knowledge & Sandbox Abstention Blocker (High / Launch-Critical):**
   - `src/lib/sxie/knowledge/factExtractor.ts` + `crates/sxie-wave1/src/knowledge.rs`: Leading articles (`"A consultation costs $42"` -> `pricing.a-consultation` vs `"Consultation fee: $45"` -> `pricing.consultation`) prevent exact `factKey` collision on differently phrased identical items.
   - `supabase/migrations/20261216163152_sxie_knowledge_outbox_projection.sql` (`sxie_drain_knowledge_publications`): Hardcodes inserted `workspace_knowledge_conflicts.severity` as `'medium'`, whereas `AIContextAssembler`, `KnowledgeConflictDetector`, and `AIOrchestrator` only treat `'high'` conflicts as abstention-triggering.
   - Asynchronous outbox delay: `storeWorkspaceKnowledge` enqueues `knowledge.published` to `sxie_domain_outbox`, so immediate queries after `/api/knowledge/ingest` can miss unprojected conflicts unless drained or checked synchronously.
   - `src/lib/ai/promptComposer.ts`: Never injects `assembled.hybridGrounding.openConflicts` into `[LAYER 5]` ground truth.
   - `src/app/api/ai/sandbox/route.ts` & `src/lib/ai/provider.ts`: `AIProvider.executeAgent` calls Gemini/NVIDIA directly without enforcing `assembled.hybridGrounding?.shouldAbstain` or qualifying open conflicts (unlike `AIOrchestrator`, which previously only guarded `'high'` conflicts).
2. **API & Domain Hardening Items Flagged in Scan (`175` routes):**
   - Verify all `49` non-standard routes (webhooks, public booking/intake/payment/sales OAuth, Twilio deferred 503 gate, `api/email/preview` exposure check).
   - `api/orders/route.ts` runs `db_writes_per_min` entitlement check on `GET` reads and hardcodes `currency: 'EUR'` instead of workspace/validated currency.
   - Verify `execution_logs` / `ai_intelligence_traces` org scoping across sandbox, chat, and workflows, plus Edge Function drift check (`supabase/functions/stripe-webhook` vs canonical `/api/billing/webhook`).

## 3. Verified Healthy Subsystems (Preserve & Regression-Test)
- SXIE 3.2 outbox, lease recovery, and Rust Wave-1 (`316` parity cases, `.sxie-native/starx-sxie-wave1.linux-x64-gnu.node`, `Rust 1.100.1` + standalone PG `17.12-4` on `127.0.0.1:55437`).
- Meta fail-closed webhooks (`x-hub-signature-256`), Twilio deferred `503 DEFERRED_FEATURE`, PQC `starx-hybrid-sig-v1` Stage C cron identity.
