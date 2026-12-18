# External Provider & Integration Status

| Provider / Integration | Configuration Status | Execution Scope in This Initiative | Constraints |
|---|---|---|---|
| **Google Gemini** (`GEMINI_API_KEY`) | Configured in `.env.local` & Vercel Prod | Live free-quota API verification across `AIProvider` & `ModelGateway` | Zero paid tier upgrades; preserve rate-limit resilience |
| **NVIDIA NIM** (`NVIDIA_API_KEY`, `nvidia/nemotron-3.5-bolt-e4b`) | Configured in `.env.local` & Vercel Prod (`DEFAULT_AI_PROVIDER`) | Live free-quota API verification + conflict adherence verification | Keep `NVIDIA_TIMEOUT_MS` fallback cleanly wired |
| **Supabase** (`iotuxpcqewdzvqzncpad`) | Linked & Prod ready; local PG `17.12-4` running at `:55437` | Direct forward SQL migration + RLS/TCP concurrency testing | Zero staging DB creation; synthetic workspaces only |
| **Vercel** (`tarasinghsikh1903-9152s-projects/starx-flow`) | CLI authenticated (`65.14.0`), Node 24.x (`8192 MiB`) | Production deploy of verified `main` commit in Phase 15 | Zero premature deploy before tests pass |
| **Resend** (`RESEND_API_KEY`) | Configured | Live/test email adapter + template verification | Synthetic/test addresses only |
| **Creem Billing** (`CREEM_API_KEY`) | Configured | Test-mode checkout/webhook/entitlement lifecycle tests | Zero real charges (`₹0`) |
| **Google Calendar & Microsoft Outlook** | `GOOGLE_CALENDAR_*`, `MICROSOFT_*` configured | Adapter/OAuth/webhook boundary tests (Calendar `calendar.events` approved) | Preserve OAuth config; mock external HTTP when non-interactive |
| **Meta WhatsApp / IG / Messenger** | `META_*`, `WHATSAPP_*` configured; App Review pending | Fail-closed webhook signature & idempotency tests only | Preserve Meta compliance; Baileys stays removed |
| **Twilio Voice / SMS** | Deferred in StarX Flow 1.0 | Verify `503 DEFERRED_FEATURE` fail-closed guard | Do NOT enable telephony |
