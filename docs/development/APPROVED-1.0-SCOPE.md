# Approved StarX Flow 1.0 product direction

Owner direction received 1 December 2026 after product blueprint commit `6e4be00`. This file supersedes provisional recommendations in `docs/product-finalization/` where they differ. It does not alter the immutable 60-workflow audit or 12 release gates.

StarX Flow is an independent AI-powered business operating system for European service SMBs. Nonregulated appointment-driven businesses are the first target, not the entire identity. Version 1.0 retains account/workspaces/team; WhatsApp, Instagram, Messenger, email and web chat; unified inbox and human handoff; bounded Gemini/NVIDIA AI workforce and validated business actions; full core CRM; services/internal and Google/Microsoft calendars; consent-aware automation; orders/tasks/settings/team; operational analytics; existing Polar tiers, entitlements, quotas and invoices; a comprehensive operational Android app on the existing KMP architecture; and audited platform administration.

Delivery order: verify web chat and email first; then WhatsApp as the flagship commercial channel, followed by Instagram and Messenger. Verify at least one authorized live AI provider first while preserving both providers. Prioritize Android release and preserve iOS compatibility. Keep existing pricing and trial terms unchanged. Customer deposits remain disabled until a compatible tenant-merchant provider is verified. Advanced voice AI, autonomous agent fleets, automatic lead discovery, POS, inventory expansion and general ERP are future releases.

## Separate approved-scope ledger

This ledger is **not** a replacement score for the original audit. Each row advances through implementation, local verification and hosted verification independently. “External” identifies owner/provider prerequisites, not an implementation pass.

| Capability | Current approved-scope state | Next outcome | External gate |
|---|---|---|---|
| Account/workspace/team | Partially implemented; local invitation and selection proof | New owner and staff complete verified hosted workspace journey | Isolated Auth and invitation email |
| Unified inbox, web chat, email | Locally verified in focused paths; hosted unverified | Real inquiry, staff handoff and delivered reply | Staging host and Resend |
| WhatsApp, Instagram, Messenger | Partial adapters; hosted unverified | Separate provider-approved send/receive/receipt proof | Meta business assets, permissions |
| AI and knowledge/actions | Local fixture proof; hosted unverified | Authorized live answer, booking and safe escalation | Cost-bounded Gemini or NVIDIA account |
| CRM and tasks | Local CRM transaction and workspace task tenancy proof; hosted team journey partial | Durable customer, deal, assigned task and staff readback | Staging database for hosted proof |
| Scheduling and external calendars | Local atomic booking proof; hosted sync unverified | Conflict-safe booking/change/confirmation plus provider sync | Google/Microsoft OAuth test assets |
| Automation, orders and analytics | Partial local leases/reports; operational order scope and payment containment locally checked | Consent-aware dispatch, trusted order lifecycle and reconciled reporting | Hosted job runner, channel and authoritative payment provider for settlement |
| Subscription/quotas/invoices | Local signed Polar fixture and partial admission | Authoritative sandbox lifecycle and every-producer enforcement | Separate Polar sandbox |
| Android and iOS compatibility | Android debug build; signed releases blocked | Operational Android device journey; preserve iOS buildability | Signing and macOS/Xcode |
| Platform administration | Partial local role-gated audit read | Audited support actions and recovery | Isolated hosted operator accounts |

No row above is marked fully implemented or hosted verified by this document. See the [unchanged 60-row matrix](FEATURE-COMPLETION-MATRIX.md), [release gates](RELEASE-GATES.md) and [owner actions](OWNER-ACTION-REQUIRED.md).
