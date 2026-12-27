# Meta Tech Provider & App Review Readiness Checklist (StarX Flow)

> **Status Truthfulness Note (Updated December 28, 2026):** Verified directly via read-only Meta Graph API `v25.0` inspection of App `2498394317357254` (`StarX Flow`), **11 Meta App Review permissions are `live`**: `whatsapp_business_management`, `whatsapp_business_messaging`, `instagram_basic`, `instagram_manage_messages`, `pages_show_list`, `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `business_management`, `catalog_management`, and `public_profile`. All 4 webhook objects (`whatsapp_business_account`, `instagram`, `page`, `catalog`) are `active: true` pointing to `https://starx-flow.runs-on.dev/api/...`. **Still separately gated / unapproved:** (1) `HUMAN_AGENT` 7-day extended messaging tag (removed from Dec 5, 2026 submission; not `live`), (2) `META_EMBEDDED_SIGNUP_ENABLED` popup (kept off pending Configuration ID confirmation in Meta Developer Portal), and (3) individual workspace customer account connections & business tokens. Do not regenerate production tokens or modify live Meta configurations without explicit owner authorization.

---

## 1. Immediate Credential Security Action — Temporary WhatsApp Token Rotation

Because a temporary WhatsApp Graph API access token was previously pasted during setup, rotate and revoke it before connecting production customer numbers:

1. Open **Meta Business Suite / Business Settings** (`business.facebook.com/settings`) -> **Users** -> **System Users**.
2. Create or select an Admin System User (e.g. `starx-flow-wa-prod`), assign App `2498394317357254` and WABA `1123185203876500` with **Manage** permission.
3. Click **Generate New Token**, select `whatsapp_business_management` and `whatsapp_business_messaging`, and set expiration to **Never** (or schedule regular rotation).
4. In **Meta Developer Dashboard -> App `2498394317357254` -> WhatsApp -> API Setup** (and Business Settings -> Tokens), revoke/invalidate the old temporary test token.
5. Update `WHATSAPP_ACCESS_TOKEN` and `META_ACCESS_TOKEN` in **Vercel Production Environment Variables** and local `.env.local` (never commit tokens to Git), and save the fresh token in Workspace Settings -> WhatsApp -> Connect/Update so AES-256-GCM storage in `connected_accounts` matches.

---

## 2. Meta Dashboard Configuration Checklist

### App Basic Settings (`App ID: 2498394317357254`)
- **App Domain**: `starx-flow.runs-on.dev`
- **Privacy Policy URL**: `https://starx-flow.runs-on.dev/privacy`
- **Terms of Service URL**: `https://starx-flow.runs-on.dev/terms`
- **Data Deletion Request URL**: `https://starx-flow.runs-on.dev/api/meta/data-deletion`
  - Verified behavior: accepts HMAC-SHA256 `signed_request` verified against `META_APP_SECRET`, removes matching Meta channel identities/linkages, and returns `{ url, confirmation_code }`.

### WhatsApp Product -> Configuration
- **Webhook Callback URL**: `https://starx-flow.runs-on.dev/api/whatsapp/webhook`
- **Verify Token**: Configured via `WHATSAPP_WEBHOOK_VERIFY_TOKEN` / `META_VERIFY_TOKEN` in Vercel & `.env.local`.
- **Webhook Fields Subscribed**: `messages` (includes inbound messages and delivery/read/failed status updates).

### Facebook Login for Business -> Configurations (Embedded Signup)
1. In Meta App Dashboard -> **Facebook Login for Business -> Configurations**, create a **WhatsApp Embedded Signup** configuration (`login_variation`: Embedded Signup, permissions: `whatsapp_business_management`, `whatsapp_business_messaging`, access token expiration as configured).
2. Add OAuth Redirect URI (only if fallback redirect OAuth is used): `https://starx-flow.runs-on.dev/api/meta/callback`.
3. Add Allowed Domain for JS SDK: `starx-flow.runs-on.dev`.
4. Copy the generated **Configuration ID** and set `NEXT_PUBLIC_META_CONFIG_ID`, `META_EMBEDDED_CONFIG_ID`, `META_EMBEDDED_SIGNUP_ENABLED=true`, and `NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED=true` in Vercel + `.env.local`. When disabled (`false` or unset), the Embedded Signup endpoint strictly returns `503 META_EMBEDDED_SIGNUP_DISABLED` and ordinary workspaces cannot launch Meta Embedded Signup prematurely.

---

## 3. Meta App Review Permission Justifications & Screencast Script

### Permission 1: `whatsapp_business_management`
- **Why StarX Flow Needs It**: Allows workspace administrators completing Meta Embedded Signup to inspect their selected WABA ID, read approved message templates (e.g. `hello_world` or appointment reminder templates), verify display phone number / quality rating, and automatically subscribe StarX Flow's webhook (`/{waba_id}/subscribed_apps`) so inbound WhatsApp customer messages and delivery receipts arrive in the merchant's Unified Inbox.
- **Reviewer Screencast Steps**:
  1. Sign in to StarX Flow dashboard -> Open **Channels -> WhatsApp -> Connect WhatsApp with Meta**.
  2. Complete the Meta Embedded Signup popup selecting a test WABA & phone number.
  3. Show StarX Flow confirming connection status, WABA ID, phone number metadata, approved template list fetched from Graph API, and webhook health check (`Reachable`).

### Permission 2: `whatsapp_business_messaging`
- **Why StarX Flow Needs It**: Enables human support agents (or explicitly enabled booking workflows) to reply to customer inquiries inside the StarX Flow Unified Inbox, send opt-in approved templates outside the 24-hour customer service window, deliver media attachments, and track sent/delivered/read status updates.
- **Reviewer Screencast Steps**:
  1. Open an active customer conversation in **Unified Inbox** triggered by an inbound WhatsApp message.
  2. Show 24-hour messaging window status indicator and send a manual text reply from the Unified Inbox.
  3. Show the message received on the test WhatsApp handset and delivery/read status icons updating in the Unified Inbox via real-time webhook callbacks.
  4. Send `STOP` from the handset to demonstrate immediate automated opt-out enforcement blocking further outbound sends.

---

## 4. Tech Provider & Business Verification Prerequisites (External Meta Portal)
- [ ] Complete **Business Verification** in Meta Business Settings (legal entity name, tax/registration document, matching website domain `starx-flow.runs-on.dev`).
- [ ] Accept **Meta Tech Provider Terms** and link Solution ID / Partner Business ID if onboarding client WABAs at scale.
- [ ] Set `NEXT_PUBLIC_META_CONFIG_ID` in Vercel after creating the Facebook Login for Business Configuration ID.
- [ ] Submit screencasts + test credentials for **App Review** (`whatsapp_business_management`, `whatsapp_business_messaging`, `instagram_manage_messages`) and switch App Mode from **Development** to **Live**.
