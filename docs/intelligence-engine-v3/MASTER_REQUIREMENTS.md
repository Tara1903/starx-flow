# StarX Intelligence Engine 3.0 — Master Requirements

**Program:** Unified Repository Integration, PostgreSQL Correctness, Behavioral Reference Freeze, and Wave-1 Native Rust Migration  
**Primary Repository:** `C:\Web Apps\starx-flow`  
**Branch Strategy:** Local integration on `integration/sxie-v3-wave1` preserving `feat/intelligence-engine-v2` (`ce16332`), `feat/unified-spatial-design-system` (`9b7c5c1`), and `main` (`cfac205`).  
**Budget & Spend Limit:** ₹0 additional external spend.  
**Target Quality Gate:** 9.7/10 evidenced by reproducible builds, tests, parity checks, and transparent reporting.

## 1. Hard Architectural & Safety Constraints
- No extra Git worktrees, duplicate repositories, or unauthorized production merges, pushes, migrations, or deployments.
- Preserve existing authentication (`Supabase Auth` JWT, email OTP, Google OAuth, passkeys, PQC `starx-hybrid-sig-v1`), RLS isolation, CRM/Star restrictions, public flagship 3D UI, dashboard design, and Android KMP compatibility.
- Preserve PostgreSQL PL/pgSQL RPCs (`public.sxie_*`, `admit_workspace_ai_turn`, `record_usage_event`), RLS, and stored `tsv` GIN indexing as the authoritative transactional persistence layer.
- Wave-1 Rust engines must remain embeddable (native N-API / WebAssembly), safe-Rust-first, non-panicking, input-bounded, and gated on explicit owner approval for any system-wide toolchain installation (`rustc >= 1.97`, `erkamyaman/rust-anything`, standalone PostgreSQL server).
- Never record or replay production PII, credentials, or secrets in fixtures or migration recordings.

## 2. Phase Acceptance Criteria
- **Phase 0 (Planning & Inspection):** Complete 13-document suite under `docs/intelligence-engine-v3/` grounded in inspected source files before code changes.
- **Phase 1 (Consolidation & Billing Remediation):** Clean merge of `feat/unified-spatial-design-system` (`9b7c5c1`) and `feat/intelligence-engine-v2` (`ce16332`), full production Next.js build pass, and 100% pass on billing entitlement, add-on, Creem, and API/DB boundary checks.
- **Phase 2 (PostgreSQL Correctness & Reconciliation):** Complete 81-migration vs 34-hosted-entry reconciliation ledger; read-only hosted object/policy audit if permitted; local PostgreSQL testing assessment; and proof/remediation that `LIMIT 160` search bounding never silently drops valid matches.
- **Phase 3 (Behavioral Reference Freeze):** Exact contracts and deterministic synthetic golden fixtures (`normal`, `boundary`, `invalid`, `conflicting`, `missing`, `adversarial`, `Unicode`, `empty`, `large`, `concurrent`) committed under `tests/fixtures/`.
- **Phase 4 (Rust Anything & Toolchain Gate):** Independent verification of `erkamyaman/rust-anything` (`v6.1.0`, MIT, Windows compatibility) + owner authorization check before installing system toolchains.
- **Phases 5–11 (Wave-1 Rust, Integration, Parity, Performance, Regression):** Executed strictly after Toolchain Gate authorization, targeting 100% differential parity and measured latency wins.
