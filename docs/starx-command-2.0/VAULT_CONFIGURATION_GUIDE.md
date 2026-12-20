# StarX Command 2.0 — Secure Credential Vault Configuration Guide

**Status:** Pre-production acceptance gate (`ADR-006`)  
**Zero Secrets Stored:** This document contains zero real keys, tokens, or credentials.

---

## 1. Validated Implementation Format (`src/lib/command/vault.ts`)

| Env Var | Required for Prod Gate | Validated Format | Behavior |
|---|---|---|---|
| `VAULT_ENCRYPTION_KEY` | **YES** (required for v2 key separation) | Any high-entropy UTF-8 secret (`>= 32` random bytes recommended; e.g. `openssl rand -base64 48` or 64 hex chars). Derived internally via `SHA-256(VAULT_ENCRYPTION_KEY.trim())` to a 32-byte AES-256-GCM key. | When set, `encryptVaultSecret()` emits `enc:v2:<12-byte-iv-hex>:<16-byte-tag-hex>:<ciphertext-hex>`. Wrong or missing key **fails closed** on decryption. |
| `VAULT_KEY_VERSION` | Recommended | Short version tag, e.g. `v2` (defaults to `'v2'` when `VAULT_ENCRYPTION_KEY` is set). | Stored in `platform_provider_credentials.key_version` for rotation tracking. |

**Fallback (local/dev only if `VAULT_ENCRYPTION_KEY` is unset):** falls back to `CredentialEncryption` (`ENCRYPTION_KEY`, emitting `enc:v1:...`). Production acceptance requires dedicated `VAULT_ENCRYPTION_KEY` so rotating the general app encryption key and rotating the Credential Vault master key remain cleanly decoupled.

---

## 2. Exact Safe Owner Configuration Steps (Vercel Production + Preview)

Generate a fresh key **locally in your own terminal** (never paste keys into chat, Git, or issue trackers):

```powershell
# PowerShell — generates 48 CSPRNG bytes (64 base64 chars) directly into clipboard
$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$key = [Convert]::ToBase64String($bytes)
Set-Clipboard -Value $key
Write-Host "Copied fresh VAULT_ENCRYPTION_KEY to clipboard (length: $($key.Length))."
Remove-Variable key, bytes
```

Then configure in **Vercel Dashboard → Project `starx-flow` → Settings → Environment Variables**:
1. Add `VAULT_ENCRYPTION_KEY` → paste from clipboard → scope: **Production** (and Preview if testing there) → type: **Sensitive** (encrypted).
2. Add `VAULT_KEY_VERSION` → value: `v2` → scope: **Production** (+ Preview).
3. Clear your clipboard afterward (`Set-Clipboard -Value ""`).
4. Trigger a redeploy (or wait for the authorized Command 2.0 release deployment).

**Root Infrastructure Secret Rule (Tier 2 — NEVER put in DB Vault):**
`SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`, `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `VERCEL_TOKEN`, `HYBRID_CRON_ED25519_PRIVATE_KEY_B64`, and `HYBRID_CRON_MLDSA65_PRIVATE_KEY_B64` remain **strictly** in Vercel / GitHub Actions secret stores. The Vault UI displays them read-only (`mutableFromUi: false`).

## 3. Master Key Rotation Discipline
- Never overwrite `VAULT_ENCRYPTION_KEY` blindly while `enc:v2:` rows exist in `platform_provider_credentials` — old rows require the original key to decrypt.
- To rotate the master key in future: export/re-encrypt rows offline under a new key version (`v3`) or revoke & re-enter the 4 rotatable Tier 1 keys (`nvidia_ai`, `google_gemini`, `resend_email`, `creem_test`) after updating `VAULT_ENCRYPTION_KEY`.
- **Failed rotation safety:** `POST /api/command/vault` (`action: 'rotate'`) runs a bounded `5s` read-only probe *before* calling `activate_provider_credential`. If the probe fails, the candidate is stored as `failed_probe` and the currently `active` credential remains untouched.
