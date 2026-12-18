# Feature Completion Matrix

| Feature Area | Primary Server Modules | Route(s) | Initial State | Target Action |
|---|---|---|---|---|
| Canonical Fact Extraction | `src/lib/sxie/knowledge/factExtractor.ts`, `crates/sxie-wave1/src/knowledge.rs` | `/api/knowledge/ingest`, `/api/intelligence/knowledge/publication` | Article prefix bug (`a-consultation` != `consultation`) | Normalize articles + rebuild `.node` + verify parity |
| Conflict Projection & Guard | `supabase/migrations/*_outbox_projection`, `conflictDetector.ts`, `contextAssembler.ts`, `promptComposer.ts`, `provider.ts` | `/api/ai/sandbox`, `/api/chat`, `/api/sxie/conflicts` | `'medium'` SQL severity; prompt/Sandbox ignore open conflicts | Forward SQL migration `'high'` severity + sync drain + prompt + `AIProvider` guard |
| Orders & Tasks APIs | `src/app/api/orders/route.ts`, `src/app/api/tasks/**` | `/api/orders`, `/api/tasks` | GET consumes write quota; EUR hardcoded | Separate read/write entitlement, workspace/validated currency |
| CRM & Deduplication | `src/lib/crm/**`, `src/app/api/crm/**` | `/api/crm/**` | Implemented; verify edge cases & RLS | Multi-tenant API + DB tests |
| Inbox, Suggestions & Summary | `src/lib/inbox/**`, `src/app/api/conversations/**` | `/api/conversations/**`, `/api/chat` | Implemented | Test + verify AI live calls |
| Bookings & Calendar Adapters | `src/lib/booking/**`, `src/lib/integrations/google/**`, `microsoft/**` | `/api/booking/[orgId]`, `/api/appointments/**` | Implemented; OAuth external | Test atomic reservation + token refresh/adapter unit checks |
| Workflows, Approvals & Jobs | `src/lib/workflows/**`, `src/lib/sxie/events/**`, `src/lib/jobs/**` | `/api/sxie/actions`, `/api/jobs/run`, `/api/cron/process-jobs` | TS fixed locally; prod unverified end-to-end | Multi-tick PG TCP + prod synthetic check |
| Billing & Entitlements | `src/lib/entitlements/**`, `src/app/api/billing/**`, `addons/**` | `/api/billing/**`, `/api/addons/**` | Creem implemented; edge Fn `stripe-webhook` present | Test Creem test-mode + confirm `stripe-webhook` archival/status |
| Privacy Export / Erasure | `src/app/api/gdpr/**`, `src/lib/privacy/**` | `/api/gdpr/export`, `/api/gdpr/delete` | Implemented locally | Verify isolated workspace export & erasure |
