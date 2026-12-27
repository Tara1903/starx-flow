# Hosted Integration Checkpoint and Owner Actions

Updated 2026-12-03 against the existing production Supabase/Vercel projects and the recorded hosted evidence. The old staging-project and credential-replacement requirements are obsolete. Do not create hosted staging infrastructure or replace configured credentials for these checks. Production application deployment remains at the current `c1da142` release; this checkpoint change does not require deployment.

## Conditional 1.0 scope: 11 hosted integrations

| # | Capability | Current evidence and state | Exact remaining action or gate |
|---|---|---|---|
| 1 | Demo form | Synthetic production submission `DEMO-X4H65W` returned success and persisted to `public.demo_requests` and CRM. | **Implementation gap:** `src/app/api/demo/route.ts` does not send the requested owner notification. Add the email behavior using the existing Resend integration, then verify delivery to an owner-controlled test recipient. No new key or project is needed. |
| 2 | Google Calendar | **COMPLETE — OWNER VERIFIED.** Owner confirms the existing production integration is working end to end. | None. No additional tests, disposable calendar, OAuth configuration or credential changes are required. |
| 3 | Microsoft Calendar | Owner-confirmed OAuth verification is already recorded. | To verify hosted create/readback/cancel/retry, use an authenticated StarX staff session and a disposable calendar already authorized for testing. No OAuth client recreation. |
| 4 | Booking deposits | Correctly disabled. | Remains deferred until a tenant selects and authorizes a compatible deposit provider. |
| 5 | Creem subscriptions | Prior Test Mode and lifecycle verification remains accepted. | Keep separate until the owner completes merchant/KYC approval and explicitly chooses live activation. No live switch in this checkpoint. |
| 6 | WhatsApp | **Meta App Review approved** (`whatsapp_business_management`, `whatsapp_business_messaging` `live`; webhook `active`). | Each workspace connects its authorized WABA/phone number; `META_EMBEDDED_SIGNUP_ENABLED` popup stays gated pending Config ID confirmation. |
| 7 | Instagram | **Meta App Review approved** (`instagram_basic`, `instagram_manage_messages` `live`; webhook `active`). | Each workspace connects its authorized Instagram Professional account; standard 24h window applies (`HUMAN_AGENT` 7d remains unapproved). |
| 8 | Messenger | **Meta App Review approved** (`pages_messaging`, `pages_show_list`, `pages_manage_metadata`, `pages_read_engagement` `live`; webhook `active`). | Each workspace connects its authorized Facebook Page; standard 24h window applies (`HUMAN_AGENT` 7d remains unapproved). |
| 9 | Email channel | Inbound `email.received` webhook processing and persistence is already verified; no repeat required. Existing Resend outbound configuration is present. | Hosted staff reply and CRM sequence delivery need an authenticated StarX staff session and an owner-controlled test recipient. Do not repeat inbound verification. |
| 10 | Android release | Antigravity owns the mobile workstream; the owner confirms Firebase, FCM service account, signing keystore and signed APK/AAB exist. | Accept Antigravity's actual runtime verification evidence. Do not recreate assets or disturb its emulator work. |
| 11 | Public intake | Production synthetic non-health waiver submission, encrypted persistence, consent and cleanup passed. | Real health-data intake stays disabled until legal/privacy safeguards, including the required lawful-basis and DPIA review, are satisfied. |

### Work completed in this checkpoint

- Demo API submission and database/CRM persistence were verified with a clearly synthetic identity. No email was delivered because the route currently has no email send step.
- Google Calendar production functionality is owner-verified complete and removed from the pending queue. Microsoft OAuth verification and Resend inbound verification remain accepted from prior evidence and were not repeated.
- Public intake was tested with synthetic waiver data only. `contains_health_data=false` and encrypted response storage were confirmed; the exact test request, submission and template rows were removed afterward.
- Existing production Fleet/NVIDIA execution and scheduler verification remain accepted from the prior checkpoint.

### Configuration and safety

- Keep the Gemini API key unchanged. Keep Meta paused and Creem separate.
- Existing production Supabase, Vercel, Resend, Google/Microsoft OAuth, Firebase/FCM, and Android signing configuration are authoritative; do not recreate projects or rotate credentials for convenience.
- Never place secret values, personal customer information, or real health data in tests or this evidence file.
- `docs/audit/` is the immutable baseline. Record evolving hosted status in `docs/development/execution-state.json`.
