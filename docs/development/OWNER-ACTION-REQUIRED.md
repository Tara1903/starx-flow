# Owner action required

| Gate | Exact input or authorization |
|---|---|
| Historical credentials | Confirm issuer-side revocation or rotation for the identified legacy Supabase service-role candidate and AI/email provider keys. Record vendor, key identifier and rotation date in private evidence. Do not paste key values into this repository. |
| End-to-end staging | Supply a dedicated Vercel preview/staging hostname and separate Supabase project. Authorize migrations and writes only against that project. Supply two synthetic test workspace identities, an allowlisted sender and an inbox the owner controls. |
| Invite email and signup | Configure a verified Resend sender and test recipient in staging. Add the staging signup callback URL to the Supabase Auth redirect allowlist, then verify password confirmation, OTP and any enabled Google sign-in. |
| Inbound Resend | In the dedicated staging Resend account, register the staging `/api/integrations/email/webhook` endpoint for `email.received`. Install its signing secret and a receiving API key in server-side configuration. In the staging database record an exact receiving mailbox as a connected `resend_email` account for one synthetic workspace. Authorize a synthetic sender to verify delivery, staff visibility and replay. |
| Staff booking migration | Check existing active appointment overlaps per workspace before applying the new exclusion constraint. Decide how any conflicting records should be reconciled. Rehearse rollback in staging. |
| Model execution | Enable Gemini or NVIDIA on a dedicated test project, set a small approved budget, and allow a synthetic model probe through the staging workspace. Record provider/model, response eligibility, latency and trace ID. |
| Booking settlement | Choose a provider that explicitly supports tenant merchants and in-person service deposits. Supply sandbox merchant and refund/dispute scope, then authorize controlled settlement testing. [Provider gate](BOOKING-DEPOSIT-PROVIDER-GATE.md) |
| Polar subscription billing | Supply a dedicated Polar sandbox organization and authorize one synthetic checkout. Configure `POLAR_SERVER=sandbox`, sandbox access and webhook secrets, and distinct sandbox starter, growth and pro product IDs through `POLAR_PRODUCT_STARTER`, `POLAR_PRODUCT_GROWTH` and `POLAR_PRODUCT_PRO_TIER`. Register the isolated staging billing webhook. Provide the synthetic customer account for invoice, duplicate-event, entitlement and cancellation verification. |
| Native and submission | Provide macOS/Xcode and signing access for release verification, the official competition eligibility rules, and explicit approval before production changes or publication. |

No staging identity or explicit model-test configuration was available in this workspace. Local environment entries were inspected for names only. Do not use development or production keys as staging credentials.
