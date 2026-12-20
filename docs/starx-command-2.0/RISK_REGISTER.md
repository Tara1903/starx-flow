# StarX Command 2.0 — Risk Register & Threat Model (Definitive Revision)

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
Preserves **all 24 Phase 0 risks (`RSK-01`–`RSK-24`)** verbatim and adds **9 newly discovered / expanded-vision risks (`RSK-25`–`RSK-33`)**.

| ID | Risk / Threat | Sev | Evidence | Mitigation |
|---|---|---|---|---|
| `RSK-01` | `super_admin` locked out on `/api/admin/commercial` & `/api/admin/integrations/health` | **Critical** | `platformAdmin.ts:30` vs `test-super-admin.ts:82` | P1: Update `platformAdmin.ts` + `verifyCommandPermission` |
| `RSK-02` | Sales Ops `founder_approver` implicit elevation & self-promotion | **Critical** | `capabilityProfile.ts:278`, `salesApiService.ts:1724,1811` | P1: Explicit DB grants, block self-grant, verify org membership |
| `RSK-03` | Unauthorized platform access / broken context switching | **Critical** | No `proxy.ts`, client-only `/admin`, unsigned `starx-workspace` | P1: `src/proxy.ts` + RSC gate + signed `HttpOnly` `starx-command-ctx` |
| `RSK-04` | Cross-tenant data leakage via console or support access | **Critical** | Hardcoded `ADMIN_SUPPORT_ORG_ID` | TTL `support_access_grants` + metadata/private split + Category A RLS |
| `RSK-05` | Credential exposure / failed rotation outage | **Critical** | Immutable Vercel env vars | P5: AES-256-GCM vault (`enc:v1:...`), bounded probe, `grace` rollback, root secrets in Vercel/GitHub |
| `RSK-06` | Recurring add-on webhook failure & duplicate grants | **Critical** | `creemWebhookHandler.ts:330`, missing unique index | P4: Fix handler, partial unique indexes, 12m expiry, amount check, error checks |
| `RSK-07` | Refund/dispute leaves paid entitlements active | **High** | `creemWebhookHandler.ts:290-309` | P4: Atomic reversal on confirmed refund/dispute |
| `RSK-08` | `$99`-to-`$19` / `single_platform` omission regressions | **High** | `creemClient:329`, `admin/clients:5`, `set_manual_workspace_billing`, 4 UI views, `test-billing-entitlements` | P4: Single catalog source + impact preview alert + update RPC/UI/tests |
| `RSK-09` | Quota bypass under concurrency & flat-vs-cost credit mismatch | **High** | `plans.ts` vs `20261219020000`, in-memory `rateLimiter.ts` | Keep flat 1-credit charging policy; fix `entitlements/route.ts` `billingOrgId`; wire `distributed_rate_limit_buckets` |
| `RSK-10` | Sales OAuth `jti` replay, hardcoded fallback secrets, CSRF bypass | **High** | `oauthServer.ts:33,157`, `salesApiService:215`, `capabilityProfile:624` | P1: Fail-closed secrets, DB `jti` consume, fail-closed `Origin`/`Referer` |
| `RSK-11` | CSV formula injection, raw `err.message`, prod `window` store leaks | **Medium** | `AdminClientsView:166`, `AdminLeadsView:103`, `demo-requests:72`, `adminStore:749` | Shared safe CSV serializer, `sanitizeClientError`, guard `window.__starx_*` |
| `RSK-12` | Unbounded `workflows`/`conversations` scans / N+1 | **Medium** | `admin/clients/route.ts:115,129` | Cursor pagination + indexed SQL RPCs |
| `RSK-13` | Prompt injection via operational records / AI outputs | **High** | Untrusted msgs/docs/incidents/webhooks | Delimited data framing; zero HTML injection; deterministic auth independent of AI |
| `RSK-14` | `AIProvider` non-OK `429`/`5xx` cooldown blind spot & `image_url` on Lightning | **Medium** | `provider.ts:747,807` | P5: Record errors to circuit/cooldown; strip `image_url` if `imageInput: false` |
| `RSK-15` | `audit_logs` member INSERT policy + `DashboardSidebar` audit spam | **High** | `20261126110000:512`, `DashboardSidebar:44` | Immutable `platform_audit_logs`; audit client INSERT callers; gate sidebar fetch |
| `RSK-16` | Local (`97`) vs hosted (`57`) migration ledger mismatch | **High** | `PRODUCTION_VERIFICATION_REPORT.md:41` | Forward-only `> 20261219100000`; never edit/replay old mismatched IDs |
| `RSK-17` | Stale billing/flag/config caches after urgent change | **Medium** | `creemClient` 10m cache, `healthService` 30s | Explicit invalidation + version bump checks; kill switches read DB directly |
| `RSK-18` | Hardcoded live Creem IDs in add-ons test mode | **Medium** | `addons/checkout/route.ts:84-105` | Mode-scoped product ID lookup; reject live IDs in test mode |
| `RSK-19` | Supabase Pro+ HIBP declined (`₹0` owner decision) | **Low–Med** | Owner decision | Keep strong password, passkey, 8-char OTP, distributed rate limit; never claim HIBP parity |
| `RSK-20` | Deprecated Edge Functions (`ai-processor`, `process-queue`, `stripe-webhook`) | **Low–Med** | Graph `v18.0`, Gemini `3.8-flash` | Show `deprecated_ungoverned` status; never reactivate silently |
| `RSK-21` | `$0.00 USD` invoice UI bug & `"10 vs 5 workspaces"` copy | **Medium** | `BillingMarketplacePanel:551`, `20261207201000:54` | P4: Fix UI field & forward migration copy fix |
| `RSK-22` | Uninstrumented metrics displayed as `0` | **Medium** | Prompt rule | Nullable RPC + `Unavailable` UI state |
| `RSK-23` | Process-local serverless memory in `ModelGateway.circuits` / `tracer` / SXIE | **Medium** | `modelGateway.ts`, `tracer.ts`, `PlanningEngine` | Label explicitly as `instance-local`; persist critical state/approvals in DB |
| `RSK-24` | CSP `'unsafe-eval' 'unsafe-inline'` in `vercel.json` | **Low–Med** | `vercel.json:42` | Review in P11 without breaking Next.js/Three.js public site |
| `RSK-25` | **NEW — Overly permissive `f100_campaigns_read` RLS (`USING (true)`)** | **High** | `20261207100000:506` | P1: Restrict SELECT to internal sales workspace / platform roles so customers cannot read unpublished campaigns |
| `RSK-26` | **NEW — Website CMS breaking 3D WebGL / `feat/external-site-redesign` or XSS** | **High** | Div 04 new scope | Typed slot overlay CMS only (zero HTML/JS, compile-time TSX fallback, WebGL untouched) |
| `RSK-27` | **NEW — Executive AI self-approval or unauthorized Class C/D execution** | **Critical** | Div 12 new scope | `requested_by_actor_type='ai_executive'`, human-only reviewer check, sealed AES-256-GCM snapshot, Class D banned from AI tools |
| `RSK-28` | **NEW — Executive AI leaking private tenant records or inflating customer billing** | **High** | Div 12 new scope | Least-privilege redacted read adapters; dedicated internal telemetry lane (never debits customer credits) |
| `RSK-29` | **NEW — Unverified `ModelGateway.stream()` labeled as real incremental SSE** | **Medium** | `modelGateway.ts:258` (48-char buffered slices) | P5: Implement real SSE passthrough or label runtime honestly vs verified direct provider SSE |
| `RSK-30` | **NEW — Metricool assumed integrated when 0 repo refs exist** | **Low** | Phase 0 grep: `0` hits | Mark explicitly `not_integrated` in Div 07 until API/creds separately authorized |
| `RSK-31` | **NEW — Missing `developer_api_keys` table exposes plaintext or breaks quota** | **Medium** | `plans.ts` `api_keys` (`used: null`) | P6: SHA-256 hash + prefix only, show plaintext once, instant revoke, atomic quota check |
| `RSK-32` | **NEW — `Geist` sans font missing in `layout.tsx` (`Inter_Tight` + `Geist_Mono` active)** | **Low** | `src/app/layout.tsx:2` | Founder sign-off in `ADR-003` before adding another Google Font bundle |
| `RSK-33` | **NEW — Marketing claims contradicting Launch Status (`llms.txt` / SEO CMS edits)** | **Medium** | Div 04 SEO/LLMO | Automated truthfulness validator blocking unverified compliance/Meta/trial/workspace claims |
