# StarX Command 2.0 — Acceptance Criteria (Definitive 12 Divisions)

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
**Minimum Evidence-Based Target:** `>= 9.7 / 10` (strict cap: **never `10 / 10`**; zero score inflation).  
**Hard Rule:** A weighted numerical score **cannot** override any failed mandatory release gate.

---

## 1. Mandatory Blocking Gates (All 12 Must `PASS`)

| Gate | Requirement | Required Evidence |
|---|---|---|
| `GATE-01` | Zero critical/high security vulnerabilities or privilege escalations | Clean `test:security`, RBAC/step-up/CSRF/rate-limit/OAuth `jti`/`f100_campaigns_read` tests, `scan:secrets` = `0` |
| `GATE-02` | Strict 5-taxonomy & dual-domain isolation | Workspace owners denied on `/command`; cross-tenant blocked without TTL grant; Growth isolated |
| `GATE-03` | Immutable cross-division audit coverage | Every privileged op across Div 01–12 writes `platform_audit_logs`; `UPDATE`/`DELETE` trigger blocks |
| `GATE-04` | Commercial correctness & `$19`/`$99` protection | No `$99` replacing `$19`; recurring add-ons idempotent; offer withdrawal works; `$0.00` fixed; Pro `5 ws`; 1-credit policy intact |
| `GATE-05` | Protected AI & Fleet baseline regression | Lightning, Gemini fallback, tools, JSON, SSE distinction, Fleet single-settlement (`2,634`-token pattern) pass |
| `GATE-06` | Additive migration reproducibility & zero data loss | `test-migration-replay.mjs` (001→latest) + PG `17.12` TCP replay + Category A RLS verification |
| `GATE-07` | Zero fake data, fabricated analytics, or placeholder controls | No hardcoded curves/notifications; unavailable metrics render `Unavailable`, never `0` |
| `GATE-08` | Zero secret exposure | Masked hints only; root secrets stay in Vercel/GitHub; zero secrets in logs/bundles/AI context/docs |
| `GATE-09` | Website & 3D flagship protection + SEO gate | `test:seo:build` passes; draft/publish/rollback verified; zero XSS/WebGL damage; media ref guard works |
| `GATE-10` | Executive AI safety & anti-self-approval | Class A/B/C/D enforced; `sxie_action_executions` sealed snapshot; AI self-approval & prompt injection blocked |
| `GATE-11` | Existing Domain A, 8-char OTP & CI/CD preservation | 35 CI checks + `lint` + `build` + `test:user-behavior` + 8-char OTP + outreach pause preserved |
| `GATE-12` | No unverified prod claims & `₹0` spend compliance | All claims backed by observed evidence; zero new paid services or real customer charges |

---

## 2. Weighted Engineering Acceptance Rubric

| Dimension | Weight | Target Threshold | Phase 0 Status |
|---|---:|---|---|
| Functional completeness (all **12 exact divisions** + Palette + Context Switch) | **20%** | Every division live w/ genuine backend; zero omitted/merged divisions | `PLANNED` |
| Security & authorization (9 roles, 5 taxonomies, step-up, CSRF, vault, AI safety) | **20%** | Zero P0/P1 findings; 100% enforcement tests PASS | `PLANNED` |
| Commercial correctness (catalog, pricing, offers, add-ons, ledger, entitlements) | **15%** | `$19`/`$190`/`$29`/`$59`/`$99` & Founding 100 intact; all Phase 0 defects fixed | `PLANNED` |
| Reliability & recovery (rotation rollback, config rollback, incidents, migrations) | **15%** | Probe-fail keeps active key; additive rollback & retry safety verified | `PLANNED` |
| UI/UX quality (**Spatial Command**, light/dark, states, responsive) | **10%** | All 12 divisions visually verified desktop/laptop/tablet/mobile; WCAG AA | `PLANNED` |
| Performance (API p95, search, tables, RSC footprint) | **10%** | Overview `<=300ms`, search `<=250ms`, tables `<=250ms` w/ documented env/sample | `PLANNED` |
| Maintainability (zero duplicate CRM/orchestrator/approval ledger, shared tokens) | **5%** | `tsc --noEmit` + `audit-design-consistency` clean | `PLANNED` |
| Documentation & verification evidence (22 synced docs, 60 scenarios) | **5%** | All 22 docs synchronized; `execution-state.json` updated | `IN_PROGRESS` (Rev P0) |
| **Total** | **100%** | **`>= 9.7 / 10` (strictly `< 10.0`)** | **`UNSCORED`** |

Classifications used in Phase 12: `PASS` · `FAIL` · `BLOCKED` · `NOT APPLICABLE` (with justification).
