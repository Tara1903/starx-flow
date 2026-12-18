# StarX Flow — Backend Final Completion Master Requirements

**Branch:** `feat/backend-final-completion` (from checkpoint `097147a`)
**Production Baseline:** `8f9e059` (`dpl_6YXRnUtp7WPkSpzrZXu4WHFEJkYy`, `https://starx-flow.runs-on.dev/`)
**Quality Target:** `9.7/10` backed by verified code, tests, DB checks, and synthetic production verification.
**Additional Spend Budget:** ₹0.

## 1. Included Mandate
- TypeScript backend & Next.js server routes (`175` API route handlers under `src/app/api/`)
- StarX Intelligence Engine (SXIE) 3.2 + Rust `crates/sxie-wave1` parity preservation (`316+` corpus cases; TypeScript remains default)
- Knowledge ingestion, structured extraction, canonical fact conflict detection, hybrid RAG + graph retrieval, and owner gap resolution
- Cognitive/decision/memory/predictive/workforce orchestration, durable workflows, durable action approvals, outbox durability, background cron execution, and external action reconciliation
- Live free-quota AI inference across both **Gemini** and **NVIDIA** providers
- Core domains: CRM, unified inbox, web chat, Resend email, calendar/booking, orders, tasks, analytics, workspaces, team/RBAC, Creem billing/entitlements
- PostgreSQL / Supabase correctness (`86` repo migrations; `46` hosted tracked entries), tenant isolation/RLS, PQC `starx-hybrid-sig-v1`, privacy export/erasure, separated backend latency budgets, and authorized production deployment + synthetic verification

## 2. Explicit Exclusions (Strict Scope Guard)
- No Android/Kotlin Multiplatform, iOS, or desktop app development, APK builds, or physical-device testing
- No public website redesign or dashboard UI redesign (UI touches permitted strictly if required to wire/fix backend API contracts)
- No unapproved Meta App Review / Baileys / Twilio SMS or live telephony changes
- Keep `docs/audit/` (`58cc08a` baseline) immutable; update `docs/development/execution-state.json` cleanly at completion
- Zero real customer messaging, zero real charges, zero additional expenditure
