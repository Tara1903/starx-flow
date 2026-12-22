# StarX Connect V1 — OAuth 2.1 Security Model (M02)

## 1. Endpoints & Metadata
- `GET /.well-known/oauth-protected-resource` (and `.../api/mcp`) — RFC 9728 PRM (`resource: "https://starx-flow.runs-on.dev/api/mcp"`, `authorization_servers: ["https://starx-flow.runs-on.dev"]`, `bearer_methods_supported: ["header"]`, `scopes_supported: [...]`).
- `GET /.well-known/oauth-authorization-server` — RFC 8414 metadata (`issuer`, `authorization_endpoint`, `token_endpoint`, `registration_endpoint`, `revocation_endpoint`, `response_types_supported: ["code"]`, `grant_types_supported: ["authorization_code", "refresh_token"]`, `code_challenge_methods_supported: ["S256"]`, `token_endpoint_auth_methods_supported: ["none", "client_secret_post"]`, `client_id_metadata_document_supported: true`).
- `POST /api/connect/oauth/register` — Strict DCR (RFC 7591) fallback with per-IP rate limit, **zero wildcard redirect URIs**, max 5 redirect URIs per client.
- `GET /oauth/consent` → `POST /api/connect/oauth/authorize` — Authenticated StarX Flow user picks workspace, reviews client origin/trust status + exact requested scopes (no pre-checked destructive defaults!), approves or denies.
- `POST /api/connect/oauth/token` — `authorization_code` (mandatory `code_verifier` PKCE `S256`, exact `redirect_uri`, exact `client_id`, exact RFC 8707 `resource`) and `refresh_token` (rotation + family reuse detection).
- `POST /api/connect/oauth/revoke` — RFC 7009 token revocation (revokes token family + audit event).

## 2. Hard Cryptographic & Token Rules
- **Signing Secret:** Dedicated `CONNECT_OAUTH_SIGNING_SECRET` (minimum 32 random bytes; fail-closed `503` in production if unset; **never** falls back to `SUPABASE_SERVICE_ROLE_KEY`).
- **Token Formats & Storage (SHA-256 hashed at rest — plaintext NEVER stored!):**
  - Access Token: `sxc_at_<32-byte-base64url>`, **TTL 15 minutes (`900s`)**, audience-bound (`resource_uri`).
  - Refresh Token: `sxc_rt_<32-byte-base64url>`, **TTL 30 days**, linked via `family_id` & `parent_token_id`. **Reuse of any already-rotated refresh token immediately revokes the ENTIRE `family_id` and logs `refresh_token_reuse_detected` security alert!**
  - Auth Code: `sxc_ac_<32-byte-base64url>`, **TTL 5 minutes (`300s`)**, stored SHA-256 hashed in `connect_oauth_auth_codes`, single-use atomic `UPDATE ... WHERE consumed_at IS NULL AND expires_at > clock_timestamp() RETURNING *` (zero in-memory fallback!).
- **PKCE:** `S256` mandatory (`plain` rejected `400`); `code_verifier` length `43–128` chars matching `^[A-Za-z0-9\-._~]+$`; constant-time comparison (`crypto.timingSafeEqual`).
- **Client Identity Verification:**
  - **CIMD:** If `client_id` is an `https://` URL, fetch via `egressGuard.ts` (DNS-pinned, no private IPs, `<= 16 KiB`, `5s` timeout, verify `doc.client_id === client_id`, cache 1h in `connect_oauth_clients`).
  - **Display Name Untrusted:** `/oauth/consent` displays the verified `origin`/CIMD hostname or `Unverified dynamic client` warning — never trusts `"ChatGPT"` or `"Claude"` claimed in `client_name`!
- **Redirect URI Allowlist:** Exact string match only against registered/CIMD `redirect_uris`. Permits `https://` (no fragments, no userinfo, no wildcards) and RFC 8252 loopback (`http://127.0.0.1:<port>/...` or `http://localhost:<port>/...` for CLI/IDE hosts). Rejects `javascript:`, `data:`, open redirects, and wildcard domains (`*.vercel.app`, `*.runs-on.dev`).
- **Zero Token Passthrough:** Connect tokens cannot be forwarded to downstream Google/Outlook/MCP/Supabase APIs. Supabase `service_role` key is never issued externally.

## 3. Canonical External Scopes (19 Scopes)
`workspace:read`, `workspace:configure`, `crm:read`, `crm:write`, `appointments:read`, `appointments:write`, `knowledge:read`, `knowledge:write`, `agents:read`, `agents:configure`, `agents:execute`, `automations:read`, `automations:configure`, `analytics:read`, `orders:read`, `orders:write`, `integrations:read`, `integrations:configure`, `developer:read`.

*(Strictly excluded from external OAuth: `platform:*`, `vault:*`, `command:*`, `billing:mutate`, `security:policy`, `audit:delete`, `sales:founder`!)*

## 4. 12-Way Effective Authorization Intersection
Every call resolves:
`client.allowed_scopes ∩ grant.approved_scopes ∩ live_user_permissions ∩ org_membership_active ∩ workspace_membership_active ∩ user_role_permissions ∩ commercial_entitlements ∩ tool_policy ∩ agent_or_objective_policy ∩ resource_ownership ∩ approval_binding_state ∩ revocation_and_pause_state`.
Any missing/revoked link fails closed (`401`/`403`) immediately — including queued async actions via Step 14b revalidation in `gateway.ts`.
