# Owner Action & External Configuration Checklist

All locally actionable 1.0 capabilities pass automated TypeScript, Next.js build, PGlite 45-migration replay, Chromium browser acceptance, and Android Gradle unit/APK checks. **No production deployment, production migration, or external credential change was executed autonomously.** Completing the items below requires owner credentials, external dashboards, or Apple hardware outside this local workspace.

> **Security Rule:** Do **NOT** reuse `.env.meta.local` (`META_DEV_SYSTEM_USER_TOKEN`) in production, Vercel, or hosted Supabase. Never share production credentials into staging.

---

## 1. Historical Secrets & Hosting Isolation

| Area | Exact Env Variables / Inputs | Required Action & Hosted Verification |
|---|---|---|
| Historical key hygiene | Legacy Supabase service role, Gemini, NVIDIA, Resend keys referenced in baseline audit | Confirm issuer-side rotation/revocation dates in private owner evidence; remove any unrotated keys before launch. |
| Isolated Staging Supabase & Vercel | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL`, `ENCRYPTION_KEY` (32+ bytes), `WEB_CHAT_SESSION_SECRET`, `CRON_SECRET` | Create isolated staging Supabase project & Vercel preview host. Apply all 45 migrations under `supabase/migrations/`. Rehearse overlap check before applying booking exclusion constraint and inspect any leftover `qa-crm-org-*` test rows if needed. Verify `/api/cron/process-jobs` with `CRON_SECRET` and 2 synthetic workspaces + RLS isolation. |
| Auth & Google OAuth | Supabase Auth Redirect Allowlist, Google OAuth Provider | Add `https://<host>/api/auth/*`, `/auth/reset-password`, and `/signup/invite` callbacks. Verify password recovery email reset, 8-char email OTP, Google OAuth, and team invitation acceptance. |

## 2. AI Inference, Email & Cron

| Area | Exact Env Variables / Inputs | Required Action & Hosted Verification |
|---|---|---|
| Gemini & NVIDIA | `GEMINI_API_KEY`, `GEMINI_MODEL`, `NVIDIA_API_KEY`, `NVIDIA_MODEL`, `DEFAULT_AI_PROVIDER` | Configure cost-bounded staging keys. Run one live synthetic receptionist + AI Fleet handoff + AI Playground probe and record latency/trace ID. Retire or lock down legacy Edge AI processor if still deployed. |
| Resend Email (Outbound + Inbound) | `RESEND_API_KEY`, `RESEND_RECEIVING_API_KEY`, `RESEND_WEBHOOK_SECRET`, `RESEND_VERIFIED_DOMAIN`, `RESEND_INBOUND_EMAIL` | Verify sender domain on Resend; register `https://<host>/api/integrations/email/webhook` for `email.received`. Verify inbound email → staff inbox creation, staff reply receipt, and sequence email delivery. |

## 3. Meta Platform (WhatsApp Cloud API, Instagram & Messenger)

| Area | Exact Env Variables / Inputs | Required Action & Hosted Verification |
|---|---|---|
| App & Security Core | `META_APP_ID`, `NEXT_PUBLIC_META_APP_ID`, `META_APP_SECRET`, `WHATSAPP_APP_SECRET`, `META_GRAPH_API_VERSION=v25.0`, `META_VERIFY_TOKEN`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Configure staging/prod Meta App ID & App Secret independently from local `.env.meta.local`. Keep `ALLOW_GLOBAL_WHATSAPP_ENV_FALLBACK` unset/false in production so customer workspaces require their own connected OAuth/Embedded Signup credentials. |
| Sandbox / Test Assets | Optional test-only: `META_PHONE_NUMBER_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `META_WABA_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_TEST_RECIPIENT`, `WHATSAPP_AUTONOMOUS_REPLY` | Assign a Meta Business Portfolio, WABA, test Phone Number, Facebook Page, and Instagram Business Account to test app assets (current dev System User token has 0 assigned business/WABA/Page assets). Register webhooks `/api/whatsapp/webhook`, `/api/integrations/instagram/webhook`, `/api/integrations/facebook/webhook`, `/api/meta/data-deletion`. |
| Embedded Signup & App Review | `META_EMBEDDED_SIGNUP_ENABLED`, `NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED`, `META_EMBEDDED_CONFIG_ID`, `NEXT_PUBLIC_META_CONFIG_ID` | Complete Meta App Review for least-privilege Advanced Access scopes (`whatsapp_business_management`, `whatsapp_business_messaging`, `instagram_basic`, `instagram_manage_messages`, `pages_show_list`, `pages_messaging`, `pages_manage_metadata`). Test inbound audio voice-note webhook retrieval & transcription + `STOP`/`START` opt-out. |

## 4. Calendars & Creem Billing

| Area | Exact Env Variables / Inputs | Required Action & Hosted Verification |
|---|---|---|
| Google & Microsoft Calendars | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` | Register OAuth callbacks (`/api/integrations/google/oauth/callback`, `/api/integrations/microsoft/oauth/callback`). Verify create, cancel, retry, and event readback on disposable calendars. Review any legacy external calendar rows missing mapping before cleanup. |
| Creem Merchant of Record Subscriptions | `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_MODE`, optional `CREEM_PRODUCT_*` overrides | Configure Creem webhook URL `https://<host>/api/billing/webhook` (or `/api/webhook/creem`) with Test Mode (`creem_test_*`) first, complete KYC/KYB merchant verification in Creem Dashboard, and explicitly authorize production live-key switchover and forward-only reconciliation/Creem SQL migrations. See [Creem Activation Runbook](CREEM-ACTIVATION-RUNBOOK.md). |
| Customer Deposit Settlement (Gated) | *(Remains disabled in 1.0)* | Select a compliant tenant-merchant deposit provider (see [BOOKING-DEPOSIT-PROVIDER-GATE.md](BOOKING-DEPOSIT-PROVIDER-GATE.md)) before ever enabling `/api/payments/*` or booking deposit links. |

## 5. Legal Privacy Review, Mobile Release & Store Submission

| Area | Required Owner Action |
|---|---|
| Digital Waivers & Health Intake | Complete GDPR Art. 9 / health-data lawful-basis & DPIA operational review before collecting real patient/client health data in production (synthetic test data works today). |
| Android & Mobile Submission | Supply Android app configuration for `com.starxflow.mobile` from the existing Firebase project and set `FCM_SERVICE_ACCOUNT_JSON` securely in production with permission to send FCM messages. Provide an Android device with Google Play services and owner signing access for the release bundle. |
| Booking settlement & Staff Migration | Choose a compliant tenant-merchant deposit provider ([BOOKING-DEPOSIT-PROVIDER-GATE.md](BOOKING-DEPOSIT-PROVIDER-GATE.md)) and run active appointment overlap check before exclusion constraints. |
| Creem Subscription Billing | Replace Polar with Creem Test Mode first (`CREEM_API_KEY=creem_test_...`, `CREEM_WEBHOOK_SECRET`), complete KYC/KYB merchant verification in Creem Dashboard, and explicitly authorize production Creem switchover. |
| Historical Workspace Billing | Preserve legacy active founder entitlements without fabricating provider IDs; verify workspace ownership prior to running forward-only database reconciliation. |
