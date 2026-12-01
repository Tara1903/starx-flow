# Complete feature catalogue

**Status:** proposal for owner review, 1 December 2026. This catalogue preserves all 60 original audit IDs. Release classes below are recommendations, not approved scope or revised audit scores. Original implementation descriptions and closure criteria come from [the immutable inventory](../audit/feature-inventory.json); newer local evidence is in [the checkpoint matrix](../development/FEATURE-COMPLETION-MATRIX.md). “Current” means observed implementation, not hosted proof. The expected experience is the product contract that still needs validation.

## Acquisition and access

### Public product content and navigation (`public-site`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to a signed-out visitor can reach the public pages at desktop and mobile widths.
- **Intended behavior:** A signed-out visitor can reach the public pages at desktop and mobile widths. **Current:** Landing, pricing, industry, comparison and resource routes serve rendered content (VERIFIED COMPLETE). **Missing:** No remaining work for this narrowly scoped access criterion.
- **Related modules / dependencies:** Acquisition and access; Vercel and public assets. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** A signed-out visitor can reach the public pages at desktop and mobile widths; Public browser and HTTP observations. **Recommendation:** Optional enhancement (audit priority P3).

### Canonical, robots and sitemap delivery (`search-metadata`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to canonical host, robots and sitemap resolve independently.
- **Intended behavior:** Canonical host, robots and sitemap resolve independently. **Current:** Public metadata, sitemap and robots resolve on custom hostname (VERIFIED COMPLETE). **Missing:** Polish private-root directives and verify external indexing separately.
- **Related modules / dependencies:** Acquisition and access; App Router and production domain. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Canonical host, robots and sitemap resolve independently; HTTP and browser, SEO source assertions supplementary. **Recommendation:** Optional enhancement (audit priority P3).

### Public liveness and custom hostname (`public-availability`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to public hostname and health response are reachable, alias redirects.
- **Intended behavior:** Public hostname and health response are reachable, alias redirects. **Current:** Liveness route and canonical website serve requests, Vercel alias redirects (VERIFIED COMPLETE). **Missing:** Build separate dependency readiness and metrics.
- **Related modules / dependencies:** Acquisition and access; Vercel configuration. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Public hostname and health response are reachable, alias redirects; Anonymous production HTTP. **Recommendation:** Optional enhancement (audit priority P2).

### Signed-out web dashboard/admin gate (`guest-gates`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to anonymous browser reaches login or admin login before using dashboard sections.
- **Intended behavior:** Anonymous browser reaches login or admin login before using dashboard sections. **Current:** Signed-out browser transitions to the proper sign-in screen (VERIFIED COMPLETE). **Missing:** Verify direct URLs and backend enforcement in role tests.
- **Related modules / dependencies:** Acquisition and access; Browser auth state. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Anonymous browser reaches login or admin login before using dashboard sections; Production browser redirects, authenticated RBAC scored separately. **Recommendation:** Optional enhancement (audit priority P0).

### Demo request and CRM notification (`demo-form`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to valid test submission results in one stored lead and defined delivery state.
- **Intended behavior:** Valid test submission results in one stored lead and defined delivery state. **Current:** Form and demo handler with persistence and notification logic (IMPLEMENTED UNVERIFIED). **Missing:** Confirm successful one-time persistence and permissioned dispatch in staging.
- **Related modules / dependencies:** Acquisition and access; Supabase, Resend. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Valid test submission results in one stored lead and defined delivery state; Empty browser form validation and app source. **Recommendation:** Important 1.0 (audit priority P1).

### Homepage module activation and chat booking examples (`landing-contact`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to test users know whether an interaction is simulated and receive only truthful confirmation.
- **Intended behavior:** Test users know whether an interaction is simulated and receive only truthful confirmation. **Current:** Interactive script reports successful module enablement or booking without actual transaction (MOCK OR PLACEHOLDER). **Missing:** Label examples or wire action to a real approved flow.
- **Related modules / dependencies:** Acquisition and access; Marketing and verified provider boundary. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Test users know whether an interaction is simulated and receive only truthful confirmation; StarXFlowLanding.tsx, browser. **Recommendation:** Optional enhancement (audit priority P3).

### Password registration/sign-in and session lifecycle (`staff-auth`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to fresh account establishes validated session and can refresh and revoke on each supported channel.
- **Intended behavior:** Fresh account establishes validated session and can refresh and revoke on each supported channel. **Current:** Supabase password auth and client session flow, mobile session lifecycle gaps (IMPLEMENTED UNVERIFIED). **Missing:** Verify hosted lifecycle, refresh, rate controls and revocation.
- **Related modules / dependencies:** Acquisition and access; Supabase Auth. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Fresh account establishes validated session and can refresh and revoke on each supported channel; Source and disposable web fixture. **Recommendation:** Essential 1.0 (audit priority P1).

### Email OTP issue, verify and session (`otp`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to no session without server verification, expiry and replay cases pass.
- **Intended behavior:** No session without server verification, expiry and replay cases pass. **Current:** Resend-backed web OTP, mobile locally grants identity on some failures (PARTIALLY IMPLEMENTED). **Missing:** Fail closed, commit atomic consume and verify provider and mobile contract.
- **Related modules / dependencies:** Acquisition and access; Supabase Auth, Resend. **Feasibility:** Feasible with authorized cost-bounded model access. **Value / complexity:** Operational reliability / High.
- **Verification / priority:** No session without server verification, expiry and replay cases pass; OTP routes and mobile repository source. **Recommendation:** Important 1.0 (audit priority P0).

### Password recovery and OAuth login (`recovery-auth`)

- **Purpose, user and experience:** visitor or business owner uses clear public entry, verified sign-in and guided setup to eligible account can recover/sign in using a verified callback and revoke sessions.
- **Intended behavior:** Eligible account can recover/sign in using a verified callback and revoke sessions. **Current:** Google OAuth initiation exists. No dedicated password reset route or caller was found. (PARTIALLY IMPLEMENTED). **Missing:** Implement password recovery and exercise expired/malformed callbacks in staging.
- **Related modules / dependencies:** Acquisition and access; Supabase Auth and OAuth settings. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Eligible account can recover/sign in using a verified callback and revoke sessions; Auth pages and authStore. **Recommendation:** Important 1.0 (audit priority P1).

## Workspace and administration

### Create workspace and resume configuration (`workspace-setup`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to a clean tenant can complete setup, refresh and see saved config applied.
- **Intended behavior:** A clean tenant can complete setup, refresh and see saved config applied. **Current:** Setup steps and stored progress exist, browser test has misleading fallback (PARTIALLY IMPLEMENTED). **Missing:** Apply settings consistently, resolve profile/org and clarify trial/test state.
- **Related modules / dependencies:** Workspace and administration; Supabase auth, org and onboarding tables. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** A clean tenant can complete setup, refresh and see saved config applied; Setup pages and onboardingStore. **Recommendation:** Essential 1.0 (audit priority P1).

### Channel onboarding smoke test (`onboarding-test`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to distinguishes simulated reply, send and provider delivery.
- **Intended behavior:** Distinguishes simulated reply, send and provider delivery. **Current:** Generic chat call or canned response followed by channel delivered/replied states (MOCK OR PLACEHOLDER). **Missing:** Replace with truthful simulation or observed send and delivery receipt.
- **Related modules / dependencies:** Workspace and administration; Channel adapter/test environment. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Distinguishes simulated reply, send and provider delivery; src/app/setup/test/page.tsx. **Recommendation:** Replace placeholder (audit priority P1).

### Workspace overview and counters (`dashboard-home`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to metrics and recent activity match fixture records across supported platforms.
- **Intended behavior:** Metrics and recent activity match fixture records across supported platforms. **Current:** Web dashboard real service hooks, mobile summary mismatch and fallback counts (PARTIALLY IMPLEMENTED). **Missing:** Align empty and nonempty DTO contract, surface loading errors.
- **Related modules / dependencies:** Workspace and administration; Auth, summary API, DB. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Metrics and recent activity match fixture records across supported platforms; Mobile summary route and Kotlin DTO/repo. **Recommendation:** Essential 1.0 (audit priority P1).

### Invite staff and accept into the correct organization (`team-invites`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to fresh invited user gains intended tenant role exactly once.
- **Intended behavior:** Fresh invited user gains intended tenant role exactly once. **Current:** Invite service and accept endpoint exist, signup ignores invite token (PARTIALLY IMPLEMENTED). **Missing:** Complete invite link-to-membership journey and expiry handling.
- **Related modules / dependencies:** Workspace and administration; Auth, email and organization tables. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Fresh invited user gains intended tenant role exactly once; teamService and signup page. **Recommendation:** Essential 1.0 (audit priority P1).

### Tenant roles and operator scope (`tenant-rbac`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to role matrix denies mixed-tenant unauthorized reads and writes end to end.
- **Intended behavior:** Role matrix denies mixed-tenant unauthorized reads and writes end to end. **Current:** Staff role aggregation can carry privilege across organizations and direct paths differ by RLS (BROKEN). **Missing:** Bind auth and resource rows to one tenant, review policies and scheduled writes.
- **Related modules / dependencies:** Workspace and administration; RLS and shared authorization. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Role matrix denies mixed-tenant unauthorized reads and writes end to end; src/lib/auth/serverAuth.ts and SQL audit. **Recommendation:** Essential 1.0 (audit priority P0).

### Platform operations, clients, leads and support (`admin`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to authorized operator actions are server-checked and audited.
- **Intended behavior:** Authorized operator actions are server-checked and audited. **Current:** Admin login, lists, support APIs and UI. Some settings controls are visual. (PARTIALLY IMPLEMENTED). **Missing:** Verify admin identity source, audit logging and privileged action trace.
- **Related modules / dependencies:** Workspace and administration; Platform role, DB and audit trail. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Authorized operator actions are server-checked and audited; Admin handlers and AdminSettingsView. **Recommendation:** Important 1.0 (audit priority P0).

### Profile, business settings and preferences (`profile`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to settings persist and clear errors are shown across relaunch.
- **Intended behavior:** Settings persist and clear errors are shown across relaunch. **Current:** Both clients show settings with API/direct storage, advanced settings vary (IMPLEMENTED UNVERIFIED). **Missing:** Confirm writes, failure states and device parity.
- **Related modules / dependencies:** Workspace and administration; Supabase Auth and profiles. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Settings persist and clear errors are shown across relaunch; Settings handlers and web/mobile settings screens. **Recommendation:** Important 1.0 (audit priority P2).

### Data export and account erasure (`gdpr`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to authorized request obtains complete export or recoverable consistent erasure.
- **Intended behavior:** Authorized request obtains complete export or recoverable consistent erasure. **Current:** Handlers exist; UI does not send expected auth or confirmation contract (BROKEN). **Missing:** Align request contract and orchestrate consistent deletion/export.
- **Related modules / dependencies:** Workspace and administration; Auth and data ownership map. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Authorized request obtains complete export or recoverable consistent erasure; SettingsSection and gdpr handlers. **Recommendation:** Optional enhancement (audit priority P0).

### Signup through selected plan and trial (`trial`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to plan selection persists under the documented trial or checkout rules.
- **Intended behavior:** Plan selection persists under the documented trial or checkout rules. **Current:** Pricing opens generic signup, separate trial creation method has no active caller found (PARTIALLY IMPLEMENTED). **Missing:** Connect or qualify checkout/trial semantics and published plan names.
- **Related modules / dependencies:** Workspace and administration; Polar and canonical plan configuration. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Potentially material; scope dependent / Medium.
- **Verification / priority:** Plan selection persists under the documented trial or checkout rules; PricingClient, billingStore and Polar code. **Recommendation:** Owner decision (audit priority P1).

### Operator audit-log control and review (`admin-audit`)

- **Purpose, user and experience:** owner, staff or platform operator uses selected-workspace console with role-appropriate controls to authorized settings reflect persisted, auditable operating state.
- **Intended behavior:** Authorized settings reflect persisted, auditable operating state. **Current:** Admin settings audit logging control toggles local state. DB audit and operational event code exist separately. (UI ONLY). **Missing:** Connect to a real control/read path or remove inert control and preserve mandatory audit policy.
- **Related modules / dependencies:** Workspace and administration; Role enforcement and audit schema. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Authorized settings reflect persisted, auditable operating state; AdminSettingsView and migration audit. **Recommendation:** Important 1.0 (audit priority P2).

## Communication

### Inbox triage, presence, reply and handoff (`inbox`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to agent and user see timely messages and handoff, with tenant isolation.
- **Intended behavior:** Agent and user see timely messages and handoff, with tenant isolation. **Current:** Web conversation routes and realtime client, mobile inbox screens and API paths (IMPLEMENTED UNVERIFIED). **Missing:** Verify concurrent threads, channel reply, resubscription and ownership.
- **Related modules / dependencies:** Communication; Supabase Realtime and provider sandbox. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Agent and user see timely messages and handoff, with tenant isolation; Conversation handlers, inbox views, apps source. **Recommendation:** Essential 1.0 (audit priority P1).

### AI reply suggestions and summaries (`inbox-ai`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to authorized staff gets a relevant draft without sending it automatically.
- **Intended behavior:** Authorized staff gets a relevant draft without sending it automatically. **Current:** Conversation suggestion handler uses AI and context (IMPLEMENTED UNVERIFIED). **Missing:** Verify external inference operating costs and approval feedback.
- **Related modules / dependencies:** Communication; Gemini or NVIDIA, conversation logs. **Feasibility:** Feasible with authorized cost-bounded model access. **Value / complexity:** Core customer value / High.
- **Verification / priority:** Authorized staff gets a relevant draft without sending it automatically; src/app/api/conversations/[id]/suggest/route.ts. **Recommendation:** Essential 1.0 (audit priority P1).

### Embeddable public chat (`widget`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to anonymous visitor gets isolated conversation while verified returning user can resume.
- **Intended behavior:** Anonymous visitor gets isolated conversation while verified returning user can resume. **Current:** Widget iframe is blocked by production frame policy. Public chat also has a customer identity gap (BROKEN). **Missing:** Bind identity to verified context and validate cross-origin configuration.
- **Related modules / dependencies:** Communication; Widget installation and tenant config. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Anonymous visitor gets isolated conversation while verified returning user can resume; src/app/widget.js/route.ts and chat route. **Recommendation:** Essential 1.0 (audit priority P0).

### Cross-device delivery and notification preferences (`notifications`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to logged-in install receives one test push, revoked token cannot receive.
- **Intended behavior:** Logged-in install receives one test push, revoked token cannot receive. **Current:** Web UI/store and mobile token registration endpoint exist. Native delivery/registration is unwired. (PARTIALLY IMPLEMENTED). **Missing:** Connect lifecycle-safe registration and a measured delivery sender.
- **Related modules / dependencies:** Communication; FCM/APNs or selected push infrastructure. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Logged-in install receives one test push, revoked token cannot receive; Mobile notification route and mobile source. **Recommendation:** Important 1.0 (audit priority P2).

### WhatsApp Cloud connection, webhooks and replies (`whatsapp`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to verified webhook maps to correct tenant and approved test reply settles once.
- **Intended behavior:** Verified webhook maps to correct tenant and approved test reply settles once. **Current:** Meta OAuth and Cloud adapter/webhook entry points exist, duplicate handlers and fallback routing need proof (PARTIALLY IMPLEMENTED). **Missing:** Confirm signed inbound, correct routing, delivery and reconnect in sandbox.
- **Related modules / dependencies:** Communication; Meta app review, business account and token vault. **Feasibility:** Conditional on provider approval and business assets. **Value / complexity:** Potentially material; scope dependent / High.
- **Verification / priority:** Verified webhook maps to correct tenant and approved test reply settles once; Meta/WhatsApp handlers and gateway. **Recommendation:** Owner decision (audit priority P1).

### WhatsApp voice notes and direct calling (`whatsapp-voice`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to opted-in voice note produces transcript and correct replies without implying live calls.
- **Intended behavior:** Opted-in voice note produces transcript and correct replies without implying live calls. **Current:** Audio transcription path exists, direct WhatsApp calling is future work (PARTIALLY IMPLEMENTED). **Missing:** Verify transcription and communicate call scope separately.
- **Related modules / dependencies:** Communication; Meta media permission, Gemini. **Feasibility:** Conditional on provider approval and business assets. **Value / complexity:** Supporting or segment-specific / High.
- **Verification / priority:** Opted-in voice note produces transcript and correct replies without implying live calls; WhatsApp webhook and setup page. **Recommendation:** Future candidate (audit priority P2).

### WhatsApp Web linked-device background service (`baileys`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to active supported connection method and operating agreement are documented.
- **Intended behavior:** Active supported connection method and operating agreement are documented. **Current:** Historical Render/Baileys paths and configuration references survive. Active server is absent at HEAD. (NOT IMPLEMENTED). **Missing:** Remove stale journey or supply approved separate implementation and operation model.
- **Related modules / dependencies:** Communication; Dedicated long-running host and platform review. **Feasibility:** Conditional on provider approval and business assets. **Value / complexity:** Supporting or segment-specific / High.
- **Verification / priority:** Active supported connection method and operating agreement are documented; Git, keepalive and source. **Recommendation:** Future candidate (audit priority P3).

### Instagram business messaging (`instagram`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to test account connects, receives signed inbound and sends approved reply.
- **Intended behavior:** Test account connects, receives signed inbound and sends approved reply. **Current:** Connect/disconnect, webhook, send and gateway adapter exist (PARTIALLY IMPLEMENTED). **Missing:** Test approval, reconnect, signatures and scoped send in sandbox.
- **Related modules / dependencies:** Communication; Meta Instagram permissions. **Feasibility:** Conditional on provider approval and business assets. **Value / complexity:** Potentially material; scope dependent / High.
- **Verification / priority:** Test account connects, receives signed inbound and sends approved reply; Instagram handler/integration audit. **Recommendation:** Owner decision (audit priority P1).

### Facebook Messenger inbound and outbound (`messenger`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to page event routes to intended organization and gets one approved reply.
- **Intended behavior:** Page event routes to intended organization and gets one approved reply. **Current:** Webhook/adapter and UI pointers exist with provider dependencies (PARTIALLY IMPLEMENTED). **Missing:** Verify page ownership and active route binding.
- **Related modules / dependencies:** Communication; Meta Page integration. **Feasibility:** Conditional on provider approval and business assets. **Value / complexity:** Potentially material; scope dependent / High.
- **Verification / priority:** Page event routes to intended organization and gets one approved reply; Facebook webhook and adapter. **Recommendation:** Owner decision (audit priority P2).

### Resend inbound, outbound and receipt treatment (`email-channel`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to test inbound and reply remain traceable and isolated.
- **Intended behavior:** Test inbound and reply remain traceable and isolated. **Current:** Email webhook and outbound code exist. Standard inbound notification lacks body and the adapter does not retrieve it. (PARTIALLY IMPLEMENTED). **Missing:** Verify signatures, disposition, dedup, opt-out and delivery metrics.
- **Related modules / dependencies:** Communication; Resend domain and signing key. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Test inbound and reply remain traceable and isolated; Resend handler and email templates. **Recommendation:** Essential 1.0 (audit priority P1).

### SMS setup and Twilio calls (`sms-voice`)

- **Purpose, user and experience:** customer and assigned staff uses one chronological thread with channel identity, status and handoff to configured test number proves relevant capability or it is labeled unavailable.
- **Intended behavior:** Configured test number proves relevant capability or it is labeled unavailable. **Current:** Voice webhook wiring and a simulated or credentials-only SMS setup are present (PARTIALLY IMPLEMENTED). **Missing:** Choose supported feature scope, validate actual connectivity before success.
- **Related modules / dependencies:** Communication; Twilio credentials and approved numbers. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Configured test number proves relevant capability or it is labeled unavailable; Twilio webhook and setup/sms. **Recommendation:** Future candidate (audit priority P2).

## CRM and sales

### Contacts and lead intelligence (`crm-leads`)

- **Purpose, user and experience:** owner or sales staff uses searchable customer record and actionable pipeline to staff can persist and update one lead without data from another tenant.
- **Intended behavior:** Staff can persist and update one lead without data from another tenant. **Current:** Lead CRUD, people, actions, workspace summary and lists (IMPLEMENTED UNVERIFIED). **Missing:** Exercise complete create/update/merge/rollback and mobile parity.
- **Related modules / dependencies:** CRM and sales; Postgres tenant model. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Staff can persist and update one lead without data from another tenant; CRM route and screen traces. **Recommendation:** Essential 1.0 (audit priority P1).

### Deals and sales pipelines (`crm-deals`)

- **Purpose, user and experience:** owner or sales staff uses searchable customer record and actionable pipeline to moves between configured stages and preserves owner/audit state.
- **Intended behavior:** Moves between configured stages and preserves owner/audit state. **Current:** Deal and pipeline handlers with web views (IMPLEMENTED UNVERIFIED). **Missing:** Validate stage changes and forecasts on fresh tenant data.
- **Related modules / dependencies:** CRM and sales; CRM migrations. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Moves between configured stages and preserves owner/audit state; src/app/api/crm/deals/route.ts and CRM source. **Recommendation:** Important 1.0 (audit priority P1).

### Lead search, review, and import (`lead-finder`)

- **Purpose, user and experience:** owner or sales staff uses searchable customer record and actionable pipeline to permissioned test import is traceable, deduplicated and cost bounded.
- **Intended behavior:** Permissioned test import is traceable, deduplicated and cost bounded. **Current:** Search and import handlers exist. Acquisition channels depend on provider and feature settings. (PARTIALLY IMPLEMENTED). **Missing:** Demonstrate provider-backed lookup and duplicate/import policy.
- **Related modules / dependencies:** CRM and sales; Search/AI provider and CRM schema. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Permissioned test import is traceable, deduplicated and cost bounded; CRM finder route sources. **Recommendation:** Future candidate (audit priority P2).

### CRM sequences, enrollments and persisted runs (`sequences`)

- **Purpose, user and experience:** owner or sales staff uses searchable customer record and actionable pipeline to a sandbox enrollment executes each approved step once.
- **Intended behavior:** A sandbox enrollment executes each approved step once. **Current:** Sequence and enroll APIs, coupled to background execution (PARTIALLY IMPLEMENTED). **Missing:** Verify multi-step delivery, cancellation and idempotency.
- **Related modules / dependencies:** CRM and sales; Queue and delivery provider. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** A sandbox enrollment executes each approved step once; CRM and job/service sources. **Recommendation:** Optional enhancement (audit priority P2).

### Task list, priority, dates and status (`tasks`)

- **Purpose, user and experience:** owner or sales staff uses searchable customer record and actionable pipeline to owner can create and transition a task and regenerate state after refresh.
- **Intended behavior:** Owner can create and transition a task and regenerate state after refresh. **Current:** Web uses direct Supabase task CRUD with local-only fallback; mobile lacks a task screen (PARTIALLY IMPLEMENTED). **Missing:** Expose real persistence state and verify owner-scoped updates.
- **Related modules / dependencies:** CRM and sales; Supabase tasks. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Owner can create and transition a task and regenerate state after refresh; TasksSection and taskStore. **Recommendation:** Important 1.0 (audit priority P1).

## Scheduling and services

### Staff calendar and appointment management (`calendar`)

- **Purpose, user and experience:** customer and service staff uses service and time choice, conflict-safe reservation and confirmation to day and booking edits persist safely across device restart.
- **Intended behavior:** Day and booking edits persist safely across device restart. **Current:** Web staff calendar direct DB writes, mobile calendar persistence gaps (PARTIALLY IMPLEMENTED). **Missing:** Converge on validated booking API and explicit persisted state.
- **Related modules / dependencies:** Scheduling and services; Appointment schema, native DTOs. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Day and booking edits persist safely across device restart; calendarStore, mobile CalendarRepositoryImpl.kt. **Recommendation:** Essential 1.0 (audit priority P1).

### Customer booking, reschedule and cancel (`public-booking`)

- **Purpose, user and experience:** customer and service staff uses service and time choice, conflict-safe reservation and confirmation to a duplicate slot is rejected and a real booking remains editable after restart.
- **Intended behavior:** A duplicate slot is rejected and a real booking remains editable after restart. **Current:** Public booking route and AI tools exist with split and memory fallback paths (PARTIALLY IMPLEMENTED). **Missing:** Route all writers through atomic conflict and tenant checks.
- **Related modules / dependencies:** Scheduling and services; Availability model and DB RPC. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** A duplicate slot is rejected and a real booking remains editable after restart; Booking route and toolExecutor. **Recommendation:** Essential 1.0 (audit priority P0).

### Google Calendar connect, sync, disconnect (`calendar-google`)

- **Purpose, user and experience:** customer and service staff uses service and time choice, conflict-safe reservation and confirmation to a verified OAuth calendar reflects creation and cancellation without loops.
- **Intended behavior:** A verified OAuth calendar reflects creation and cancellation without loops. **Current:** OAuth endpoints, webhook and store paths present (PARTIALLY IMPLEMENTED). **Missing:** Verify token refresh and bidirectional state in sandbox.
- **Related modules / dependencies:** Scheduling and services; Google credentials and consent. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / High.
- **Verification / priority:** A verified OAuth calendar reflects creation and cancellation without loops; Google handlers and integration audit. **Recommendation:** Future candidate (audit priority P1).

### Microsoft Outlook connect and sync (`calendar-microsoft`)

- **Purpose, user and experience:** customer and service staff uses service and time choice, conflict-safe reservation and confirmation to a verified Outlook calendar reflects changes and renews sync.
- **Intended behavior:** A verified Outlook calendar reflects changes and renews sync. **Current:** OAuth endpoints and webhook present (PARTIALLY IMPLEMENTED). **Missing:** Verify subscription lifecycle and reconnect.
- **Related modules / dependencies:** Scheduling and services; Microsoft tenant app and Graph. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / High.
- **Verification / priority:** A verified Outlook calendar reflects changes and renews sync; Microsoft handlers and integration audit. **Recommendation:** Future candidate (audit priority P2).

### Reminders, no-show recovery and review requests (`post-visit`)

- **Purpose, user and experience:** customer and service staff uses service and time choice, conflict-safe reservation and confirmation to one eligible appointment generates one traceable and appropriately timed message.
- **Intended behavior:** One eligible appointment generates one traceable and appropriately timed message. **Current:** Calendar and Business OS actions queue scheduled automation (PARTIALLY IMPLEMENTED). **Missing:** Verify accepted consent, completed appointment triggers and provider delivery.
- **Related modules / dependencies:** Scheduling and services; Cron, jobs and communication provider. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** One eligible appointment generates one traceable and appropriately timed message; Automation recovery route and reputationRecoveryService. **Recommendation:** Important 1.0 (audit priority P1).

### Digital waiver and health intake submission (`public-intake`)

- **Purpose, user and experience:** customer and service staff uses service and time choice, conflict-safe reservation and confirmation to any advertised intake journey can be demonstrated with synthetic data.
- **Intended behavior:** Any advertised intake journey can be demonstrated with synthetic data. **Current:** Public product claims describe intake but no matching persisted waiver workflow was found (NOT IMPLEMENTED). **Missing:** Remove unsupported claim or define scoped secure intake after core release.
- **Related modules / dependencies:** Scheduling and services; Privacy and retention requirements. **Feasibility:** Feasible with authorized cost-bounded model access. **Value / complexity:** Supporting or segment-specific / High.
- **Verification / priority:** Any advertised intake journey can be demonstrated with synthetic data; FeaturesClient and web/API audit. **Recommendation:** Optional enhancement (audit priority P3).

## AI workforce

### AI receptionist tenant settings and inbound orchestration (`receptionist`)

- **Purpose, user and experience:** owner, customer and service staff uses configured assistant with visible control and human override to test customer conversation results in a scoped reply or explicit handoff.
- **Intended behavior:** Test customer conversation results in a scoped reply or explicit handoff. **Current:** Configured orchestration and adapters exist, legacy routes and identity boundary remain (PARTIALLY IMPLEMENTED). **Missing:** Verify safe scoped provider execution, failure and human fallback.
- **Related modules / dependencies:** AI workforce; Gemini/NVIDIA, webhooks, tenant context. **Feasibility:** Feasible with authorized cost-bounded model access. **Value / complexity:** Core customer value / High.
- **Verification / priority:** Test customer conversation results in a scoped reply or explicit handoff; AI orchestrator and receptionist settings. **Recommendation:** Essential 1.0 (audit priority P0).

### Gemini/NVIDIA inference and fallback (`provider-inference`)

- **Purpose, user and experience:** owner, customer and service staff uses configured assistant with visible control and human override to configured provider returns attributable inference and outages produce a safe fallback.
- **Intended behavior:** Configured provider returns attributable inference and outages produce a safe fallback. **Current:** Real provider clients and deterministic fallback. Checked-in default Gemini model is retired. (PARTIALLY IMPLEMENTED). **Missing:** Run approved staging inference, quotas and safe fallback.
- **Related modules / dependencies:** AI workforce; Provider credentials, availability and models. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Configured provider returns attributable inference and outages produce a safe fallback; src/lib/ai/provider.ts plus guarded test coverage. **Recommendation:** Essential 1.0 (audit priority P1).

### Knowledge files, retrieval and embeddings (`rag`)

- **Purpose, user and experience:** owner, customer and service staff uses configured assistant with visible control and human override to tenant upload becomes searchable and can be removed without exposing other orgs.
- **Intended behavior:** Tenant upload becomes searchable and can be removed without exposing other orgs. **Current:** Ingest/retrieve/knowledge handlers and DB schemas present, mobile uses narrow support (PARTIALLY IMPLEMENTED). **Missing:** Validate supported files, isolation, provider deletion and embedding lifecycle.
- **Related modules / dependencies:** AI workforce; Storage/Postgres, embedding provider. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Tenant upload becomes searchable and can be removed without exposing other orgs; Knowledge routes and migration sources. **Recommendation:** Essential 1.0 (audit priority P1).

### AI tools for booking, orders and handoff (`ai-actions`)

- **Purpose, user and experience:** owner, customer and service staff uses configured assistant with visible control and human override to allowed tools reliably affect only authorized rows with durable audit evidence.
- **Intended behavior:** Allowed tools reliably affect only authorized rows with durable audit evidence. **Current:** Tool metadata, executor and business operations implement actions with mixed persistence and auth boundaries (PARTIALLY IMPLEMENTED). **Missing:** Bound tool permissions and require evidence for consequential actions.
- **Related modules / dependencies:** AI workforce; CRM/bookings/orders and provider. **Feasibility:** Feasible with authorized cost-bounded model access. **Value / complexity:** Core customer value / High.
- **Verification / priority:** Allowed tools reliably affect only authorized rows with durable audit evidence; ToolExecutor, AI prompts and orchestration. **Recommendation:** Essential 1.0 (audit priority P0).

### Workflow sandbox and voice simulation (`ai-playground`)

- **Purpose, user and experience:** owner, customer and service staff uses configured assistant with visible control and human override to sandbox does not produce unintended customer actions and labels simulated results.
- **Intended behavior:** Sandbox does not produce unintended customer actions and labels simulated results. **Current:** Simulation UI and handlers execute scripted or provider-backed modes depending on configuration (IMPLEMENTED UNVERIFIED). **Missing:** Validate provider failure handling and clearly communicate simulation.
- **Related modules / dependencies:** AI workforce; Provider and tenant settings. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / High.
- **Verification / priority:** Sandbox does not produce unintended customer actions and labels simulated results; AI sandbox and voice simulate routes. **Recommendation:** Optional enhancement (audit priority P2).

### Agent roster, activation and configuration (`ai-fleet`)

- **Purpose, user and experience:** owner, customer and service staff uses configured assistant with visible control and human override to changes reflect authoritative agents and impact supported routing.
- **Intended behavior:** Changes reflect authoritative agents and impact supported routing. **Current:** Web agent settings and backend orchestration. Mobile can show fabricated active agents. (PARTIALLY IMPLEMENTED). **Missing:** Bind activation to runtime behavior and remove synthetic defaults.
- **Related modules / dependencies:** AI workforce; Agents and workflow schema. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Changes reflect authoritative agents and impact supported routing; AgentsSection, AgentRepositoryImpl.kt and workflow engine. **Recommendation:** Future candidate (audit priority P1).

## Automation and operations

### Orders, fulfillment and inventory lookup (`orders`)

- **Purpose, user and experience:** owner and operations staff uses observable tasks, automation runs and business metrics to create and transition an order under tenant rules with accurate state.
- **Intended behavior:** Create and transition an order under tenant rules with accurate state. **Current:** Order endpoint and AI tools exist, inventory/payment semantics incomplete (PARTIALLY IMPLEMENTED). **Missing:** Validate lifecycle and clear unavailable inventory responses.
- **Related modules / dependencies:** Automation and operations; Orders/products schema. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Create and transition an order under tenant rules with accurate state; Orders route and AI tools. **Recommendation:** Future candidate (audit priority P1).

### Business analytics and telemetry consent (`analytics`)

- **Purpose, user and experience:** owner and operations staff uses observable tasks, automation runs and business metrics to charts match fixture records and denied consent prevents optional collection.
- **Intended behavior:** Charts match fixture records and denied consent prevents optional collection. **Current:** Summary dataset and client services exist, global telemetry consent scope is incomplete (PARTIALLY IMPLEMENTED). **Missing:** Prove metric definitions and gate optional telemetry.
- **Related modules / dependencies:** Automation and operations; DB and permitted analytics settings. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Charts match fixture records and denied consent prevents optional collection; Analytics handlers and src/app/layout.tsx. **Recommendation:** Important 1.0 (audit priority P2).

### Create, enable and execute automation (`workflows`)

- **Purpose, user and experience:** owner and operations staff uses observable tasks, automation runs and business metrics to eligible actions follow correct active version exactly once.
- **Intended behavior:** Eligible actions follow correct active version exactly once. **Current:** Web and mobile editors, runtime resolver/jobs and edit-version migration exist (PARTIALLY IMPLEMENTED). **Missing:** Verify triggers, effects, version conflicts and idempotency.
- **Related modules / dependencies:** Automation and operations; Jobs, migrations and time source. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Eligible actions follow correct active version exactly once; Workflow and job services. **Recommendation:** Important 1.0 (audit priority P1).

### Leased jobs, retry, and background delivery (`scheduler`)

- **Purpose, user and experience:** owner and operations staff uses observable tasks, automation runs and business metrics to retries and overlapping runs cannot execute cross-tenant or repeated effects.
- **Intended behavior:** Retries and overlapping runs cannot execute cross-tenant or repeated effects. **Current:** Cron and processors exist, tenant manual run is global and concurrent safety requires proof (BROKEN). **Missing:** Separate tenant/global runners and atomic leasing, centralize scheduler.
- **Related modules / dependencies:** Automation and operations; Vercel/GitHub/Supabase, provider endpoints. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Operational reliability / Medium.
- **Verification / priority:** Retries and overlapping runs cannot execute cross-tenant or repeated effects; Jobs/run handler, batch processor and SQL. **Recommendation:** Important 1.0 (audit priority P0).

### Square/Clover production connection (`pos`)

- **Purpose, user and experience:** owner and operations staff uses observable tasks, automation runs and business metrics to unsupported connectors are labeled accurately and only live wiring is offered.
- **Intended behavior:** Unsupported connectors are labeled accurately and only live wiring is offered. **Current:** Marketing describes both, with sandbox/planned app evidence and no active provider adapter (NOT IMPLEMENTED). **Missing:** Correct claims and prioritize by target customer evidence.
- **Related modules / dependencies:** Automation and operations; Square/Clover partner integration if selected. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Unsupported connectors are labeled accurately and only live wiring is offered; Pricing, features, integrations pages and source inventory. **Recommendation:** Future candidate (audit priority P3).

### Business operations overview and recovery actions (`business-os`)

- **Purpose, user and experience:** owner and operations staff uses observable tasks, automation runs and business metrics to operators can follow each summary into a working, authorized action.
- **Intended behavior:** Operators can follow each summary into a working, authorized action. **Current:** The web console groups session, bookings, recovery and AI panels across shared services (PARTIALLY IMPLEMENTED). **Missing:** Verify operations reflect actual persisted outcomes and source availability.
- **Related modules / dependencies:** Automation and operations; Workspace modules. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / Medium.
- **Verification / priority:** Operators can follow each summary into a working, authorized action; BusinessOSSection and DashboardLayout. **Recommendation:** Future candidate (audit priority P2).

## Commercial

### Public payment link and booking deposit (`booking-payments`)

- **Purpose, user and experience:** owner and billing administrator uses plan and usage views with honest payment status to booking/order remains pending until valid provider event.
- **Intended behavior:** Booking/order remains pending until valid provider event. **Current:** Provider checkout exists but public confirmation can set paid without verified settlement (BROKEN). **Missing:** Provider-backed idempotent settlement for bookings and orders.
- **Related modules / dependencies:** Commercial; Polar test mode and webhook. **Feasibility:** Feasible with isolated provider sandbox and merchant policy. **Value / complexity:** Potentially material; scope dependent / High.
- **Verification / priority:** Booking/order remains pending until valid provider event; Payment route and bookingPaymentService. **Recommendation:** Owner decision (audit priority P0).

### Subscription checkout, portal and Polar normalization (`subscriptions`)

- **Purpose, user and experience:** owner and billing administrator uses plan and usage views with honest payment status to provider events consistently reconcile plan, billing and entitlements.
- **Intended behavior:** Provider events consistently reconcile plan, billing and entitlements. **Current:** Polar methods and webhook plus fixture coverage. Provider setup and mapping unverified. (PARTIALLY IMPLEMENTED). **Missing:** Run staging checkout, cancel, reactivation, duplicate events and metering reconciliation.
- **Related modules / dependencies:** Commercial; Polar products, webhook and migrations. **Feasibility:** Feasible with isolated provider sandbox and merchant policy. **Value / complexity:** Core customer value / High.
- **Verification / priority:** Provider events consistently reconcile plan, billing and entitlements; Billing routes and webhook code. **Recommendation:** Essential 1.0 (audit priority P1).

### Usage and plan limit enforcement (`usage-quotas`)

- **Purpose, user and experience:** owner and billing administrator uses plan and usage views with honest payment status to parallel requests cannot exceed configured allowances silently.
- **Intended behavior:** Parallel requests cannot exceed configured allowances silently. **Current:** Usage summary and services exist, consistency across paths requires proof (PARTIALLY IMPLEMENTED). **Missing:** Define atomic idempotent meters, plan-window and retry rules.
- **Related modules / dependencies:** Commercial; Plan mapping and Postgres. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Parallel requests cannot exceed configured allowances silently; src/lib/usage/usageService.ts. **Recommendation:** Essential 1.0 (audit priority P1).

## Mobile

### Mobile login, renewal and account switching (`mobile-session`)

- **Purpose, user and experience:** on-the-go staff or owner uses secure, workspace-scoped fast operator actions to failures stay signed out, expiry reauths, account switching clears prior data.
- **Intended behavior:** Failures stay signed out, expiry reauths, account switching clears prior data. **Current:** Kotlin login can grant local phantom session and remember prior VMs across auth transitions (BROKEN). **Missing:** Use server-verifiable sessions, reset account state and isolate cached records.
- **Related modules / dependencies:** Mobile; Supabase auth and secure store. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Core customer value / Medium.
- **Verification / priority:** Failures stay signed out, expiry reauths, account switching clears prior data; AuthRepositoryImpl.kt and App.kt. **Recommendation:** Essential 1.0 (audit priority P0).

### Offline cache and reconciled optimistic writes (`mobile-offline`)

- **Purpose, user and experience:** on-the-go staff or owner uses secure, workspace-scoped fast operator actions to offline state survives restart and reconciles or shows rejection.
- **Intended behavior:** Offline state survives restart and reconciles or shows rejection. **Current:** SQLDelight and fallback/cached domain data exist. Error paths can present false save. (PARTIALLY IMPLEMENTED). **Missing:** Add durable queue with pending/rejected UX and user-scoped caches.
- **Related modules / dependencies:** Mobile; Native persistence and reconciliation protocol. **Feasibility:** Feasible in the existing stack; hosted proof still governs release. **Value / complexity:** Supporting or segment-specific / High.
- **Verification / priority:** Offline state survives restart and reconciles or shows rejection; CalendarRepositoryImpl.kt and SQLDelight schema. **Recommendation:** Optional enhancement (audit priority P1).

### Installable and signed Android release (`android-release`)

- **Purpose, user and experience:** on-the-go staff or owner uses secure, workspace-scoped fast operator actions to commit-stamped signed Android release passes real-device smoke.
- **Intended behavior:** Commit-stamped signed Android release passes real-device smoke. **Current:** KMP Android target and debug artifacts exist. Current signed release and device verification are unavailable. (BLOCKED). **Missing:** Build from fresh checkout, verify install and instrumentation tests, release signing.
- **Related modules / dependencies:** Mobile; SDK, signed credentials and device. **Feasibility:** Feasible with signed device and distribution access. **Value / complexity:** Potentially material; scope dependent / High.
- **Verification / priority:** Commit-stamped signed Android release passes real-device smoke; Mobile build report and APK provenance. **Recommendation:** Owner decision (audit priority P2).

### Buildable and distributable iOS release (`ios-release`)

- **Purpose, user and experience:** on-the-go staff or owner uses secure, workspace-scoped fast operator actions to iOS build, install and authenticated smoke tested on supported hardware.
- **Intended behavior:** iOS build, install and authenticated smoke tested on supported hardware. **Current:** Swift wrapper, Xcode project and Kotlin targets exist. Windows cannot validate Xcode build and signing. (BLOCKED). **Missing:** Use macOS CI, device signing and TestFlight checks.
- **Related modules / dependencies:** Mobile; Xcode, Apple account and signing. **Feasibility:** Feasible with signed device and distribution access. **Value / complexity:** Potentially material; scope dependent / High.
- **Verification / priority:** iOS build, install and authenticated smoke tested on supported hardware; Mobile audit and platform config. **Recommendation:** Owner decision (audit priority P2).

## Proposed product capabilities outside the 60 audited workflow labels

These are explicit sub-capabilities or potential new scope. They **do not add to or alter** the 60-workflow denominator. Owner decides whether they belong in 1.0. Their current state is inherited from related workflows, never marked complete independently.

| Feature | Purpose, user and intended UX | Current / gap | Related modules | Dependency / proof | Feasibility, value, complexity | Proposed priority |
|---|---|---|---|---|---|---|
| Service catalogue and duration | Owner defines bookable services, duration, price and eligibility; customer sees only active bookable services | No independently closed end-to-end catalogue workflow | service and staff configuration, booking | Local DB and hosted booking | Existing architecture; High; Medium | Essential 1.0 |
| Appointment change and cancellation | Customer or staff changes/cancels within policy; slot releases, downstream calendar and messages reconcile | Booking create path exists; full lifecycle not independently verified | calendar, communication, CRM | Local conflict test plus hosted calendar/notification | Existing architecture; High; High | Important 1.0 |
| Business hours and staff availability | Owner sets hours and exceptions; customer sees only valid local-time slots | Local slot rules exist; owner-managed exception journey unverified | workspace settings, booking | DST, overlap and hosted readback | Existing architecture; High; Medium | Essential 1.0 |
| Customer booking confirmation and reminder | Customer receives truthful confirmation and later reminder with delivery and retry state | Local queue and provider fixture work; hosted delivery open | communication, scheduler | Hosted provider receipt and queue reconciliation | Existing architecture; High; High | Essential 1.0 |
| Message delivery and sync history | Staff sees sent, failed, retried and provider IDs without duplicate threads | Email fixture receipt exists; cross-channel hosted sync unverified | inbox, channels, scheduler | Hosted receive/send/retry/order proof | Existing architecture; High; High | Essential 1.0 |
| Staff assignment and intervention | Owner assigns a conversation; AI pauses while staff controls it; takeover is audited | Local guest handoff exists; live staff path open | inbox, AI, roles | Multi-user hosted handoff and role tests | Existing architecture; High; Medium | Essential 1.0 |
| Customer notes and activity timeline | Staff records notes and sees consented messages, bookings and deal changes in one tenant record | Partial CRM and channel records; unified journey unverified | CRM, inbox, scheduling | Hosted tenant-scoped read/write and retention | Existing architecture; Medium; Medium | Important 1.0 |
| Customer segmentation | Owner filters opted-in customers by visit or pipeline state for follow-up | No separately verified whole workflow | CRM, consent, automation | Consent and cross-tenant tests | Existing architecture; Medium; Medium | Optional enhancement |
| Marketing consent and suppression | Customer consent is channel-specific; withdrawal blocks future promotional dispatch | Local win-back fixture checks latest channel consent; complete lifecycle open | CRM, sequences, post-visit | Capture, withdrawal, queued-job cancellation and hosted delivery | Existing architecture; High; High | Essential 1.0 |
| Automation run history and recovery | Owner sees each run outcome and can safely retry eligible failures | Lease and retry local tests exist; hosted dispatch open | workflow editor, scheduler | Hosted lease, retry, idempotency and visibility | Existing architecture; High; High | Essential 1.0 |
| Business support and incident tools | Authorized operator diagnoses tenant incidents with bounded, audited access | Role-gated audit read exists; mutation coverage incomplete | admin, audit, operations | Hosted access controls and incident drill | Existing architecture; Medium; Medium | Important 1.0 |
| Billing history and invoice access | Owner sees authoritative provider receipts, invoices and plan dates in workspace | Signed order fixtures bind workspace; sandbox settlement and hosted invoices open | subscriptions, Polar | Provider-backed invoice and ownership proof | Existing architecture; High; Medium | Important 1.0 |
| Upgrade, downgrade and cancellation | Owner can change or end plan; entitlement timing and quota changes are predictable | Local lifecycle event handling exists; provider end-to-end open | plans, usage | Sandbox event-order and effective-date tests | Existing architecture; High; High | Essential 1.0 |
| Platform health and incident response | Operator sees failed webhook/jobs and has recovery runbooks and alerts | Partial instrumentation; production gate open | admin, scheduler, logs | Staging failure drill and alert delivery | Existing architecture; High; Medium | Important 1.0 |
| Push notification delivery | Mobile staff gets actionable assigned-chat or booking alert with safe deep link | Registration path exists; delivery lifecycle unverified | mobile, notifications | Real device permission, delivery, logout, tenant switch | Existing architecture; Medium; High | Owner decision |
| Signed mobile distribution | Owner/staff installs a supported release build with secure session | Android debug compiled; signing and iOS remain blocked | Android, iOS | Signed physical-device release and store checks | Existing architecture; High; High | Owner decision |
| Customer deposit/refund lifecycle | Business collects, settles, refunds and reconciles customer deposits under its own merchant identity | Creation disabled; read-only historical status | booking-payments, booking | Approved tenant merchant sandbox, settlement/refund/webhook | Existing architecture; Segment dependent; High | Owner decision |

## Interpretation

“Essential” is the proposed minimum coherent product, contingent on the scope decisions in [08](08-OWNER-DECISIONS.md). Some audited names are broader than their present acceptance test; a verified narrow public route does not imply a working owner-to-customer business journey. [The status ledger](07-PRODUCT-COMPLETION-STATUS.md) gives each original workflow's closure reason. [The capability matrix](03-PRODUCT-CAPABILITY-MATRIX.md) groups them by customer outcome.
