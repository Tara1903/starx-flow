# Database State & Migration Inventory

## 1. Local & Hosted Database Engines
- **Hosted Supabase Project:** `iotuxpcqewdzvqzncpad` (`StarX`), linked via Supabase CLI `3.0.0-beta.12`.
  - Tracked hosted migrations: `46` entries (`20261211010000` through `20261217125737_sxie_schedule_workflow_outbox`).
  - Active Edge Functions: `ai-processor` (v19), `process-queue` (v8), `send-email` (v8), `stripe-webhook` (v8), `whatsapp-webhook` (v11).
- **Local Standalone PostgreSQL:** PostgreSQL `17.12-4` running cleanly at `127.0.0.1:55437` (`C:\Users\taras\AppData\Local\StarX-SXIE-v3\pgdata`, user `sxie_local_admin`), accessed in tests via `tests/fixtures/sxie-standalone-pg.mjs`.
- **Repository Migration Count:** `86` `.sql` files in `supabase/migrations/`, latest `20261217125737_sxie_schedule_workflow_outbox.sql`.

## 2. Planned Forward Migration (Safe Additive Only)
- **Rule:** NEVER edit any of the `46` already-applied hosted migrations.
- **Upcoming Forward Migration (`> 20261217125737`):**
  - Upgrade `public.sxie_drain_knowledge_publications` (created in `20261216163152_sxie_knowledge_outbox_projection.sql`) so:
    1. Canonical pricing/hours/policy fact key normalization matches normalized service slugs (`pricing.(a|an|the|our|standard|regular|basic)-` normalized when matching peers).
    2. Conflicts on `pricing.%`, `hours.%`, `business.hours`, and `policy.%` are inserted/updated with `severity = 'high'` instead of hardcoded `'medium'`.
    3. Backfill any existing open `'medium'` rows in `workspace_knowledge_conflicts` for `pricing.% | hours.% | business.hours | policy.%` to `'high'`.
  - Must pass `tests/test-migration-replay.mjs` and standalone PG `17.12-4` replay with zero table locks/rewrites before hosted `supabase db push`.
