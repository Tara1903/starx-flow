# Decision Log & M02 Owner Decisions Required

## Architectural Decisions Adopted (Low-Risk Defaults)
- **ADR-601 (Shared App Router Shell):** Create `src/app/dashboard/layout.tsx` wrapping `/dashboard`, `/dashboard/autopilot`, `/dashboard/workforce`, `/dashboard/connect`, `/dashboard/settings` — preserving all existing URLs and `?section=` links while keeping `/command/**` & `/admin/**` strictly separate.
- **ADR-602 (Zero-Migration First):** Deliver Phase 6 MVP with **0 new database migrations**, reusing Phase 5.1 atomic RPCs and existing tables (`workspace_insights`, `autopilot_notifications`, `onboarding_progress`, etc.).
- **ADR-603 (Single Assistant Engine):** Reuse `AutopilotAssistant.tsx` + `/api/autopilot/chat` as the sole customer AI assistant; never introduce a second execution engine.
- **ADR-604 (Zero Direct Client Writes):** Complete Phase 5.1's cleanup by migrating all 11 remaining `supabase.from` mutations in `onboardingStore.ts` (7), `authStore.ts` (3), and `agentStore.ts` (1) behind authenticated server APIs, and removing unscoped `public:execution_logs` Realtime.
- **ADR-605 (Preserve Phase 5.1 Baseline):** Keep `hnd1`, `ap-northeast-1`, `1m` gated `pg_cron`, `SCHEDULER_RETENTION_ENABLED=false`, and `npm run test:schema`.

## Explicit M02 Owner Decisions Required Before M03
1. **D-601 — Operational Dashboard Typography & Font Loading:**
   - *(Recommended)* **Option A:** Scope editorial marketing fonts (`Cormorant`, `Playfair`, `Instrument_Serif`, `Barlow`, `Inter_Tight`) to public marketing layout and standardize `/dashboard/**` on **`Geist` + `Geist_Mono`** (matching StarX Command 2.0, cutting ~6 unnecessary font downloads from operational routes!).
   - **Option B:** Keep `Plus_Jakarta_Sans` / `Inter` + `Geist_Mono` on `/dashboard/**` (minimal churn, minor visual split from Command).
2. **D-602 — Consolidating `BusinessOSSection.tsx` (`?section=os`, 1,031 LOC) with `/dashboard/autopilot`:**
   - *(Recommended)* **Option A:** Merge goals/operating loop views into `/dashboard/autopilot?tab=objectives` and redirect `?section=os` there (eliminates duplicate "OS" concepts).
   - **Option B:** Keep both as distinct sidebar entries.
3. **D-603 — `VoiceSection.tsx` (Simulated Calls/Audio Only):**
   - *(Recommended)* **Option A:** Remove from primary sidebar nav, keep route accessible with prominent **`Preview / Simulation`** banner (avoids claiming live telephony).
   - **Option B:** Hide completely behind a feature flag until live telephony ships.
4. **D-604 — Unifying `AI Workforce` (`section=agents`) & `Workforce V1` (`/dashboard/workforce`):**
   - *(Recommended)* **Option A:** Make `/dashboard/workforce` the single canonical Workforce entry (embedding `AgentsSection` cleanly as a tab inside the shared shell) and redirect `?section=agents` there while preserving all grandfathered agents & limits.
   - **Option B:** Keep both separate links.
5. **D-605 — Phase 5.1 Observation Gate Timing & Branch Strategy:**
   - Confirm Phase 6 M03 work begins **only after** reviewing the Phase 5.1 24h quiet observation snapshot (`>= 2026-12-24 17:45:32 IST`), and confirm whether to develop on a new local branch `feat/phase-6-customer-experience` (branched from `47c01f5` / `0058e54`).
6. **D-606 — Stale Checkpoint Cleanup & Optional `/command/autopilot` Double Mount:**
   - Authorize correcting the stale `.state` strings on `phase51ResourceEfficiencyCheckpoint` and `starxAgenticWorkforceV1Checkpoint` in `execution-state.json` AND removing the duplicate `<AutopilotAssistant>` mount in `src/app/command/autopilot/page.tsx`? (Out of customer scope otherwise.)
