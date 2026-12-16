# StarX Flow — Product Truth Matrix (Verified Baseline)

**Verification Date:** 2026-12-15  
**Primary Sources Verified in Worktree (`C:\Web Apps\starx-flow-redesign`):**
- `src/lib/plans.ts` (`PLAN_CATALOG_VERSION = '1.0.0'`, `CANONICAL_PLANS`, `SINGLE_PLATFORM_CHANNEL_AVAILABILITY`)
- `src/lib/industries/registry.ts` (`INDUSTRY_REGISTRY_STATS = { totalCategories: 19, totalBusinessTypes: 153 }`)
- `src/lib/androidRelease.ts` & `src/app/app/MobileAppPage.tsx`
- `src/app/api/demo/route.ts`, `src/app/api/ai/sandbox/route.ts`, `docs/content-integration/PRODUCT_TRUTH_MATRIX.md`

| Feature / Claim | Verified Status | Public Presentation Constraint |
|---|---|---|
| **Industry Registry** | Verified live (`19 categories / 153 business types`) + `13` detailed playbook pages | Cite exact `19 categories / 153 business types`. |
| **Website Chat Widget (`/widget.js`)** | Verified live per workspace (`available: true`) | Safe to present as live channel across trial and paid plans. |
| **Business Email (Resend + Svix)** | Configurable per workspace (`available: true`) | Note DNS DKIM/SPF & routing verification requirement. |
| **WhatsApp, Instagram, Messenger** | **Pending external Meta App Review** (`available: false`) | Must ALWAYS show explicit `Pending Meta approval` / `Subject to Meta approval` status. Never claim live today. |
| **Google Calendar Sync** | Verified live (`calendar.events`, `calendarlist.readonly`, AES-256-GCM tokens) | Adheres to Google Limited Use; never claim model training on OAuth data. |
| **Microsoft Outlook Calendar Sync** | Owner-verified / Configurable OAuth 2.0 | State configurable via Microsoft Graph OAuth setup. |
| **Conflict-Locked Booking (`btree_gist`)** | Verified live | Explain exclusion locks & live calendar checks; never promise `100%` error immunity or sub-2s speed SLAs. |
| **AI Workforce & Intelligence** | Verified live (`Gemini` primary + `NVIDIA` NIM fallback, 15 workspace intelligence upgrades) | Highlight grounded KB, website extraction (up to 8 pages), gap alerts, multilingual response, personality sliders, activity trace, human pause/takeover; Playground is `sandboxed`. |
| **7-Day Free Trial & Pricing Tiers** | Verified canonical (`$0` 7-day trial, 100 credits/contacts/runs/MB, no card required; Single `$19/mo`, Starter `$29/mo`, Growth `$59/mo`, Pro `$99/mo`; annual = 2 months free; Creem Merchant of Record) | Single Platform checkout restricted to live channels (`Web Chat`, `Email`); recommender must surface lowest suitable plan from real limits + include estimate disclaimer. |
| **Android Companion App (`/app`)** | Available via approved Android APK release (play/app stores `Coming soon`) | Surface authentic screenshots (`/android-dashboard.webp`, `/android-calendar.webp`, `/android-leads.webp`). Never fabricate App Store / Play Store launch or native iOS release. |
| **Demo Form (`/demo`)** | Verified `/api/demo` request intake + confirmation email when configured | Distinguish demonstration request (manual team scheduling) from instant self-booked calendar confirm. |
| **Contact & Footer Updates** | Mailto draft preparation (`SUPPORT_EMAIL`) | Never claim automatic backend ticket/newsletter persistence when only drafting email. |
| **Digital Intake Forms** | Configurable non-clinical intake checklists (`contains_health_data=false`) | Explicitly exclude clinical PHI / medical diagnosis on healthcare & dental demos. |
| **SMS (Twilio), PSTN Voice, POS, Deposits, Native iOS** | Deferred (`sms_messages: 0`, `voice_minutes: 0`) | Excluded from active plan offerings and preview channel bars. |
| **Baileys / QR WhatsApp / Direct WhatsApp Calls** | Permanently removed | Zero public references. |
