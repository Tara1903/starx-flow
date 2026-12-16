# Resource, Plan Quota & Infrastructure Limits

Zero-additional-spending policy (`₹0`). Uses existing plan entitlements (`src/lib/plans.ts`, `src/lib/usage/usageService.ts`) and hosting quotas:

## 1. Canonical Plans & Channel Constraints (Verified from `src/lib/plans.ts`)
- Tiers: `free`, `trial` (7-day full evaluation), `single_platform` ($19), `starter` ($29), `growth` ($59), `pro` ($99) with canonical `PlanLimits` enforced by `enforceEntitlement()` & `UsageService` (`ai_conversations`, `ai_requests`, `ai_tokens`, channel counts, `receptionist_jobs`, `workflow_executions`, `knowledge_ingestion_mb`, `lead_finder_searches`, distributed per-minute buckets).
- Approved external providers: Web Chat & Email (`Resend`) are live; Meta (`WhatsApp`, `Instagram`, `Messenger`) self-serve onboarding remains gated on Meta App Review approval (`SINGLE_PLATFORM_CHANNEL_AVAILABILITY`).
- Subscription checkout & portal remain gated on Creem merchant KYC/KYB live credentials.

## 2. Hosting & AI Provider Operating Constraints
- **Verified account metadata.** The Supabase organization is on Free and the StarX project reports PostgreSQL 17.6 in ap-northeast-1. Vercel reports a nextjs project with Node 24.x. The connected team and project responses did not expose the Vercel plan or effective per-function timeout. Supabase storage and egress utilization and provider account quotas remain unverified. [Supabase billing model](https://supabase.com/docs/guides/platform/billing-on-supabase) · [Vercel function duration](https://vercel.com/docs/functions/configuring-functions/duration).
- **Repository execution settings.** jobBatchProcessor.ts sets a 25,000 ms batch budget, default batch size 25, maximum batch size 50 and default 60-second lease. These are application settings. The Vercel configuration has one daily cron.
- **Current increment.** A successful staff search performs issuer authentication, a workspace membership lookup and one database search RPC. The search makes zero embedding or generation calls. The outbox introduces no scheduled execution or provider calls.
- **AI Providers:** Gemini (`gemini-3.8-flash` + `gemini-embedding-001` 768-dim) and NVIDIA NIM (`nvidia/nemotron-3.5-bolt-e4b`, `NVIDIA_TIMEOUT_MS = 3500`, `NVIDIA_COOLDOWN_MS = 300000`).
- **Resource Optimization Strategy in SXIE 2.0:**
  - Skip embedding generation for duplicate/unchanged `content_hash` documents and offline fallback safely when `GEMINI_API_KEY` is unavailable or quota-limited.
  - Route simple deterministic queries (hours, exact pricing lookup, status readouts) without burning LLM tokens.
  - Avoid multi-step agent delegation unless task complexity explicitly requires cross-role reasoning.
  - Cache conversation summaries & predictive aggregates until underlying entity mutations invalidate them.
