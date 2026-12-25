# Test Strategy — Phase 6 (Local Isolated First, Hosted After M27)

## 1. Mandatory Existing CI Gates (Preserve 100%)
- `npm run scan:secrets`
- `npm run lint` (`tsc --noEmit` + expanded `scripts/audit-design-consistency.ts`)
- `npm run test:schema` (expand `canonical-schema.json` if any new tables/RPCs are ever queried; keep zero fixture drift!)
- `npm run test:security` (40+ RBAC/isolation/SSRF/secret scrubbing checks)
- `npm run test:integrity` (10+ idempotency/empty-state checks)
- `npm run test:seo` & `npm run test:seo:build` (28+ checks, public site untouched)
- `npm run build` (`317+` pages)
- All 42+ steps in `.github/workflows/check.yml` (`test-phase51-resource-efficiency.ts`, `test-connect-v1.ts`, `test-autopilot-v1.ts`, `test-workforce-v1.ts`, `test-billing-entitlements.ts`, `test-creem-webhooks-and-lifecycle.ts`, `test-sxie-api-contracts.ts`, etc.).

## 2. New Phase 6 Test Suites (M03–M25)
1. **Workspace Context & Zero-Reload Switch (`tests/test-phase6-workspace-context.ts`):**
   - Switching Org A → Org B aborts stale requests, increments `workspaceGeneration`, resets all 10 tenant stores, swaps Realtime channel, refreshes entitlements once, zero cross-org leak.
2. **Overview BFF & Notification API (`tests/test-phase6-overview-notifications.ts`):**
   - Real DB counts vs `unavailable` error flag (never fabricates `0`); notification deduplication, mark read, role scoping, cross-org 403/404.
3. **Server-Only Mutations (`tests/test-phase6-server-mutations.ts`):**
   - Static check: zero `supabase.from(...).insert/update/delete/upsert` in `src/store/` and zero unscoped `supabase.channel('public:...')`.
   - Runtime tests for `/api/onboarding` actions and `DELETE /api/agents/[id]/memories`.
4. **Assistant Scoped Context (`tests/test-phase6-assistant-context.ts`):**
   - Spoofed cross-org `selectedEntityId` rejected; proposal vs approval vs completed vs failed cards distinguishable; forbids Class D/platform data.
5. **Cross-Module Workflows & 5 Business Scenarios (M13 & M25 — Playwright + Local Fixture):**
   - Dental Clinic, Fabrication, Coaching, Restaurant, Service Business E2E.
   - All 8 cross-module flows (Conv→Lead, Lead→Appt, Appt→Task, Customer→Order, Handoff, AI Proposal→Approved Action, Failed Action→Recovery, Consent Change→Stop Sequence).
6. **Authenticated Responsive & A11y Pass (M23 — Playwright):**
   - `1440×900`, `1280×720`, `768×1024`, `390×844`, `360×740` in both **Dark** and **Light** modes.
   - Keyboard-only traversal (`Tab`, `Shift+Tab`, `Escape`, `⌘K`, arrows), focus trap on `GlassModal` & `GlassSheet`, `aria-describedby` on `GlassTooltip`.
   - Screenshots captured strictly on **authenticated populated states** (plus explicit empty & error states — never login screen alone!).

## 3. Production Data Ban
Zero production credentials, customer records, or real payments in local tests or published evidence. Hosted verification executes strictly after M27 owner approval.
