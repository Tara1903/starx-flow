# StarX Flow Phase 7, Stage 4 — Security Closure Plan

1. **Durable Distributed Step-Up Replay Protection (`supabase/migrations/20261229010000_phase7_stage4_durable_step_up.sql`):**
   - `public.autopilot_step_up_grants`: stores server-issued challenge/grant rows (`jti` PK/UNIQUE, `user_id`, `organization_id`, `session_hash`, `approval_id`, `risk_class`, `input_digest`, `method`, `expires_at`, `consumed_at`, `created_at`). RLS ON, `REVOKE ALL` from `PUBLIC, anon, authenticated`, `service_role` only.
   - `public.consume_autopilot_step_up_receipt(...)`: atomic single-use SQL RPC (`UPDATE ... WHERE jti = ... AND consumed_at IS NULL AND expires_at > clock_timestamp() AND user_id = ... AND organization_id = ... AND session_hash = ... AND approval_id = ... AND risk_class = ... AND input_digest = ... RETURNING jti`).
   - Verified with **two separate Node child processes** racing the same `jti` against real PG `17.12` (strictly `1` succeeds, `1` fails `STEP_UP_REPLAYED`, survives restart!).
2. **Customer OTP-Reauth Step-Up Endpoint (`POST /api/autopilot/step-up`):**
   - Reuses existing 8-character unambiguous alphanumeric OTP contract + rate limiting + fail-closed `428 STEP_UP_REQUIRED` (`approvals/route.ts` never accepts unverified booleans or bypass flags!).
   - Issues HMAC-signed receipt backed by a real persisted `autopilot_step_up_grants` row.
   - `class_d_prohibited` stays unconditionally `403 PROHIBITED_CLASS_D`.
3. **Preserve Stage 2.6 Invariants:** Server-validated platform attestation (`mobileRouteSecurity.ts`), cross-org device revocation, fail-closed `SCANNER_UNAVAILABLE` attachment quarantine (no paid AV), tenant isolation, emergency pause, and secret redaction.
