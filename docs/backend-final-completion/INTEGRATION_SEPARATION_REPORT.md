# Integration Separation & Multi-Axis Status Report

Implementation files:
- [`src/lib/integrations/healthService.ts`](../../src/lib/integrations/healthService.ts)
- [`src/app/api/integrations/health/route.ts`](../../src/app/api/integrations/health/route.ts)
- [`src/app/api/admin/integrations/health/route.ts`](../../src/app/api/admin/integrations/health/route.ts)
- [`src/app/api/integrations/channels/verify/route.ts`](../../src/app/api/integrations/channels/verify/route.ts)
- [`src/app/api/sxie/overview/route.ts`](../../src/app/api/sxie/overview/route.ts)
- [`src/components/dashboard/ChannelHealth.tsx`](../../src/components/dashboard/ChannelHealth.tsx), [`ChannelGrid.tsx`](../../src/components/dashboard/ChannelGrid.tsx), [`SettingsSection.tsx`](../../src/screens/dashboard/SettingsSection.tsx), [`WorkspaceIntelligencePanel.tsx`](../../src/components/dashboard/WorkspaceIntelligencePanel.tsx)

## 1. Customer Workspace vs Platform Infrastructure Isolation

Customer endpoints (`GET /api/integrations/health`, `GET /api/integrations/channels/verify`, `GET /api/sxie/overview`) and customer dashboard components no longer return or display:
- Resend vendor naming, `/api/webhooks/resend` paths, internal `starx-flow@aisilalune.resend.app` routing aliases, `RESEND_API_KEY`, or `RESEND_WEBHOOK_SECRET` metadata.
- NVIDIA NIM or Google Gemini model IDs, API key statuses, or circuit-breaker cooldown timestamps (`AI Assistant Runtime` / `aiRuntimeHealth` exposes sanitized operational/fallback readiness only).
- Firebase Cloud Messaging (`firebase_fcm`) service-account project IDs or Creem billing gateway environment details.
- Raw environment variable names (`META_APP_SECRET`, `GOOGLE_CALENDAR_CLIENT_ID`, etc.) inside customer-visible detail strings.

Authorized platform administrators query those 8 infrastructure diagnostics (`resend_email`, `nvidia_ai`, `google_gemini`, `firebase_fcm`, `creem_billing`, `meta_app_review`, `google_oauth_app`, `microsoft_oauth_app`) strictly via `GET /api/admin/integrations/health`, guarded by `verifyPlatformAdmin(req)` (`401` when unauthenticated, `403` for non-admin users). Raw tokens/keys/ciphertexts (`enc:v1:`) are never returned in either scope.

## 2. Multi-Axis Status Dimensions (`IntegrationStatusDimensions`)

Every `IntegrationHealthItem` reports 7 orthogonal dimensions:
1. `accountConnection`: `'connected' | 'not_connected' | 'platform_managed'`
2. `providerAuthorization`: `'authorized' | 'unverified' | 'expired' | 'missing' | 'not_applicable'`
3. `externalApprovalRequired`: `boolean` (e.g., `true` for Meta WhatsApp/Instagram/Messenger public onboarding, `false` for Google/Microsoft Workspace Calendars)
4. `operationalReadiness`: `'operational' | 'limited' | 'attention_needed' | 'unavailable'`
5. `workspaceProvisioned`: `boolean`
6. `subscriptionEligible`: `boolean` (derived from `loadOrganizationEntitlements` via `isPlatformAllowed`, `featureFlags.google_calendar`, `featureFlags.outlook_calendar`, and `isReadOnly`)
7. `serviceDegradation`: `boolean`
