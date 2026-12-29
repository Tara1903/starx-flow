# Engineering verdict

Hold release. The incident remains open. The recovered 30.42-hour window produced 8.87 GB in 3,079 files. Directly observed temporary files continued after the baseline, including an interval without dispatches. The old observer can spill. The dominant source remains unidentified. See ROOT_CAUSE_ANALYSIS.md and SUPPORT_REQUEST.md.

| Metric | Baseline | Candidate | Reduction | Scope |
|---|---:|---:|---:|---|
| Temporary blocks | 2,570 | 0 | 2,570 (100%) | Ten local routine snapshots, reduced output |
| Temporary blocks | 2,570 | 235 | 2,335 (90.86%) | Ten routine samples plus one inventory |
| Provider calls | 12,000 | 1,000 | 11,000 (91.67%) | Identical mock document inputs |
| Accounting RPCs | 26,000 | 4,000 | 22,000 (84.62%) | Same 1,000-record workload |
| Chunks | 13,000 | 13,000 | 0 | Same workload, all outputs preserved |
| Physical IO | Unknown | Unknown | Unknown | Provider metrics required |

The first two comparisons measure the observer. The next three measure synthetic ingestion. Neither establishes production savings. Local code and runtime acceptance remain partial. Production observation is owner-gated. Provider acceptance is blocked. No new migration or configuration requirement. See RELEASE_RUNBOOK.md for the approval package and TEST_STRATEGY.md for the repair history.

All 44 workflow commands passed locally, including the build and post-build SEO. Weighted local implementation acceptance is 7.25/10 and runtime acceptance is 6.25/10. See ACCEPTANCE_MATRIX.md for the scoring basis.

## Phase 5.2.1 — release hold

Production temporary IO continued at 6.648 GiB/day over 16 hours, 57 minutes and 5 seconds. A second short window normalized to 8.146 GiB/day. The local accounting experiments demonstrated gaps following failures, cancellation and held cursors. A successful nested RPC did not reproduce the gap. The production source remains unknown.

The runtime now bounds a failed shared embedding to one attempt per input. Exact lexical recovery passed, but semantic recall remains uncertain. Four synthetic prose cases saved 0–33.3% of calls. The 93.21% scheduler reduction is relative to a one-post-per-tick model, verified against 124 completed receipts and 1,825 successful cron records. Cleanup estimates are logical only. The owner has withheld M18. No release action is recommended.

See SUPPORT_REQUEST.md for the unsent provider request. Phase 6 f217fc0 has no direct overlap with the new RAG files. Candidate 1305691fe38b5afb5e43a569e823ba7af3a514d9. Local scores are 7.95/10 implementation and 6.95/10 runtime. No combined production rating.

## Phase 5.2.2 — integrated candidate (release hold)

Branch `feat/phase-5.2-phase-6-integration` integrates frozen Phase 6 (`5e86bec` / runtime `a4b682f`) with Phase 5.2.1 (`1103c2f`), adds RAG explicit 429 recovery (`0f07b0e`), workspace-scoped channel/log/membership enforcement and bounded scheduler retention (`138225e`), and closes the review-identified Critical/High/Medium security and type defects (see `evidence/independent-review.md` and `evidence/phase522-verification.json`).

- **Two new additive local migrations (NOT applied to production; hosted ledger remains 80):**
  - `20261225010000_phase522_scheduler_retention.sql` (`F92B643FAA5C0916BFBD594093846E640EDCD20BB6489804C0B0A8E7A03438A9`)
  - `20261225020000_phase522_execution_log_scope.sql` (`F195AE7D9EF6A7748D4D294E8C74D294E9C6AFBA9BEA428F4`)
- **Post-fix local verification:** `scan:secrets` (`0/2,493`), `lint` (`0/608`), `test:integrity` (`10/10`), `test:security`, `test:schema`, `test-direct-ai-entitlements` (D-603 default-off + enabled matrix), `test-orchestrator-usage`, `test-meta-security-isolation` (`6/6`), `test-phase522-whatsapp-isolation`, `test-phase52-embedding-reuse`, `test-phase522-semantic-recovery` (`recallAt1: 1`, `mrr: 1` when recovered), `test-phase522-retention` (PG17: cleared day 42, `158,196` rows, `172` batches, accurate `pruned`), `test-phase522-log-scope` (PG17: sole-workspace revocation blocks org-linked legacy logs via `private.is_personal_workflow(uuid)` without direct `workflows` SELECT grant), `test-phase6-customer-experience` (`11/11`), `realtime-verification` (`13/13`), `test-gdpr-export-scope`, `test-migration-replay` (`122`), `test-scheduler-due-workspace-priority`, `test-sxie-postgres-tcp` (`122` migrations on PG 17.12 TCP), `build` (`324/324`), `test:seo:build` (`28/28` + `546` `.next/` artifacts), and clean-copy `tests/phase6-m263/run.mjs` (`15/15` API/E2E incl. `SCOPE-522`, `init=3377ms`, `15` API / `85` DB ops, `lightContrastFails=0`, `darkContrastFails=0`, `wsBackoff=6/120s`, `overflow=0`, `pageErrors=0`). Earlier 39 passing CI checks from `.github/workflows/check.yml` were verified on `138225e` prior to the targeted fixes (not all re-run individually post-fix).
- **Independent review:** Pass 1 (`REQUEST CHANGES`: 1C/7H/7M) -> remediated -> Pass 2 (`PASS`: `0C/0H`, 2 residual Medium notes documented in `evidence/independent-review.md`).
- **Weighted local scores:** **8.30/10 implementation**, **7.60/10 runtime**. Production temp-IO incident remains **OPEN / UNATTRIBUTED** (`6.52–6.65 GiB/day`), `9.7/10` is **UNMET**, and **M18 production release remains HOLD** (`₹0` spend, `0` prod mutations).

## Phase 5.2 + Phase 6 local closure (integrated descendant branch `feat/phase-5.3-disk-io-efficiency`)

All remaining **locally actionable** Phase 5.2.2 and Phase 6 defects are closed on `feat/phase-5.3-disk-io-efficiency` (frozen `4562128` on `feat/phase-5.2-phase-6-integration` and `1103c2f` on `feat/phase-5.2-deep-resource-optimization` remain untouched):

- **Closed Phase 5.2.2 Pass 2 residual Mediums (`e7deeed`):** `enforceEntitlement.ts` invalid-UUID fail-closed default, `instagramAdapter.ts` `secondaryAccountIds` union + ambiguity fail-closed, `facebookMessengerAdapter.ts` DB ambiguity check, and legacy `connected_channels` dual-write isolation (`20261225030000_phase53_connected_channels_org_scope.sql`).
- **Closed Phase 6 UI bugs & WCAG 2.2 AA targets:** `WelcomeHeader.tsx` now displays the active workspace name (fixing stale `user.businessName` on switch), `ChannelHealth.tsx` and `ActivityFeed.tsx` listen to `starx:workspace-changed` with generation guards, and all visible `< 24px` mobile controls on `390×844` were upgraded to `>= 24px` (`below24Count: 6 -> 1`, leaving only the exempt `sr-only` skip link).
- **Full local verification green:** **`52/52`** CI + Phase 5.2 + 5.2.2 + Phase 6 + Phase 5.3 + 124-migration PG 17.12 TCP checks passed, plus clean-copy Playwright **`15/15`** API/E2E (`SCOPE-522`, `CONNECT-1`, `VOICE-1`), `uiSwitch=true` (`BrightSmile Dental Clinic -> Apex Steel Fabrication -> BrightSmile Dental Clinic`), `lightContrastFails=0/187`, `darkContrastFails=0/187`, `connectLight=0/60`, `wsBackoff=6/120s`, `overflow=0`, `pageErrors=0` (`docs/phase-6-customer-experience/evidence/m26.3-final/m263-verification-report.json`).
- **Still owner-gated / external (cannot be closed locally):** production temp-IO attribution (`6.52–6.65 GiB/day`, `SUPPORT_REQUEST.md`), hosted migration apply (`80` ledger), merge/push/deploy (`.github/workflows/vercel-deploy.yml`), live `wss://` Realtime & provider checks, Meta production onboarding/Advanced Access/webhooks/E2E messaging, and physical mobile Safari/screen-reader QA.
