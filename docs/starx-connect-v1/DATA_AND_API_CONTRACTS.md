# StarX Connect V1 — Data & API Contracts (M02)

**Baseline:** Hosted Supabase PostgreSQL `17.6` (`iotuxpcqewdzvqzncpad`), **`74` migrations**, `max_ver = 20261222040000`.  
**Planned Connect V1 Additive Migrations:** **`3` files (`74 → 77`)** — zero destructive changes, explicit `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `REVOKE ALL` from `PUBLIC, anon, authenticated`, `SET search_path = ''` on all `SECURITY DEFINER` RPCs using `gen_random_uuid()` (NOT `gen_random_bytes()`!), hosted execution gated on **M26 exact SHA-256 founder approval**.

---

## 1. Migration 1 — `20261223010000_connect_v1_oauth_and_clients.sql`

- **`public.connect_oauth_clients`**: `id` UUID PK, `client_id` TEXT UNIQUE (prefix `sxc_cli_` or HTTPS CIMD URL), `client_kind` (`'preregistered' | 'cimd' | 'dcr'`), `client_name`, `verified_origin`, `logo_url`, `redirect_uris` TEXT[], `allowed_scopes` TEXT[], `token_endpoint_auth_method` (`'none' | 'client_secret_post'`), `client_secret_hash` TEXT NULL, `status` (`'active' | 'suspended' | 'revoked'`), `trust_tier` (`'verified_partner' | 'cimd_verified' | 'unverified_dcr'`), `metadata_fetched_at`, `created_at`, `updated_at`.
- **`public.connect_oauth_grants`**: `id` UUID PK, `client_id` FK, `user_id` FK `auth.users`, `organization_id` FK `organizations`, `approved_scopes` TEXT[], `resource_uri` TEXT, `consent_version`, `revoked_at`, `revoked_by`, `revoke_reason`, `created_at`, `updated_at`. Unique active partial index `(client_id, user_id, organization_id) WHERE revoked_at IS NULL`.
- **`public.connect_oauth_auth_codes`**: `id` UUID PK, `code_hash` TEXT UNIQUE, `client_id` FK, `grant_id` FK, `user_id`, `organization_id`, `redirect_uri`, `resource_uri`, `approved_scopes` TEXT[], `code_challenge`, `code_challenge_method` (`CHECK = 'S256'`), `expires_at`, `consumed_at`, `created_at`.
- **`public.connect_oauth_tokens`**: `id` UUID PK, `family_id` UUID NOT NULL, `parent_token_id` UUID NULL, `token_kind` (`'access' | 'refresh'`), `token_hash` TEXT UNIQUE, `grant_id` FK, `client_id` FK, `user_id`, `organization_id`, `resource_uri`, `scopes` TEXT[], `expires_at`, `rotated_at`, `revoked_at`, `reuse_detected_at`, `created_at`.
- **`public.connect_security_events`**: Append-only (`BEFORE UPDATE OR DELETE` trigger raises exception!). `id`, `event_type`, `severity`, `client_id`, `grant_id`, `user_id`, `organization_id`, `request_id`, `ip_hash`, `details_redacted_json`, `created_at`.
- **RPCs (`service_role` only):** `consume_connect_auth_code(p_code_hash, p_client_id, p_redirect_uri)`, `rotate_connect_refresh_token(p_token_hash, p_new_rt_hash, p_new_at_hash, ...)` (atomic reuse detection revoking entire `family_id`!).

## 2. Migration 2 — `20261223020000_connect_v1_onboarding_and_trials.sql`

- **`public.connect_trial_ledger`**: `id` UUID PK, `identity_hash` TEXT UNIQUE (HMAC-SHA256 of normalized verified email), `first_organization_id` UUID FK, `granted_at`, `source` (`'signup' | 'connect' | 'api'`). Closes implicit endless-trial risk!
- **`public.connect_onboarding_sessions`**: `id` UUID PK, `organization_id` UUID NULL FK, `user_id` UUID FK, `client_id` TEXT NULL, `status` (`'draft' | 'previewed' | 'tested' | 'awaiting_approval' | 'activated' | 'cancelled'`), `business_type`, `draft_config_json` JSONB, `test_results_json` JSONB, `unresolved_items_json` JSONB, `approval_id` UUID NULL, `expires_at`, `created_at`, `updated_at`.
- **Additive columns on existing `public.developer_api_keys`:**
  - `domain_scope TEXT NOT NULL DEFAULT 'platform' CHECK (domain_scope IN ('platform', 'workspace'))`
  - `key_kind TEXT NOT NULL DEFAULT 'admin' CHECK (key_kind IN ('admin', 'workspace_api', 'widget_diagnostic'))`
  - `rate_limit_rpm INT NOT NULL DEFAULT 60 CHECK (rate_limit_rpm BETWEEN 1 AND 600)`
  - `last_used_ip_hash TEXT`
  - `rotation_of_id UUID REFERENCES public.developer_api_keys(id) ON DELETE SET NULL`
  - `CHECK ((domain_scope = 'platform' AND organization_id IS NULL) OR (domain_scope = 'workspace' AND organization_id IS NOT NULL))`

## 3. Migration 3 — `20261223030000_connect_v1_usage_analytics_and_pubs.sql`

- **`public.connect_rate_limit_buckets`**: `(bucket_key TEXT, window_start TIMESTAMPTZ, count INT, expires_at TIMESTAMPTZ)`, PK `(bucket_key, window_start)`. Atomic RPC `admit_connect_rate_limit(p_bucket_key, p_limit, p_window_seconds)`.
- **`public.connect_usage_attribution`**: `id` UUID PK, `execution_id` UUID NULL UNIQUE (prevents double-charging with Autopilot/Workforce!), `client_id`, `api_key_id` UUID NULL, `user_id`, `organization_id`, `capability_id`, `transport` (`'mcp' | 'rest' | 'sdk'`), `status`, `credits_attributed` INT NOT NULL DEFAULT 0, `latency_ms` INT, `request_id`, `created_at`.
- **`public.connect_acquisition_events`**: Privacy-preserving funnel events (`event_type` allowlisted enum, `host_platform`, `client_id`, `organization_id` nullable, `request_id`, `created_at` — **zero conversation text!**).
- **`public.connect_publication_records`**: `id`, `platform_key` UNIQUE, `stage` (12 allowed stages), `package_version`, `manifest_sha256`, `submission_ref`, `blocker_note`, `updated_by`, `updated_at`.
- **Seed flag (`platform_feature_flags` if schema matches — verified in M03 before insert):** `connect.global_enabled = false` (off until M27!).

## 4. Data Retention & GDPR Compatibility
- Expired auth codes & rate-limit buckets purged lazily / via cron (`7d`).
- Revoked grants/tokens purged of hashes after `90d` (immutable metadata events retained without PII/secrets).
- Customer GDPR export (`src/app/api/gdpr/**`) extended to include user's `connect_oauth_grants` metadata & `connect_onboarding_sessions`; erasure revokes all tokens/grants and removes user drafts.
