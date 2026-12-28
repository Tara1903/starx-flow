# StarX Flow Phase 7, Stage 2.5 — AI Security & Threat Model

## Trust Boundaries
- **Untrusted Inputs:** Inbound customer messages (WhatsApp, Instagram, Messenger, Web, Email), retrieved RAG documents, external MCP tool responses, custom REST responses, uploaded files/images, client-supplied route/context hints, and **raw LLM outputs/tool proposals**.
- **Trusted Authority:** Server-side `authenticateStaffRequest`, PostgreSQL RLS + atomic RPCs, `executeCapability()` 20-step gateway, `policyEngine.ts`, `approvalEngine.ts`, `egressGuard.ts`, `credentialBroker.ts`. **The LLM never holds direct DB, shell, API, or secret access.**

## Defense-in-Depth Controls
| Threat | Mitigation Verified in Repo / Hardened in S2.5 |
|---|---|
| Prompt injection / owner impersonation / ignore instructions | XML `<untrusted_data type="...">` boundaries (`contextAssembler2.ts`), `detectMaliciousMemoryPayload`, server-side gateway authorization independent of LLM output. |
| Unauthorized CRM export / refund / billing / destructive op | Class D hard blocks + policy matrix + human-only bound approvals + offline outbox exclusion. |
| Secret / system-prompt exfiltration | `stripSecretsFromText`, `credentialBroker.ts` `enc:v2:` HKDF AES-256-GCM w/ AAD (separated from `VAULT_ENCRYPTION_KEY`, zero plaintext fallback), redacted trace parameters. |
| Cross-tenant RAG / data leakage | `organization_id` scoping across routes + S2.5 hardening of `MultiTenantRAG.deleteDocument()`, KMP Room purge + scope-token guards on workspace switch. |
| Malicious / drifted remote MCP tool | `@modelcontextprotocol/sdk` Streamable HTTP only (zero stdio/shell/FS), SHA-256 schema hash-pinning, new tools `quarantined_pending_review`, drift auto-flips to `drift_suspended`. |
| SSRF / DNS rebinding / metadata pivot | `egressGuard.ts` HTTPS-only, blocks private/loopback/IPv4-mapped IPv6/cloud metadata, socket-level IP pinning preserving TLS SNI, redirect re-validation, cross-origin auth-header strip, 1MB cap. |
| Approval replay / expiry / self-approval | SHA-256 `input_digest`, single-use `approved → consumed`, human-only reviewer, optional independent approver, **S2.5 explicit `expires_at` rejection (`409`)**. |
| Duplicate execution / race conditions | Idempotency keys (`23505` race-safe), `SKIP LOCKED` claims, lease tokens, `unknown_external_outcome` quarantine. |
| Paused agent bypass / offline restricted mutation | Step 14b `workforce_paused_scopes` re-check; native `OfflineSyncManager` allowlist + server `POST /api/mobile/v1/sync` real org-scoped handler (fail-closed on unsupported types). |
| Device revocation bypass | `check_native_session_device_status` RPC binds Supabase session to `X-Device-ID` server-side. |

## Residual Security Limitations (Honestly Recorded)
1. **App Check Coverage:** Only 3/11 `/api/mobile/v1/**` routes enforce App Check (`notifications/{feed,preferences,register}`); remaining routes rely on Bearer JWT + rate limits + device binding.
2. **Step-Up Reauth:** `/api/autopilot/approvals` POST verifies RBAC + independent approver + expiry (S2.5), but does not yet require a separate short-lived step-up OTP/biometric token for Class C actions.
3. **File Upload Scanning:** Disabled fail-closed pending virus/malware scanning infrastructure.
