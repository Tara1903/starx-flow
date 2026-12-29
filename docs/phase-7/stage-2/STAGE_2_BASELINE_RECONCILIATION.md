# StarX Flow Phase 7 Stage 2 — Baseline Reconciliation (`7c68adfd` × `17f55cf5`)

## Ancestry Verification
- **Phase 7 Head:** `7c68adfd0748554af124226ed1c0738f38321369` (`feat/phase-7-native-kmp`)
- **Meta Production Release:** `17f55cf5acdcc2477223ce78257c339ef790792f` (`release/meta-approval-activation`, worktree `C:/Web Apps/starx-flow-meta-release`)
- **Common Merge Base:** `47c01f5c79c10d52d81a48c6abc0b9ef8d39ebfb`
- **Total Files Changed in `17f55cf5`:** `66` files (zero database migrations, zero changes under `mobile/`).

## Reconciliation Strategy (Selective Safe Integration — Zero Blind Overwrite)
We **do not** blindly merge `17f55cf5` over Phase 7 because Phase 7 contains **stricter** multi-org routing security from Phase 5.2/5.3 (`whatsappCloudProvider.ts` and `instagramAdapter.ts` already removed legacy `connected_channels` fallbacks, and `embedded-signup/route.ts` enforces `INTERNAL_PLATFORM_ORG_ID`).

| File Group | Action | Rationale |
|---|---|---|
| `src/lib/plans.ts` | Taken cleanly from `17f55cf5` | Activates WhatsApp, Instagram, Messenger (`available: true`, `"Available now"`) for Single Platform (`Creem` sole MoR). |
| `src/app/api/billing/checkout/route.ts`, `src/app/api/billing/subscription/route.ts`, `src/lib/billing/billingService.ts` | Taken cleanly from `17f55cf5` | Removes obsolete `"awaiting Meta provider approval"` 409 copy. |
| `src/app/api/integrations/channels/verify/route.ts` | Taken cleanly from `17f55cf5` | Fixes Messenger webhook URL (`/api/integrations/facebook/webhook`) and switches `?access_token=` → `Authorization: Bearer`. |
| `tests/test-meta-activation.ts` | Added cleanly from `17f55cf5` | Regression test covering Meta activation & routing fail-closed behavior. |
| `src/app/api/integrations/whatsapp/embedded-signup/route.ts` | Targeted merge | Keeps Phase 7 `INTERNAL_PLATFORM_ORG_ID` guard + adopts `17f55cf5` Config ID pending 503 copy. |
| `src/lib/integrations/healthService.ts` | Targeted merge | Keeps Phase 7 `params.organizationId` precedence + adopts `17f55cf5` `App Review Approved` platform item, `Not connected` customer workspace state, and `Authorization: Bearer`. |
| `src/components/dashboard/ConversationThread.tsx` | Targeted merge | Keeps Phase 7 `25000`ms presence interval + adopts `17f55cf5` `NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED` 7-day gating. |
| `src/lib/integrations/whatsapp/whatsappCloudProvider.ts` | Preserved Phase 7 | Already stricter than `17f55cf5` (no legacy `connected_channels` fallback, rejects ambiguous multi-org `phone_number_id`, zero `envCreds` leak). |
| `src/lib/integrations/instagram/instagramAdapter.ts` | Targeted merge | Preserves Phase 7 removal of legacy `connected_channels` fallback + ensures ambiguous in-memory mapping rejection. |
| Native KMP App (`mobile/app-ui`, `mobile/shared`, `mobile/apple`) | Updated to match | Reflects 11/11 live Meta permissions, 4/4 active webhooks, workspace connect required, 24h care window, Embedded Signup disabled pending Config ID, 7-day `HUMAN_AGENT` disabled pending approval, and `Creem` sole MoR across `Connect`, `Onboarding`, `Inbox`, `Orders & Billing`, and `Settings → Channels`. |

## Preserved Meta Restrictions
- **Embedded Signup popup:** Remains disabled (`503 META_EMBEDDED_SIGNUP_DISABLED`) until Configuration ID is verified in Meta Developer Portal.
- **7-day `HUMAN_AGENT` tag:** Remains disabled until separately submitted and approved by Meta.
- **Live messaging claim rule:** Webhook health checks (`4/4 active`) and Graph API permission status (`11/11 live`) do **not** constitute end-to-end live customer messaging verification.
- **Production untouched:** `C:\Web Apps\starx-flow` and `C:\Web Apps\starx-flow-meta-release` are strictly read-only.
