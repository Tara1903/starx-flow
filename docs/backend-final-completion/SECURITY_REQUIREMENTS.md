# Security & Privacy Requirements

1. **Tenant Isolation & Workspace Binding:**
   - Every authenticated staff route must extract workspace scope via verified `organization_members` membership (`authenticateStaffRequest`), never trusting raw caller-supplied `userId` or unverified `organizationId`.
   - `ai_intelligence_traces`, `execution_logs`, `workspace_knowledge_conflicts`, `knowledge_gaps`, `leads`, `deals`, `orders`, `tasks`, `appointments`, `conversations`, `sxie_domain_outbox`, and `sxie_action_approvals` must enforce strict `organization_id` scoping.
2. **Role & Star Restricted Access:**
   - Admin/destructive mutations require `requiredRole: 'admin'` (e.g., KB gap `PATCH`, billing mutations, team edits, GDPR deletion).
   - `guardRestrictedSalesAccess` preserved for Star restricted access paths.
3. **Post-Quantum Hybrid Auth (`starx-hybrid-sig-v1`):**
   - Preserve Ed25519 + ML-DSA-65 verification on `/api/cron/process-jobs` (`hybrid_optional` mode — do NOT switch to global `hybrid_required` or enable prod KEM without explicit owner signoff).
4. **Prompt Injection, Confidentiality & Conflict Safety:**
   - Internal markers (`[internal only]`, `[staff only]`, `internal note:`, `do not share with customer`) excluded from customer retrieval & responses.
   - Disputed high-risk facts (`pricing.*`, `hours.*`, `policy.*`) MUST trigger prompt warnings and strict qualification/abstention (`AIProvider.executeAgent` + `AIOrchestrator`), preventing confident hallucinated answers.
5. **Webhook & Secret Hygiene:**
   - Meta webhooks reject missing/invalid `x-hub-signature-256`; Creem validates HMAC signatures; Cron validates bearer or hybrid PQC signature.
   - Zero credentials, API keys, or production customer PII committed or printed in test output (`npm run scan:secrets`).
6. **Platform vs. Customer Boundary & Password Hardening Controls:**
   - Customer-facing integration endpoints and settings UI must never expose platform-internal infrastructure details (`Resend` inbound address/webhook secret checks, AI provider API/cooldown internals, `Creem` secret readiness, Firebase project ID). Platform diagnostics belong strictly behind admin-only routes (`/api/admin/*`).
   - **Acknowledged Supabase Plan Limitation (Leaked-Password Protection):** Server-side HIBP leaked-password checking requires a paid Supabase Pro+ tier, which the owner explicitly declined (`₹0` additional spend). Existing compensating controls consist of Supabase Auth server-side complexity rules (`lower_upper_letters_digits_symbols`, min 8 characters), WebAuthn passkeys and 8-character email OTP, and client-side `validateStrongPassword` in [passwordStrength.ts](file:///c:/Web%20Apps/starx-flow/src/lib/auth/passwordStrength.ts) (enforced at signup & reset). These compensating controls are explicitly documented as **not equivalent** to full server-side HIBP breach-corpus checking.
