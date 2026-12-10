# StarX Flow — Post-Quantum Cryptography & Hybrid Authentication Architecture

**Status:** Stage C operational hybrid worker activated for GitHub Actions cron (`github-actions-cron`, `auth_policy=hybrid_required`) while preserving legacy PostgreSQL scheduler (`supabase-pg-cron`, `auth_policy=legacy_permitted`) under Vercel Production `HYBRID_SERVICE_AUTH_MODE=hybrid_optional` (`off` code default if env unset)  
**Verified Production Runtime:** Node.js `24.22.3`, OpenSSL `3.5.9` (Vercel Serverless)  
**Compliance Clarification:** Uses NIST-standardized algorithms (**FIPS 203 ML-KEM-768**, **FIPS 204 ML-DSA-65**, **RFC 8032 Ed25519**, **RFC 7748 X25519**). This does **not** constitute NIST CMVP / FIPS 140-3 cryptographic module certification, nor does it render StarX Flow "quantum-proof" or "100% quantum-secure."

---

## 1. Cryptographic Inventory & Control Boundary

| Boundary / Usage | Mechanism | Class | Control | Quantum Posture |
| :--- | :--- | :--- | :--- | :--- |
| User session JWTs | Supabase Auth **ES256** (`P-256` JWKS) | Auth / Signature | Supabase | Classical ECDSA; prerequisite asymmetric JWKS migration complete (no standardized PQ JWT signing in Supabase Auth yet) |
| Web Passkeys | WebAuthn (`ES256` / `RS256` via authenticator) | Auth / Signature | Browser + OS + Supabase | Classical ECDSA/RSA; browsers, OS authenticators, Android Keystore, and `@supabase/auth-js` do not yet ship ML-DSA WebAuthn |
| Browser → Vercel Edge TLS | TLS 1.3 (`TLS_AES_128_GCM_SHA256`), **`X25519MLKEM768`**, RSA-2048 leaf | Transport / KEM + Cert | Vercel Edge | Hybrid PQ confidentiality active; cert authentication remains classical RSA |
| Vercel / Client → Supabase HTTPS API | TLS 1.3 (`TLS_AES_256_GCM_SHA384`), **`X25519MLKEM768`**, P-256 leaf | Transport / KEM + Cert | Supabase Edge | Hybrid PQ confidentiality active; cert auth remains classical ECDSA |
| Supabase Postgres Pooler (`5432`) | TLS 1.3 (`TLS_AES_256_GCM_SHA384`), **`X25519`**, RSA leaf | Transport / KEM | Supabase PgBouncer | Classical ECDHE (`X25519`); no PQ KEM negotiated on Postgres wire pooler yet |
| Outbound AI & SaaS APIs | TLS 1.3: Gemini, Creem, Resend, Meta (`X25519MLKEM768`); NVIDIA NIM (`X25519`) | Transport / KEM | External Vendors | Gemini/Creem/Resend/Meta support `X25519MLKEM768`; NVIDIA NIM negotiates classical `X25519` only |
| OAuth & API secrets at rest | AES-256-GCM + SHA-256 key (`src/lib/security/encryption.ts`) | Symmetric Encryption | StarX Flow | Grover halves symmetric margin; 256-bit key remains >= 128-bit PQ equivalent |
| Hybrid KEM envelope (`pqcAgility.ts`) | **X25519 + ML-KEM-768** + transcript-bound HKDF-SHA256 + AES-256-GCM | Key Establishment | StarX Flow (Server) | Hardened domain-separated combiner binding recipient SPKIs, ephemeral SPKI, KEM ciphertext hash & AAD; experimental pilot, unused in production encryption until external crypto review |
| Webhook verification | HMAC-SHA256 (Meta, Creem, Resend, WhatsApp, Catalog), HMAC-SHA1 (Twilio) | MAC / Webhook Auth | Shared Secrets | Symmetric HMAC-SHA256 retains >= 128-bit PQ security (Twilio SHA1 dictated by Twilio spec) |
| Firebase App Check / FCM Push | RSA JWKS (`createVerify`) / RS256 Google OAuth service JWT | Auth / Signature | Google / Firebase | Classical RSA controlled by Google OAuth/Firebase |
| Hybrid Service Auth (`v1`) | Dual **Ed25519 + ML-DSA-65** (`starx-hybrid-sig-v1`) + per-service policies + atomic nonce | Service Auth | StarX Flow (Server) | Per-service enforcement via `public.service_identities` (`legacy_permitted | hybrid_enrolled | hybrid_required | suspended | revoked`) |

---

## 2. Implemented Algorithms & Runtime Performance (Phase 2)

All primitives execute exclusively via native Node.js `node:crypto` (OpenSSL `3.5+`) on the server:
- **NIST FIPS 204 (`ml-dsa-65`)**: Category-3 post-quantum signature (`1,974`-byte SPKI PEM/DER public key, `3,309`-byte fixed signature).
- **RFC 8032 (`ed25519`)**: Classical signature (`44`-byte SPKI DER public key, `64`-byte signature).
- **NIST FIPS 203 (`ml-kem-768`) + RFC 7748 (`x25519`)**: Hybrid key establishment paired with RFC 5869 `HKDF-SHA256` and `AES-256-GCM` (`1,088`-byte KEM ciphertext, `32`-byte shared secret).
- **Strict Allowlists**: Only `'ed25519'`, `'ml-dsa-65'`, and `'ed25519+ml-dsa-65'` are accepted for signatures; unsupported or downgrade identifiers (e.g., `'dilithium3'`, `'none'`, `'ed25519'` alone on a hybrid identity) fail closed.
- **Health vs Self-Test Separation**:
  - Public `/api/health` calls `getLightweightPqcReadiness()` (`nodeMajor` + O(1) OpenSSL crypto surface flags without running synchronous PQ keygen/sign/verify loops), keeping public health checks minimal and eliminating the ~900 ms Phase 1 `slh-dsa-sha2-128s` probe delay.
  - Platform-admin telemetry (`GET /api/admin/security/pqc`) runs `ensurePqcRuntimeCapabilities()` with an in-memory promise cache for Ed25519 + ML-DSA-65 + X25519 + ML-KEM-768 without ever exposing raw keys or internal audit secrets.

---

## 3. Hybrid Authentication Architecture (`starx-hybrid-sig-v1`)

Implemented in [pqcAgility.ts](file:///c:/Web%20Apps/starx-flow/src/lib/crypto/pqcAgility.ts), [keyRegistry.ts](file:///c:/Web%20Apps/starx-flow/src/lib/crypto/keyRegistry.ts), [hybridAuth.ts](file:///c:/Web%20Apps/starx-flow/src/lib/crypto/hybridAuth.ts), [route.ts](file:///c:/Web%20Apps/starx-flow/src/app/api/cron/process-jobs/route.ts), and [sign-cron-request.mjs](file:///c:/Web%20Apps/starx-flow/scripts/sign-cron-request.mjs).

### Protections & Hardened Verification Flow
1. **Strict Dual-Verification (`ed25519 && ml-dsa-65`)**: Enrolled hybrid service identities MUST pass both Ed25519 and ML-DSA-65 verification. Neither signature alone is ever accepted, and missing runtime ML-DSA-65 fails closed.
2. **Pre-Auth Bounds & Rate Limiting Before Buffering**: `/api/cron/process-jobs` validates `X-StarX-Hybrid-Auth` header size (`<= 16 KiB`), platform-verified IP + global `pqc_cron_auth:global` rate limits, envelope structure, signature byte lengths (`64` and `3,309` bytes), and bounded JSON body size (`<= 64 KiB`) *before* buffering large payloads or running lattice verification.
3. **Length-Prefixed Domain-Separated Transcript (`STARX-HYBRID-AUTH-V1`)**: Binds protocol version, algorithm suite, `serviceId`, `keyId`, `audience`, optional `tenantId`, `operation`, HTTP method, normalized request target (rejecting `..`, `%2e`, `\`, and `//`), SHA-256 body digest, `issuedAt`/`expiresAt` (`<= 300s` TTL, strict `expMs > now`), and >= 128-bit cryptographic nonce.
4. **Fail-Closed Per-Service Policies (`public.service_identities`)**:
   - Services are individually governed (`legacy_permitted | hybrid_enrolled | hybrid_required | suspended | revoked`) with explicit `allowed_operations`, `allowed_audiences`, `allowed_tenants`, and optional time-bounded `breakglass_until`.
   - Unregistered services, empty `allowed_operations`, revoked/suspended states, or unavailable policy stores fail closed (`503` / `403` / `401`).
   - Database trust store takes authoritative precedence over static `HYBRID_SERVICE_TRUST_ANCHORS_JSON` so key revocations and policy updates cannot be bypassed via static env fallback.
   - `supabase-pg-cron` (`invoke_starx_receptionist_worker()` in PostgreSQL `pg_cron`/`pg_net`) is explicitly scoped as `legacy_permitted` for `cron.process_jobs`, preventing silent downgrade while preserving existing scheduled receptionist jobs.
   - Hybrid-required services cannot downgrade to `Authorization: Bearer CRON_SECRET` even if an attacker supplies an unverified `x-starx-service-id` or lacks an active audited break-glass window (`HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER=true` + non-expired `breakglass_until`).
5. **Atomic Replay Protection**: `public.consume_service_auth_nonce` runs **after** valid dual-signature verification (`INSERT ... ON CONFLICT (service_id, key_id, nonce) DO NOTHING`) inside [20261210010000_pqc_hybrid_service_auth.sql](file:///c:/Web%20Apps/starx-flow/supabase/migrations/20261210010000_pqc_hybrid_service_auth.sql).

---

## 4. Key Lifecycle, Maintenance & Observability

- **Separation & Confidentiality**: Private signing keys NEVER reside in Supabase tables (`CHECK (... NOT LIKE '%PRIVATE KEY%')`), browser bundles, `NEXT_PUBLIC_*` vars, logs (including nested array redaction in `sanitizeAuditDetails`), or git. All tables (`service_identities`, `service_signing_keys`, `service_auth_nonces`, `service_key_audit_logs`) enforce RLS and `REVOKE ALL FROM PUBLIC, anon, authenticated`.
- **Rotation, Revocation & Purge Retention**:
  - `rotateHybridServiceKey` supports zero-downtime key overlap grace windows or immediate expiration; `revokeServiceKey` invalidates keys immediately.
  - [20261210020000_pqc_service_policies_and_ops.sql](file:///c:/Web%20Apps/starx-flow/supabase/migrations/20261210020000_pqc_service_policies_and_ops.sql) adds `purge_old_service_key_audit_logs` and `purge_expired_service_signing_keys` (`SECURITY INVOKER SET search_path = ''`, `service_role` only), invoked opportunistically via `runKeyAndLogMaintenance()`.
- **Platform Admin Observability (`GET /api/admin/security/pqc`)**: Requires valid Supabase Bearer JWT and `profiles.role IN ('admin', 'super_admin')`; returns sanitized counts, runtime readiness flags, and provider posture. Star CRM sales agents and workspace owners have zero access.

---

## 5. Rollout Status, Stage Boundaries & Remaining Blockers

1. **Stage A (Automated Local Verification + Subagent Review)**: Hybrid auth, fail-closed policy enforcement, KEM envelope hardening, O(1) health check, key lifecycle, replay protection, and scheduler tests verified locally (`security-auditor` subagent reviewed code; automated review only, not external human cryptographic certification).
2. **Stage B (Isolated Production Canary)**: Verified on `https://starx-flow.runs-on.dev/api/cron/process-jobs?dry_run=1` (`Ed25519 + ML-DSA-65` `6,706`-byte header accepted on Node 24 Serverless, replay `401 REPLAY_DETECTED`, bad PQ sig `401 INVALID_PQ_SIGNATURE`, op scope `403 UNAUTHORIZED_OPERATION`, key rotation `200`, key revocation `401 KEY_REVOKED`).
3. **Stage C (Operational GitHub Actions Cron Worker — Active)**: GitHub Actions workflow [cron-process-jobs.yml](file:///c:/Web%20Apps/starx-flow/.github/workflows/cron-process-jobs.yml) runs with `permissions: { contents: read }`, SHA-pinned `actions/checkout` & `actions/setup-node` (`node-version: '24'`), zero `CRON_SECRET` exposure, and base64-encoded Ed25519 + ML-DSA-65 signing secrets (`HYBRID_CRON_SERVICE_ID`, `HYBRID_CRON_KEY_ID`, `HYBRID_CRON_ED25519_PRIVATE_KEY_B64`, `HYBRID_CRON_MLDSA65_PRIVATE_KEY_B64`). Verified live with `github-actions-cron` (`hybrid_required`), key rotation `v1 -> v2`, and concurrent `supabase-pg-cron` (`* * * * *`) HTTP `200` execution.
4. **Stage D (Strict Global Enforcement & KEM Escrow — Blocked Until Independent External Review & `pg_cron` Migration)**: Global `HYBRID_SERVICE_AUTH_MODE=hybrid_required` and production `sealHybridEnvelope` encryption remain disabled until independent external human cryptographic review completes and PostgreSQL `pg_cron`/`pg_net` delegates signing cleanly or is retired.
5. **Customer Auth (`ES256` JWT / WebAuthn Passkeys)**: Blocked upstream by browser WebAuthn, OS keychain/Keystore, and Supabase Auth lack of standardized `ML-DSA` support.
