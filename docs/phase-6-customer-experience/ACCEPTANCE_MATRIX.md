# Acceptance Matrix & Weighted Scoring Rubric — Phase 6 (M26.3 Final Local RC)

Target: Evidence-supported **`>= 9.7 / 10`** (never `10/10`).
Current M26.3 local RC score (honest, uninflated): **`9.5 / 10` — `M26_3_FINAL_LOCAL_RC_STOPPED_AT_M27`**.

### Evidence Tiers Separated Honestly
- **Local Implementation & Static Quality:** `~9.6 / 10` (`lint` 0/608, `code-reviewer` `PASS` **`0C/0H/0M/4L`**, `scan:secrets` 0/2,437, `build` 324/324, `test:seo:build` 28/28 + 546 `.next/` artifacts)
- **Local Runtime (Isolated PGlite + Playwright):** **`9.5 / 10`** (`14/14` API/E2E, `12/12` Realtime mock harness, **`lightContrastFails: 0/186`**, `connectLight: 0/60`, **`20→14` API (`-30%`) / `125→101` DB (`-19.2%`)**, **`wsBackoff: 12→6` / `120s` (`-50%`)**, `0` overflow, `0` page errors, `0` non-404 JS console errors; M26.2 10m idle baseline = `0` HTTP / `0` DB ops)
- **Phase 5.1/5.2 Hosted IO Investigation:** **`CONDITIONAL`** (tracked independently by Codex in `starx-flow-phase52`, untouched by M26.3)
- **Hosted Production (`starx-flow.runs-on.dev`) & Live Realtime:** **UNVERIFIED / PENDING M27–M28**
- **External Providers (Meta, Gemini, NVIDIA, Resend, Creem):** **UNVERIFIED / `₹0` SPEND**

| Category | Weight | Score | Weighted | Evidence / Remaining Gap |
|---|---:|---:|---:|---|
| Functional completeness (M03–M21) | 20% | 9.5/10 | 1.90 | All 14 domains in shared shell; USD/INR/EUR workspace currency; Autopilot 12 tabs wrapped; Low #10 error alerts; Geist Mono (`font-mono`) loaded; Voice AI sim gated off (D-603) |
| Cross-module integration (M13) | 15% | 9.4/10 | 1.41 | `realtime-verification.ts` **`10/10 PASS`** + `executionLogsSubGen` zombie-channel fix; `14/14` E2E (`A–E`); `INR`/`USD` rapid switch `200`/`200`. Live `wss://` Supabase Realtime pending M28 |
| Customer UX & design consistency (M03–M04) | 15% | 9.6/10 | 1.44 | 3rd Playwright pass (`56` PNGs) visually inspected: crisp light mode, `1280×720` topbar, `360×740` mobile FAB cleared, `276px`/`92px` clearance, Geist Mono confirmed on `/dashboard/workforce` |
| Security & tenant isolation (M24) | 15% | 9.6/10 | 1.44 | `code-reviewer` **`PASS` (`0C/0H/0M/5L`)**; Medium #5 & Low #8 closed (`organization_members` check on `preferredOrgId`, explicit `connected_channels` select, `executionLogsSubGen` teardown); `test:security` `40/40`, `scan:secrets` `0/2,425`. Residual note: single multi-workspace owner sees own `user_id`-scoped `connected_channels`/`execution_logs` across workspaces until optional future migration |
| Performance & resource efficiency (M22) | 10% | 9.4/10 | 0.94 | **10m idle (`5m` visible + `5m` hidden + `25s` hidden Conversations) = `0` HTTP / `0` DB ops / `0` writes**; `loadMs` `6040 → 3466ms`; `446` JS chunks (`5.96 MiB`). Phase 5.1 `t-obs24` **`CONDITIONAL`** (`6.52 GiB/day` temp IO open) + `2×` initial hydration on 6 endpoints noted |
| AI execution reliability (M07, M14–M15) | 10% | 9.2/10 | 0.92 | Single `AutopilotAssistant`, `⌘J`, forged context blocked (`E2E-E`), `error-propagation` PASS, `FAULT-1` `partial`, Autopilot `25/25`, Workforce `13/13`, Connect `16/16`. Live Gemini/NVIDIA skipped locally |
| Responsive design & accessibility (M23) | 5% | 9.2/10 | 0.46 | `0` overflow across 5 viewports, `0` page errors, `0` unnamed buttons, `0` unlabeled inputs, `1` `h1`, `0` heading skips, `0` dup IDs, `0` dark contrast issues. Open polish: `businessOsLight` `59` muted labels `3.89–4.46:1` (dark fallback caveat on translucent parents), `mobile390` `10` controls `< 36px` height, physical Safari/screen-reader sweep |
| Automated verification (M25) | 5% | 9.6/10 | 0.48 | Full suite green + `realtime-verification.ts` `10/10` + 3rd Playwright `56` captures + `10m` idle + repo-root `build` & `test:seo:build` |
| Documentation & recovery readiness (M26–M28) | 5% | 9.6/10 | 0.48 | [`M27_OWNER_APPROVAL_PACKAGE.md`](./M27_OWNER_APPROVAL_PACKAGE.md), Phase 5.1 `t-obs24` synced, `0` DB migrations, clean linear ancestry to `0058e54`, rollback `dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY` |
| **Weighted Total** | **100%** | — | **9.47 → 9.5 / 10** | **Local RC PASS; remains below `9.7` until Phase 5.1 temp IO, M28 hosted/Realtime, and external provider checks close.** |

## Unconditional Blockers Status
- Critical/High/Medium security defects or secret leaks: **CLEAR (`code-reviewer` `0C/0H/0M`, `scan:secrets` 0/2,425)**
- Cross-tenant data leaks in audited routes & stores: **CLEAR (`TENANT-1`, `SEARCH-1`, `E2E-E`, `ORG-1..3`, `leadId` ownership check)**
- Unauthorized AI/tool execution bypassing gateway: **CLEAR (`Autopilot` 25/25, `Workforce` 13/13, `Connect` 16/16)**
- Commercial entitlement/quota bypass or unapproved price changes: **CLEAR**
- Phase 5.1 Disk IO incident closure: **`CONDITIONAL` (`6.52 GiB/day` unattributed temp IO — see Phase 5.1 diagnostic plan before M27 prod release!)**
