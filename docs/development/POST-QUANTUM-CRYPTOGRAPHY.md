# StarX Flow — Post-Quantum Cryptography & Hybrid Authentication Architecture

**Status:** Foundational cryptographic agility implemented (`HYBRID_SERVICE_AUTH_MODE=off` default in production)  
**Latest Verified Runtime:** Node.js `24.x` (Vercel Serverless) / Node.js `26.4.0` (OpenSSL `3.5.7` local)  
**Compliance Clarification:** Uses NIST-standardized algorithms (**FIPS 203 ML-KEM-768**, **FIPS 204 ML-DSA-65**, **RFC 8032 Ed25519**). This does **not** constitute NIST CMVP / FIPS 140-3 cryptographic module certification, nor does it render StarX Flow "quantum-proof" or "100% quantum-secure."

---

## 1. Cryptographic Inventory & Control Boundary

| Boundary / Usage | Mechanism | Class | Control | Quantum Posture |
| :--- | :--- | :--- | :--- | :--- |
| User session JWTs | Supabase Auth **ES256** (`P-256` JWKS) | Auth / Signature | Supabase | Vulnerable to Shor; prerequisite asymmetric JWKS migration already complete (no PQ JWT standard yet) |
| Web Passkeys | WebAuthn (`ES256` / `RS256` via authenticator) | Auth / Signature | Browser + OS + Supabase | Classical ECDSA/RSA; browsers/OS authenticators/Supabase WebAuthn do not yet support ML-DSA |
| Browser → Vercel Edge TLS | TLS 1.3 (`TLS_AES_128_GCM_SHA256`), **`X25519MLKEM768`**, RSA-2048 leaf | Transport / KEM + Cert | Vercel Edge | Hybrid PQ confidentiality active; cert authentication remains classical RSA |
| Vercel / Client → Supabase HTTPS API | TLS 1.3 (`TLS_AES_256_GCM_SHA384`), **`X25519MLKEM768`**, P-256 leaf | Transport / KEM + Cert | Supabase Edge | Hybrid PQ confidentiality active; cert auth remains classical ECDSA |
| Supabase Postgres Pooler (`5432`) | TLS 1.3 (`TLS_AES_256_GCM_SHA384`), **`X25519`**, RSA leaf | Transport / KEM | Supabase PgBouncer | Classical ECDHE (`X25519`); no PQ KEM negotiated on Postgres wire pooler yet |
| Outbound AI & SaaS APIs | TLS 1.3: Gemini, Creem, Resend, Meta (`X25519MLKEM768`); NVIDIA NIM (`X25519`) | Transport / KEM | External Vendors | Gemini/Creem/Resend/Meta support `X25519MLKEM768`; NVIDIA NIM negotiates classical `X25519` only |
| OAuth & API secrets at rest | AES-256-GCM + SHA-256 key (`src/lib/security/encryption.ts`) | Symmetric Encryption | StarX Flow | Grover halves symmetric margin; 256-bit key remains >= 128-bit PQ equivalent |
| Hybrid KEM escrow wrapper | **X25519 + ML-KEM-768** + HKDF-SHA256 + AES-256-GCM (`pqcAgility.ts`) | Key Establishment | StarX Flow (Server) | Available for server-side encrypted envelopes; unused in customer auth |
| Webhook verification | HMAC-SHA256 (Meta, Creem, Resend, WhatsApp, Catalog), HMAC-SHA1 (Twilio) | MAC / Webhook Auth | Shared Secrets | Symmetric HMAC-SHA256 retains >= 128-bit PQ security (Twilio SHA1 dictated by Twilio spec) |
| Firebase App Check / FCM Push | RSA JWKS (`createVerify`) / RS256 Google OAuth service JWT | Auth / Signature | Google / Firebase | Classical RSA controlled by Google OAuth/Firebase |
| Hybrid Service Auth Pilot (`v1`) | Dual **Ed25519 + ML-DSA-65** (`starx-hybrid-sig-v1`) + atomic nonce | Service Auth | StarX Flow (Server) | Opt-in pilot for internal `/api/cron/process-jobs` callers (`HYBRID_SERVICE_AUTH_MODE=off` default) |

---

## 2. Implemented Algorithms & Runtime Verification

All primitives execute exclusively via native Node.js `node:crypto` (OpenSSL `3.5+`) on the server:
- **NIST FIPS 204 (`ml-dsa-65`)**: Category-3 post-quantum signature (`1,974`-byte SPKI PEM/DER public key, `3,309`-byte fixed signature).
- **RFC 8032 (`ed25519`)**: Classical signature (`44`-byte SPKI DER public key, `64`-byte signature).
- **NIST FIPS 203 (`ml-kem-768`) + RFC 7748 (`x25519`)**: Hybrid key establishment paired with RFC 5869 `HKDF-SHA256` and `AES-256-GCM` (`1,088`-byte KEM ciphertext, `32`-byte shared secret).
- **Strict Allowlists**: Only `'ed25519'`, `'ml-dsa-65'`, and `'ed25519+ml-dsa-65'` are accepted for signatures; unsupported or downgrade identifiers (e.g., `'dilithium3'`, `'none'`, `'ed25519'` alone on a hybrid identity) fail closed.
- `/api/health` exposes non-sensitive runtime probe flags (`cryptography`) verifying native OpenSSL support in Vercel serverless deployments.

---

## 3. Hybrid Authentication Architecture (`starx-hybrid-sig-v1`)

Implemented in [pqcAgility.ts](file:///c:/Web%20Apps/starx-flow/src/lib/crypto/pqcAgility.ts), [keyRegistry.ts](file:///c:/Web%20Apps/starx-flow/src/lib/crypto/keyRegistry.ts), and [hybridAuth.ts](file:///c:/Web%20Apps/starx-flow/src/lib/crypto/hybridAuth.ts) for server-to-service boundaries (`/api/cron/process-jobs`).

### Protections & Threat Model
1. **Strict Dual-Verification (`ed25519 && ml-dsa-65`)**: Enrolled hybrid service identities MUST pass both Ed25519 and ML-DSA-65 verification. Neither signature alone is ever accepted, and runtime lack of ML-DSA-65 fails closed rather than downgrading.
2. **Length-Prefixed Domain-Separated Transcript (`STARX-HYBRID-AUTH-V1`)**: Binds protocol version, algorithm suite, `serviceId`, `keyId`, `audience`, optional `tenantId`, `operation`, HTTP method, target path+query, SHA-256 body digest, `issuedAt`/`expiresAt` (<= 300s TTL), and >= 128-bit cryptographic nonce.
3. **DoS Resistance Before PQ Math**: Requests in active modes undergo IP rate-limiting (`sharedRateLimiter`), `<= 16 KiB` header bounds, schema checks, signature length validation (`64` and `3309` bytes), timestamp checks, and request-context binding checks *before* database lookup or `ml-dsa-65` lattice verification.
4. **Atomic Replay Protection**: `public.consume_service_auth_nonce` runs **after** valid dual-signature proof (`INSERT ... ON CONFLICT (service_id, key_id, nonce) DO NOTHING`) inside [20261210010000_pqc_hybrid_service_auth.sql](file:///c:/Web%20Apps/starx-flow/supabase/migrations/20261210010000_pqc_hybrid_service_auth.sql), defeating concurrent race replays while preventing unauthenticated attackers from exhausting nonces.

---

## 4. Key Lifecycle & Operational Controls

- **Separation & Confidentiality**: Private signing keys NEVER reside in Supabase tables (`CHECK (... NOT LIKE '%PRIVATE KEY%')`), browser bundles, `NEXT_PUBLIC_*` vars, logs, or git. Only SPKI public keys, SHA-256 fingerprints, lifecycle status (`pending | active | rotated | revoked | compromised | expired`), and audit trails (`service_key_audit_logs`) are persisted under Category A server-only RLS (`REVOKE ALL FROM PUBLIC, anon, authenticated`).
- **Rotation & Compromise**: `rotateHybridServiceKey` supports zero-downtime key overlap grace windows or immediate expiration; `revokeServiceKey` invalidates keys immediately upon revocation/compromise.
- **Disabled-by-Default Rollout (`HYBRID_SERVICE_AUTH_MODE`)**: Defaults to `'off'`, preserving Supabase `pg_cron` (`invoke_starx_receptionist_worker()` in PL/pgSQL cannot run `ML-DSA-65` natively), Vercel Cron, and GitHub Actions workflows. `hybrid_required` requires an explicit audited break-glass override (`HYBRID_AUTH_BREAKGLASS_ALLOW_BEARER=true`) for emergency bearer fallback — never silent downgrade.

---

## 5. Customer Authentication Readiness & Provider Blockers

- **Passkeys / WebAuthn / Android Keystore / KMP**: Customer passkeys remain on Supabase WebAuthn (`ES256`/`RS256`). Neither Chromium/Safari WebAuthn, Android Keystore `StrongBox`, Apple Secure Enclave, nor `@supabase/auth-js` currently ship final standardized ML-DSA passkey ceremonies.
- **Supabase JWTs**: Project `iotuxpcqewdzvqzncpad` already runs asymmetric `ES256` JWKS signing keys; Supabase Auth does not yet expose ML-DSA JWT signing keys (`ML-DSA` COSE/JOSE JWT profiles remain evolving upstream).
- **Zero Insecure Shortcuts**: No customer-facing "Quantum Login" button is exposed and no exportable private keys are stored in `localStorage`.

---

## 6. Roadmap Toward Production Enforcement

1. **Completed**: Server PQC agility layer, hybrid key lifecycle schema + atomic nonce RPCs, `/api/health` runtime telemetry, TLS `X25519MLKEM768` audit, and `cron/process-jobs` opt-in verifier (`off` by default).
2. **Next (Requires External / CI Key Provisioning)**: Enroll dedicated `cron-dispatch` hybrid public keys in `service_signing_keys`, provision private keys cleanly in CI/runner secrets (no paid KMS), validate in `monitor` -> `hybrid_optional`.
3. **Future (Upstream Ecosystem Dependencies)**: Adopt PQ/hybrid `ML-DSA` JWT signing once Supabase Auth adds JWK support; bridge `pg_cron` via Edge Worker or Deno/Node signer if retiring static `CRON_SECRET`; enable customer PQ passkeys once WebAuthn CTAP/browser/Android Keystore standards ship.
