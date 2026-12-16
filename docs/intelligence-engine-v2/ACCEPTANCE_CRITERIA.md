# Acceptance Criteria (Phases 1–19)

| Gate | Measurable Acceptance Criterion |
|---|---|
| Build & Types | `npm run lint`, `npm run scan:secrets`, `npm run test:seo:build`, `npm run test:integrity`, `npm run test:security`, and `npm run build` pass with exit `0` after final edit. |
| Tenant & Security Isolation | PGlite RLS + API route suites confirm 0 cross-tenant leaks across Knowledge Graph traversal, hybrid RAG, memories, plans, event outbox, insights, and GDPR delete/export. |
| Deterministic & Consequential Execution | Duplicate inbound webhooks/event keys execute side-effect actions at most once (`sxie_action_executions` idempotency); human-takeover threads suspend conflicting AI sends; unapproved high-risk actions stay `pending_approval`. |
| Knowledge & Retrieval Quality | Version hashing skips redundant ingest, conflict detector logs numeric/policy mismatches into `workspace_knowledge_conflicts`, graph + FTS + vector retrieval returns source citations + explicit `hasSufficientContext: false` abstention. |
| Context & Cost Optimization | Context Engine 2.0 reduces baseline synthetic prompt tokens by `>=25%` (`~2,610` -> `<= 1,950`) without dropping factual recall; simple deterministic queries resolve via `CognitiveEngine` with `0` LLM calls. |
| Synthetic End-to-End Evaluation | Complete 17-step customer inquiry -> context -> availability -> policy -> approval/booking -> CRM -> memory -> outbox -> audit -> replay/recovery scenario passes cleanly across multiple adversarial fault modes. |
| Mobile Sync & Android Compatibility | `/api/mobile/v1/dashboard/summary` and `/api/mobile/v1/sync` return typed cursor deltas & preserve existing Android response fields (`revenueTrend`, `leadTrend`, notifications). |
