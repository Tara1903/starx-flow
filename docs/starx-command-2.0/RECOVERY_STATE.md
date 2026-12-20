# StarX Command 2.0 — Recovery & Resume State

**Last Updated:** 2026-12-20  
**Zero Secrets Stored:** Contains no keys, tokens, passwords, or private credentials.

---

## 1. Current Snapshot
- **Current Phase:** `REVISED_PHASE_0_PLANNING_ONLY` — **STOPPED AT FOUNDER APPROVAL GATE**
- **Completed:** `P0-PLAN` (initial audit) + `P0-REV-12DIV` (definitive 12-division vision reconciliation, **22 docs**).
- **Pending:** `P1` through `P12` ([IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md)).
- **Repository:** `c:/Web Apps/starx-flow` (`Tara1903/starx-flow`)
- **Current Branch:** `feat/backend-final-completion` @ `1e2a686` (`origin/main` `f7a52a1`, local `main` `cfac205`)
- **Planned Branch (after approval):** `feat/starx-command-2.0` branched from `1e2a686`
- **Live Production:** `https://starx-flow.runs-on.dev/` (`dpl_nytxTj4nU6ZkxdVUknscojmNM9MV`, `f7a52a1`, `/api/health` `200 ok`, Node `24`, PQC ready)
- **Migrations:** `97` local SQL files / `57` hosted ledger entries (`iotuxpcqewdzvqzncpad`). **Zero Command 2.0 migrations created yet.**
- **Preserved Dirty Tree:** `.idea/`, `docs/audit/` (immutable `58cc08a`), `docs/development/COMMERCIAL-CHECKOUT-VERIFICATION.md`, `docs/final-completion-audit/`, `docs/investor-due-diligence/`, `docs/release/starx-flow-1.0/*`, `next-env.d.ts`.
- **Preserved Live Assets:** Owner org `215ae89e-80bc-40f8-89e4-5dfd1254ddbe` (Google/Outlook), reviewer org `16d2ff94-4ff4-4909-a93b-25ffcb12df29`, live Vercel `CREEM_API_KEY` / `NVIDIA_API_KEY` / `GEMINI_API_KEY`, paused customer outreach, flat 1-credit charging policy, **8-char OTP**, `₹0` extra spend.

## 2. Exact Phase 1 Starting Conditions & Resume Steps
1. Verify explicit founder approval of Revised Phase 0 plan AND founder choices on:
   - `ADR-003` (`Geist` sans added for `/command` vs reuse existing `Inter_Tight` `--font-sx-sans`).
   - `ADR-006` (AES-256-GCM DB vault for AI/email keys vs keeping all keys in Vercel env + API).
   - `ADR-012` (typed-slot overlay CMS protecting 3D WebGL).
   - `ADR-014` (`sxie_action_executions` reuse for Div 12 approvals).
   - Optional `marketing_content_items` table (`28` vs `27` new tables).
   - Metricool (`not_integrated` unless API/creds provided).
   - `ModelGateway.stream()` (upgrade to true SSE passthrough in P5 vs keep buffered w/ honest label).
2. Read `MASTER_REQUIREMENTS.md`, `DIVISION_CAPABILITY_MATRIX.md`, `REQUIREMENTS_TRACEABILITY_MATRIX.md`, `DECISION_LOG.md`, `DATABASE_CONTRACTS.md`, `API_CONTRACTS.md`, `PERMISSION_MATRIX.md`, `TASK_TRACKER.md`.
3. Inspect `node_modules/next/dist/docs/` for Next.js `16.4.6` `proxy.ts` convention before writing `src/proxy.ts`.
4. Create `git checkout -b feat/starx-command-2.0` from `1e2a686` (leave unrelated dirty files untouched).
5. Execute **Phase 1 (`SC2-101` → `SC2-104`)**: security baseline repairs (`platformAdmin.ts`, `salesApiService`, `oauthServer`, `verifyBrowserSameOrigin`, `DashboardSidebar`, `f100_campaigns_read`, `window` leaks, `demo-requests`), P1 Category A migration (6 tables + `organizations` suspension cols), `src/proxy.ts`, `verifyCommandPermission`, signed `starx-command-ctx`, distributed rate limiter, `/api/command/{context,step-up,roles,audit}`.
6. Verify with `tests/test-migration-replay.mjs`, PG `17.12` TCP replay, `test-rbac-and-ui-security.ts`, `test-database-security-remediation.ts`, `test-admin-audit.ts`, then continue autonomously P2 → P12 updating `TASK_TRACKER.md`, `CHECKPOINTS.md`, and `RECOVERY_STATE.md`.
7. PowerShell 5.1 rules: use `;` (not `&&`), quote bracketed Next.js paths.
