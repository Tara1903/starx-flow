# StarX Flow Phase 7, Stage 4 — Decisions Register

| ID | Decision | Rationale |
|---|---|---|
| **D-S4-01** | Store non-production testing keystore outside repo (`%LOCALAPPDATA%\StarX-Stage4-Keystore\`) | Prevents leaking any signing artifact into Git or ZIP deliverables while enabling real signed internal testing APKs/AABs. |
| **D-S4-02** | Keep Rust `cosineTopK` strictly optional via runtime loader (TS fallback default) | Zero mandatory Windows binary dependency on Vercel/serverless Next.js deployment. |
| **D-S4-03** | Enforce durable PG replay prevention via `autopilot_step_up_grants` + atomic `consume_autopilot_step_up_receipt` RPC | Closes multi-instance replay gap left by in-process `Set` while preserving `428 STEP_UP_REQUIRED` fail-closed semantics. |
| **D-S4-04** | Keep `POST /api/autopilot/step-up` reusing 8-char unambiguous alphanumeric OTP (`verifyEightCharOtp`) | Zero new auth primitives, preserves established OTP contract, never trusts client booleans. |
| **D-S4-05** | Keep Desktop dual-SQLite (`18.29 MiB`) consolidation deferred | Protects existing Room & SQLDelight offline data integrity. |
| **D-S4-06** | Never auto-enable attachments or TTS without verified scanner/provider | Preserves fail-closed `SCANNER_UNAVAILABLE` security posture (`₹0` spend). |
