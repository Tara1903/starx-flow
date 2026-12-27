# StarX Flow — Meta Token Capability & Security Architecture Report

> **Security Notice:** This report contains ZERO raw tokens, secrets, or sensitive credentials. The local Meta System User development token resides exclusively in the `.gitignore`-excluded `.env.meta.local` file for local read-only inspection and development only.

## 1. Phase 0 — Environment Isolation Controls

- **Local Development Secret Storage:** Stored strictly in `.env.meta.local` (`META_DEV_SYSTEM_USER_TOKEN`), verified ignored by Git via `git check-ignore -v .env.meta.local` (`.gitignore:11:.env*`) and ignored automatically by Next.js build tooling (`npm run build` loads `.env` / `.env.local` only).
- **Runtime Guardrail (`src/lib/meta/metaEnvGuard.ts`):**
  - `assertNoDevMetaTokenInProduction()` throws immediately if `META_DEV_SYSTEM_USER_TOKEN` is populated in `NODE_ENV === 'production'` or `VERCEL_ENV === 'production'`.
  - `isMetaGlobalEnvFallbackAllowed()` strictly blocks customer workspaces in production from falling back to global `WHATSAPP_ACCESS_TOKEN` or `META_ACCESS_TOKEN` environment variables.
- **Secret Scanner Hardening (`scripts/scan-secrets.cjs`):** Extended to detect Meta Graph tokens (`EAA[A-Za-z0-9]{24,}`), Instagram tokens (`IGA[A-Za-z0-9]{24,}`), and non-placeholder `META_DEV_SYSTEM_USER_TOKEN` entries across all tracked and staged files.

## 2. Phase 1 — Read-Only Meta Token Inspection Summary (Graph `v25.0`)

Inspected via read-only `GET` requests (`/v25.0/me`, `/v25.0/app`, `/v25.0/debug_token`, `/v25.0/me/permissions`, `/v25.0/me/businesses`, `/v25.0/me/accounts`):

- **Token Validity:** Valid (`is_valid: true`)
- **Token Type:** `SYSTEM_USER` (Identity: `StarX`, User ID: `122099724885567518`)
- **Associated Meta App:** `StarX Flow` (`app_id: 2498394317357254`)
- **Expiration:** `expires_at: 0`, `data_access_expires_at: 0` (non-expiring System User token — must never leave isolated local development)
- **Accessible Business Assets Currently Assigned to Token:**
  - `me/businesses`: `0` Businesses assigned
  - `me/accounts`: `0` Facebook Pages / Instagram Business Accounts assigned
  - `granular_scopes`: No `target_ids` (WABAs, Phone Numbers, Pages, or IG Accounts) currently assigned to this System User
  - *Conclusion:* All 28 OAuth scopes are granted at the token level, but no Business Manager assets are attached yet; per security protocol, no external business assets were created or modified.

### Granted Scopes (28) vs. Least-Privilege Scopes Needed

- **Minimum Scopes Required per StarX Flow Integration:**
  - **WhatsApp Cloud API & Embedded Signup:** `whatsapp_business_management`, `whatsapp_business_messaging`
  - **Instagram Messaging:** `instagram_basic`, `instagram_manage_messages`, `pages_show_list`, `pages_manage_metadata`
  - **Facebook Messenger:** `pages_show_list`, `pages_messaging`, `pages_manage_metadata`
- **Over-Privileged / Unnecessary Granted Permissions on Current Dev Token (20 excess permissions):**
  - `read_insights`, `catalog_management`, `business_management`, `instagram_manage_comments`, `instagram_manage_insights`, `instagram_content_publish`, `page_events`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_posts`, `pages_manage_engagement`, `instagram_shopping_tag_products`, `instagram_branded_content_brand`, `instagram_branded_content_ads_brand`, `manage_app_solution`, `pages_utility_messaging`, `paid_marketing_messages`, `whatsapp_business_manage_events`, `instagram_manage_contents`, `facebook_branded_content_ads_brand`.
- **Recommendation:** In production System Users and customer OAuth/Embedded Signup flows (`src/app/api/meta/auth/route.ts`), request only the 2–7 channel-specific scopes enforced by `getMinimumMetaScopes(channel)` instead of granting full commerce/publishing/ads permissions.

## 3. Phase 2 & 3 — Hardening & Production Credential Architecture

- **Eliminated Cross-Tenant Fallback Risks:**
  - Fixed `src/lib/integrations/instagram/instagramAdapter.ts` (`connected_channels` lookup previously fell back to `igChannels[0]` for support org IDs and read unscoped rows). Now strictly filters by verified workspace `organization_members` / workspace ID.
  - Replaced hardcoded Graph `v19.0` endpoints in `instagramAdapter.ts`, `facebookMessengerAdapter.ts`, `meta/auth/route.ts`, and `meta/callback/route.ts` with `getWhatsAppGraphVersion()` (`v25.0`).
  - Removed URL query `?access_token=...` parameter usage in `facebookMessengerAdapter.ts` and `meta/callback/route.ts`, using `Authorization: Bearer` headers instead.
  - Added `connected_accounts` DB tenant resolution for Messenger Page webhooks in `facebookMessengerAdapter.ts` and Messenger persistence in `meta/callback/route.ts`.
  - Scoped WhatsApp `/api/integrations/whatsapp/test` inbox conversation logging strictly by `organization_id`.
- **Credential Lifecycle, Rotation & Revocation (`src/lib/meta/credentialLifecycle.ts` & `/api/meta/credentials`):**
  - Separates `development_local`, `internal_platform`, and `tenant_oauth` tiers.
  - Server-side AES-256-GCM encryption via `CredentialEncryption`, token rotation (`POST /api/meta/credentials`), scoped disconnect/revocation (`POST /api/integrations/{whatsapp,instagram,messenger}/disconnect` + `DELETE /api/meta/credentials`), and immutable `audit_logs` tracking (`meta_credential_connected`, `meta_credential_rotated`, `meta_credential_revoked`).
  - HTTP responses expose only masked tokens (`EAAj••••XXXX`) and connection status — never plaintext secrets or ciphertext blobs.

## 4. Meta App Review Status & Remaining Production Verification (Updated December 28, 2026)

- **Verified Live via Graph API `v25.0` (`GET /2498394317357254/permissions`):** All **11 submitted permissions** have `status: "live"`:
  - `whatsapp_business_management`, `whatsapp_business_messaging`
  - `instagram_basic`, `instagram_manage_messages`
  - `pages_show_list`, `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`
  - `business_management`, `catalog_management`, `public_profile`
- **Verified Active App Webhooks (`GET /2498394317357254/subscriptions`):** `whatsapp_business_account` (`/api/whatsapp/webhook`), `instagram` (`/api/integrations/instagram/webhook`), `page` (`/api/integrations/facebook/webhook`), and `catalog` (`/api/integrations/catalog/webhook`) are all `active: true`.
- **Remaining separately gated / external items:**
  1. `HUMAN_AGENT` 7-day extended support tag was excluded from the Dec 5, 2026 submission and is NOT approved; standard 24-hour customer care windows apply (with approved templates outside 24h on WhatsApp).
  2. `META_EMBEDDED_SIGNUP_ENABLED` remains disabled (`503`) pending owner verification of the WhatsApp Embedded Signup Configuration ID in Meta Developer Portal; standard OAuth and Cloud API manual setup on `/setup/whatsapp` remain available.
  3. Local `.env.local` `WHATSAPP_ACCESS_TOKEN`/`META_ACCESS_TOKEN` and `.env.meta.local` `META_DEV_SYSTEM_USER_TOKEN` currently carry only `catalog_management` + `public_profile` (customer workspaces use per-tenant OAuth tokens encrypted in `connected_accounts`).
  4. Real customer end-to-end messaging tests are never performed without explicit test assets; fixture-based verification covers webhooks, tenant isolation, HMAC signatures, and 24-hour window enforcement.
