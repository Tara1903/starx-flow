# Verification Evidence Ledger

*(Updated progressively as commands, DB replays, live AI calls, and production checks execute. Baseline receipts before implementation edits below.)*

## Baseline Environment Checks (Phase 0)
- **Git / Production Alignment:** `origin/main` & live Vercel deployment `dpl_6YXRnUtp7WPkSpzrZXu4WHFEJkYy` (`https://starx-flow.runs-on.dev/`) verified serving commit `8f9e0599e8095be2c04ccb88af5c951ad2b55b4e`; `GET /api/health` returned `200 OK` with `{ database: "configured", ai: "ready", email: "configured", cryptography: { nodeMajor: 24, pqcRuntimeSupported: true } }`.
- **Hosted Supabase Link:** `supabase` CLI (`3.0.0-beta.12`) linked to `iotuxpcqewdzvqzncpad` (`46` hosted migrations tracked; `5` Edge Functions active: `ai-processor` v19, `process-queue` v8, `send-email` v8, `stripe-webhook` v8, `whatsapp-webhook` v11).
- **Local Standalone PostgreSQL:** Running at `127.0.0.1:55437` (PostgreSQL `17.12-4`, `C:\Users\taras\AppData\Local\StarX-SXIE-v3\pgdata`).
- **Route & Repo Inventory:** Verified `175` API routes under `src/app/api/**/route.ts`, `86` repo SQL migration files (latest `20261217125737_sxie_schedule_workflow_outbox.sql`), `.sxie-native/starx-sxie-wave1.linux-x64-gnu.node` (`5400944` bytes).
