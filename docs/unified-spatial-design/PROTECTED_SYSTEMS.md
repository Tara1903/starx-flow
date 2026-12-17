# Protected Systems & Invariants

All backend/commercial/security contracts preserved verbatim without schema or authorization changes:
- Auth, Passkeys, 8-char Email OTP, Google OAuth, Session cookies & `authStore.ts`
- Multi-tenant RLS (`supabase/migrations/*`), Lead isolation, PQC Phase 1–3 (`hybridAuth`, `cron-process-jobs`)
- Billing (`src/lib/plans.ts`, `addonsCatalog.ts`, Creem checkout/webhooks/portal, 7-day trial locks)
- CRM merge/deduplication APIs, Google/Outlook Calendar availability locking, AI safety/NSFW guards, GDPR/Resend email intake
- Immutable baseline `docs/audit/` (`58cc08a`) and existing `docs/release/external-redesign-integration/`
- No automatic production push/deploy.
