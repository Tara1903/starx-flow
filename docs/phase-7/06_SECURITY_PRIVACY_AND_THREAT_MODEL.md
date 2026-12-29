# 06 — Security, Privacy & Threat Model

## 1. Trust Boundaries & Core Threats
| Threat Vector | Concrete Risk | Required Control / Verification |
|---|---|---|
| Tenant/Workspace confusion | Existing `mobile/` SQLDelight scopes by `userId` only | Partition ALL local cache/outbox/attachments by `(user_id, organization_id)`; purge on switch/logout/revocation. |
| Secret exposure | Hardcoded prod Supabase URL/anon JWT in `mobile/Constants.kt:9-10`; accidental service-role/AI keys | Flavor-injected public config only; CI secret scan over all Kotlin/Swift/resources/APK/MSI artifacts; zero provider secrets in clients. |
| OTP brute-force / mismatch | `otpService.ts` uses 8-char alphanumeric + in-memory rate limits | Match exact 8-char charset (`31^8`); propose durable DB resend cooldown + atomic attempt limiter in M01; verify timing-safe compare. |
| Token storage & refresh races | `security-crypto:1.1.0-alpha06` in `mobile/` | Evaluate stable Keystore/Credential Manager, iOS Keychain, Windows DPAPI/Credential Manager, Linux Secret Service; single-flight refresh mutex with skew guard. |
| OAuth / deep-link hijacking | Malicious intents or arbitrary redirects | System browser + PKCE S256 + `state`/`nonce` + verified App Links / Universal Links; NO embedded WebView, NO tokens in logs or query persistence. |
| Watch/TV pairing & approvals | Replay/stale approvals, PII exposure on 10-ft TV | Short-TTL single-use QR/device-code pairing; TV = scoped **read-only**, aggregate-only (zero PII default); Watch high-risk approvals force phone handoff. |
| Offline outbox replay | Stale role executing privileged write | Re-verify session/role/entitlement server-side before replay; NEVER queue payments, destructive admin, or high-risk AI approvals offline. |
| Attachments & exports | Path traversal, oversized/malicious payloads | MIME/size validation, safe URI handling, scoped cache cleanup, GDPR export/erasure honored. |
| Network transport | Debug cleartext leaking to release | Enforce HTTPS TLS 1.2/1.3, release `usesCleartextTraffic=false`, network security config, zero trust-all cert hooks. |

## 2. Accessibility & Privacy Baseline
- **WCAG 2.2 AA** contrast on both themes over busy glass backdrops, `>= 48 dp` Android/full touch targets, TalkBack/keyboard traversal, dynamic text scaling, high contrast, reduced motion/transparency, accessible chart summaries, non-color-only status, RTL readiness. Apple VoiceOver tests authored as source/plan (runtime deferred).
- Zero customer PII in telemetry, crash logs, notifications preview (privacy-aware), Design Lab, TV default screens, or committed evidence.
