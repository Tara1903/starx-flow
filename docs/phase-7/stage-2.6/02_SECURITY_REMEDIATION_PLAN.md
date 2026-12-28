# StarX Flow Phase 7, Stage 2.6 — Security Remediation Plan & Mobile Route Matrix

*Updated 2026-12-28 (Stage 2.6 Final Security Closure): removed header-based App Check exemptions, enforced server-validated device binding & cross-org revocation, aligned Class C step-up to canonical `class_c_approval` with zero env bypass, and verified `6/6` real backend pipeline steps against PG 17.12.*

## 1. Server-Validated Platform-Aware Mobile API Security (`src/lib/security/mobileRouteSecurity.ts`)
We **never** require Android Play Integrity tokens from Windows, Linux, macOS, ChromeOS, Android TV, tvOS, or WatchOS clients — **and we never trust client-supplied `X-StarX-Client-Platform` headers to grant an exemption**.

An App Check exemption requires EITHER:
- A server-verified session-bound `native_device_sessions` record whose enrolled platform is non-Play-Integrity (`windows`, `linux`, `macos`, `chromeos`, `wear_os`, `watchos`, `android_tv`, `tvos`), OR
- A verified same-origin browser cookie session (`authSource === 'cookie'`, **no** `Authorization: Bearer` header), OR
- An intentionally public bootstrap / paired-token route (`contracts`, `releases/latest`, `pairing:public`, `pairing/verify`).

Claimed platform mismatch returns `403 PLATFORM_CLAIM_MISMATCH`. Whenever `X-Firebase-AppCheck` is present, it is **always** cryptographically verified (`403 APP_CHECK_FAILED` on invalid tokens).

| # | Route Key | Methods | Access Class | Auth Session | Device Binding Mode | Attestation Rule | Rate Limit | Revocation Check |
|---|---|---|---|---|---|---|---|---|
| 1 | `/api/mobile/v1/contracts` | `GET` | Public Bootstrap | None | `none` | Exempt unless header supplied | Edge / CDN (`300s`) | N/A |
| 2 | `/api/mobile/v1/releases/latest` | `GET` | Public Bootstrap | None | `none` | Exempt unless header supplied | Edge / CDN (`30s`) | N/A |
| 3 | `/api/mobile/v1/pairing:public` | `POST` (`init`/`exchange`) | Public Device Flow | None | `enrollment_body` | Exempt unless header supplied | Durable PG (`10/5m` init, `40/5m` exchange) | Single-use + `5m` TTL |
| 4 | `/api/mobile/v1/pairing:consent` | `POST` (`preview`/`approve`/`revoke`) | Staff Consent | Staff JWT + Org | `if_bound_or_supplied` | Server-verified exempt device / cookie; else App Check | Durable PG (`10/5m` user) | `revoked_at` + membership |
| 5 | `/api/mobile/v1/pairing/verify` | `GET` | Paired Token | `Bearer stx_pair_...` | `paired_token` | Exempt unless header supplied | Token TTL (`30d`) | `revoked`, `device_revoked`, `membership_revoked` |
| 6 | `/api/mobile/v1/dashboard/summary` | `GET` | Authenticated Workspace | Staff JWT + Org | `if_bound_or_supplied` | Server-verified exempt device / cookie; else App Check | Session/org scoped | Revoked device blocked (`403`) |
| 7 | `/api/mobile/v1/devices` | `GET`/`POST`/`DELETE` | Authenticated Device Mgmt | Staff JWT + Org | `if_bound_or_supplied` (`POST`: `enrollment_body`) | Server-verified exempt device / cookie; else App Check | Max 50 rows/scope | Cross-org `revoked_at` check |
| 8 | `/api/mobile/v1/sync` | `GET`/`POST` | Authenticated Offline Sync | Staff JWT + Org | `if_bound_or_supplied` | Server-verified exempt device / cookie; else App Check | Entitlement `db_writes_per_min` + batch `<=25` | Revoked device blocked (`403`) |
| 9 | `/api/mobile/v1/watch/approvals` | `POST` (`issue`/`decide`) | High-Sensitivity Companion | Staff JWT + Org | `required_registered` (`watch_companion`) | Server-verified exempt device / cookie; else App Check | Max `10` pending nonces (`2m` TTL) | Fail-closed `503` DB down, cross-org `403 DEVICE_REVOKED`, `PHONE_HANDOFF_REQUIRED` |
| 10 | `/api/mobile/v1/notifications/feed` | `GET`/`PATCH` | Authenticated Workspace | Staff JWT + Org | `if_bound_or_supplied` | Server-verified exempt device / cookie; else App Check | Bounded query limit | Revoked device blocked (`403`) |
| 11 | `/api/mobile/v1/notifications/preferences` | `GET`/`PATCH` | Authenticated Workspace | Staff JWT + Org | `if_bound_or_supplied` | Server-verified exempt device / cookie; else App Check | Strict Zod schema | Revoked device blocked (`403`) |
| 12 | `/api/mobile/v1/notifications/register` | `POST`/`DELETE` | Authenticated Push Binding | Staff JWT + Org | `required_registered` (`DELETE`: `if_bound_or_supplied`) | Server-verified exempt device / cookie; else App Check | Size `<=2048B`, no stub tokens | Fail-closed `503` DB down, cross-org `403 DEVICE_REVOKED` |

## 2. Class C Step-Up Authentication & Class D Prohibition
- `src/lib/autopilot/approvalEngine.ts` + `src/app/api/autopilot/approvals/route.ts`:
  - `isClassCStepUpRequiredForRisk()` matches canonical DB value **`'class_c_approval'`**, plus `'high'`, `'critical'`, and `'class_d_prohibited'`.
  - **`AUTOPILOT_CLASS_C_STEP_UP_STRICT` env bypass removed** — step-up is unconditionally enforced in all environments (`428 STEP_UP_REQUIRED` without valid receipt).
  - `issueClassCStepUpReceipt()` (v2) requires fresh `serverVerifiedProof` (`<= 5 min`), `sessionHash`, and canonical `riskClass`; refuses Class D.
  - `verifyClassCStepUpReceipt()` binds actor (`userId`), `sessionHash` (`sid`), tenant (`organizationId`), `approvalId`, `riskClass` (`rc`), SHA-256 `inputDigest`, TTL (`<= 5 min`), `proofId` (`pid`), and single-use `jti` replay protection (`STEP_UP_REPLAYED`).
  - `class_d_prohibited` is unconditionally blocked `403 PROHIBITED_CLASS_D`.
  - Atomic `UPDATE` statements include `.gt('expires_at', nowIso)`.
- Because no customer passkey/WebAuthn/OTP step-up enrollment UI exists yet in native clients, customer Class C approvals **intentionally fail closed `428 STEP_UP_REQUIRED`**.

## 3. Fail-Closed Attachment Quarantine & Malware Scanning
- `src/lib/security/attachmentQuarantine.ts` enforces MIME + magic-byte checks, max `5 MiB`, path-traversal stripping, SHA-256 hashing, tenant-scoped quarantine key, and mandatory fail-closed **`SCANNER_UNAVAILABLE`** when no AV scanner endpoint is configured. No upload endpoint is wired until a scanner exists.
