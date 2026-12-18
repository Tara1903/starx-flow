# Backend Dependency Map

```
Auth/Tenancy (serverAuth, organization_members, PQC hybridAuth)
   |
   +--> Entitlements & Billing (enforceEntitlement, Creem checkout/webhooks)
   |
   +--> Core Business Domains (CRM, Inbox, Booking, Orders, Tasks, Analytics)
   |       |
   |       +--> Durable Event Spine (sxie_domain_outbox -> sxieWorker -> jobs/run)
   |
   +--> Knowledge Pipeline (MultiTenantRAG -> factExtractor / crates/sxie-wave1)
           |
           +--> Canonical Conflict Projection (SQL sxie_drain_knowledge_publications + KnowledgeConflictDetector)
           |
           +--> HybridRetrievalEngine -> AIContextAssembler -> PromptComposer
                   |
                   +--> ModelGateway -> AIProvider (Gemini & NVIDIA) + Abstention/Conflict Guard
                           |
                           +--> AIOrchestrator / Sandbox / Workforce -> Action Approvals -> External Reconciliation
```

## Critical Serialization Constraints
1. **Rust Wave-1 Parity Dependency:** Any normalization change in `src/lib/sxie/knowledge/factExtractor.ts` MUST be mirrored in `crates/sxie-wave1/src/knowledge.rs` and compiled into `.sxie-native/starx-sxie-wave1.linux-x64-gnu.node` (or Windows build) and verified with `tests/test-sxie-native-parity.ts` (`316`+ cases) BEFORE shipping.
2. **Additive Migration Ordering:** Hosted DB already has `46` applied migrations up to `20261217125737_sxie_schedule_workflow_outbox.sql`. All SQL fixes MUST use timestamps `> 20261217125737` and be tested via `test-migration-replay.mjs` and local PG `17.12-4` before hosted push.
3. **Abstention Before Execution:** `AIProvider.executeAgent` sits downstream of `AIContextAssembler` for both `AIOrchestrator` (channels) and `/api/ai/sandbox`; fixing `promptComposer.ts` + `AIProvider.executeAgent` + `AIContextAssembler` resolves both channels and Sandbox simultaneously.
