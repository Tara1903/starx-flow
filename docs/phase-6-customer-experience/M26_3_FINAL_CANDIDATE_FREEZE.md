# Phase 6 Final Candidate Freeze & Handoff Record (Stopped at M27)

- **Freeze Status:** **`PHASE_6_FINAL_CANDIDATE_FROZEN_AT_M27`**
- **Date:** `2026-12-25`
- **Accepted Runtime Candidate SHA (FROZEN — DO NOT MODIFY):** **`a4b682f82dda8c6106a9769fae0c370847302c81`** (`a4b682f`)
- **Branch:** `feat/phase-6-customer-experience` (local only)
- **Local Acceptance Score:** **`9.5 / 10`** (honest; below `9.7` until Phase 5.2.1 & M28 hosted checks close)
- **Protected Checkpoint Chain:** `463798e` → `813eb86` → `b543979` → `e82f9e6` → `f217fc0` → **`a4b682f`** *(followed only by this docs-only freeze commit — zero runtime/test changes after `a4b682f`)*
- **Live Production Baseline (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, Tokyo `hnd1`, Supabase ledger `80`)
- **Codex Phase 5.2.1 Worktree (UNTOUCHED):** `C:\Web Apps\starx-flow-phase52` (`feat/phase-5.2-deep-resource-optimization`)
- **Additional Expenditure:** `₹0` | **Production Mutations / Deploys / Merges / Pushes / Migrations:** **`0`**
- **Preserved Handoff Doc:** [`PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md`](./PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md)
- **M27 Approval Package:** [`M27_OWNER_APPROVAL_PACKAGE.md`](./M27_OWNER_APPROVAL_PACKAGE.md)

## 1. Environment Safety Lock (D-603)
- **`NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` must remain UNSET or `false`** in Production and candidate deployments.
- Keep `SCHEDULER_RETENTION_ENABLED=false` unless separately authorized.
- Keep `vercel.json` `"regions": ["hnd1"]` and `"git": { "deploymentEnabled": { "main": false } }`.

## 2. Five Remaining Visible Small Mobile Touch Targets (`390×844`, WCAG 2.2 SC 2.5.8 Analysis)
Source evidence: [`evidence/m26.3/m263-verification-report.json`](./evidence/m26.3/m263-verification-report.json) (`mobileTargets.businessOs390.below24`).

| # | Control | Rendered Size | Source File | SC 2.5.8 Exception Justified? | Notes / Future Polish |
|---|---|---|---|---|---|
| — | `Skip to main content` *(excluded from 5 visible)* | `1×1 px` | `src/components/ClientShell.tsx:123` | **Yes** (`sr-only` skip link expands on focus) | Standard accessible skip link |
| 1 | `Open Autopilot objectives & recovery` | `246×16 px` | `src/screens/dashboard/OverviewSection.tsx:174-181` | **No** (standalone `<Link>`, not inline in prose) | Bump to `min-h-[24px] py-1` (prefer `36–44px` on mobile) in post-M28 polish |
| 2 | `Review queue` | `80×16 px` | `src/screens/dashboard/OverviewSection.tsx:222-227` | **No** (standalone flex `<Link>` in alert banner) | Add `inline-flex items-center min-h-[24px] py-1` |
| 3 | `Open CRM Hub` | `79×17 px` | `src/components/dashboard/QuickActions.tsx:166-175` | **No** (standalone `<button>` opposite `<h2>`) | Add `inline-flex items-center min-h-[24px] py-1` |
| 4 | `WhatsApp` | `71×23 px` | Overview/Activity channel control (`1px` under `24px`) | **Unverified / No** (`Inline` does not apply; `Spacing` exception only holds if no overlapping `24px`-diameter target circle exists) | Bump to `min-h-[24px]` post-freeze |
| 5 | `Search AI turns, tools, models, or channels` (`INPUT`) | `294×20 px` | `src/components/dashboard/ActivityFeed.tsx:226-232` | **Conditional (`Spacing`) / Prefer fix** (full-width `294px` input inside `py-2.5` padded container; check adjacent targets) | Increase input height (`min-h-[28px] py-1.5`) post-freeze |

*Note:* None of the 5 items are blockers to holding `a4b682f` frozen at M27, and no runtime edits were made during freeze.

## 3. Clarification of the `16` Browser `404` Console Messages & Fixture RPC `404` Limitations
Two distinct phenomena must **not** be conflated:

1. **Deliberate Server-Side Fixture RPC `404` (`tests/phase6-m261/fixture.mjs:883-885`):**
   - `get_organization_entitlements_snapshot` intentionally returns `HTTP 404 { code: 'PGRST202', message: 'not implemented in fixture' }` in the local PGlite HTTP fixture.
   - **Affected functionality / execution path:** Server-side `src/lib/entitlements/enforceEntitlement.ts:235`. Because the fixture returns `404`, M26.3 Playwright exercised the **legacy multi-table fallback path** (`subscriptions: 5`, `subscription_addons: 5`, `entitlement_overrides: 4`, `internal_business_entitlements: 4`) rather than the primary hosted atomic RPC path.
   - **Status:** **Fixture limitation for Playwright;** the real PostgreSQL atomic RPC IS verified in `tests/test-phase51-resource-efficiency.ts` (PGlite) and `npm run test:schema`, and remains scheduled for live hosted check in M28.
   - All other fixture RPCs (`sxie_booking_demand_series`, `get_usage_period_totals`, `get_billed_ai_period_totals`, `get_billed_ai_reservation_totals`, booking/AI billing RPCs) return `HTTP 200` in `fixture.mjs:886-922`.

2. **The `16` Browser-Side `Failed to load resource: 404 (Not Found)` Entries (`m263-verification-report.json:6`):**
   - **Honest attribution limit:** `tests/phase6-m263/verify.mjs` captured `msg.text()` only (without `response.url()`), and Chromium's `Failed to load resource: 404` message omits the URL. Checking `/favicon/i` against `msg.text()` therefore returned `faviconErrors: 0` even though `src/app/` has no `favicon.ico` and `public/` contains only `logo.svg`/`header-logo.svg`/`manifest.json`.
   - **Classification:** **Unattributed local-run 404 URLs** (strongly likely to include `/favicon.ico` across the 12 route navigations plus any un-mocked static/prefetch path, NOT server-side `get_organization_entitlements_snapshot`, which runs inside Node.js on the Next.js server). Must be confirmed with URL-level logging (`page.on('response', r => r.status() === 404 && ...)`) during M28 hosted smoke verification (or a dedicated future test-harness update) so no genuine `/api/*` or asset `404` is missed.
   - Separately, `21` `ws404Errors` (`ws://127.0.0.1:3252/realtime/v1/websocket`) are confirmed caused by `fixture.mjs:869` lacking a WebSocket upgrade handler (`0` non-404 JS console errors, `0` page errors).

## 4. Remaining Hosted, Realtime, Workspace Isolation & External-Provider Verification Requirements (M28+)
- **Hosted Production (`starx-flow.runs-on.dev`):** Verify promoted `dpl_...` identity, `bom1::hnd1` region header, `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` disabled (`POST /api/voice/simulate` → `403 FEATURE_DISABLED`), `SCHEDULER_RETENTION_ENABLED=false`, `0` idle scheduler receipts, and URL-logged `0` unexpected HTTP `404`/`5xx` across core routes.
- **Hosted Supabase Realtime (`wss://`):** Verify live `inbox_changes:${orgId}` (`conversations`, `organization_id=eq.${orgId}`) and `execution_logs:${userId}` (`user_id=eq.${userId}`) delivery, reconnect backoff recovery, duplicate prevention, workspace-switch teardown, sign-out teardown, and membership-revocation handling against live hosted Supabase Realtime.
- **Hosted Entitlements Primary RPC Path:** Confirm `public.get_organization_entitlements_snapshot` executes cleanly with zero `PGRST202` fallbacks and measure authenticated multi-query latency on `hnd1`.
- **Workspace Isolation Schema Follow-Up:** Review owner-approval proposal in [`PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md`](./PHASE_5_2_HANDOFF_AND_ISOLATION_PROPOSAL.md) for adding nullable `organization_id` to `connected_channels` and `execution_logs` (currently safe cross-user via `auth.uid() = user_id` RLS, but shared across a single user's multiple workspaces).
- **Physical Device & Accessibility QA:** Physical mobile Safari/iOS, VoiceOver/NVDA keyboard/focus sweep, and the 5 small mobile target adjustments above.
- **External Providers (unverified locally / `₹0` spend):** Meta App Review (WhatsApp/Instagram/Messenger), live Gemini/NVIDIA inference & failover, live Resend outbound/inbound webhooks, Creem billing/webhooks, Google/Outlook live calendar flows.
- **Pre-Public-Launch Security Gate:** Distributed edge/WAF rate limiting ahead of unrestricted public traffic.
- **Phase 5.2.1 Integration:** Await Codex's independent completion of `feat/phase-5.2-deep-resource-optimization` (`C:\Web Apps\starx-flow-phase52`) before scheduling M27 merge/release approval.
