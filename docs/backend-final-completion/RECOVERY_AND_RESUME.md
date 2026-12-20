# Recovery and Resume Protocol (Closed Baseline)

1. **Workspace & Branches:** `c:\Web Apps\starx-flow` (`feat/backend-final-completion` merged/aligned with `main`).
2. **Canonical Production:** `https://starx-flow.runs-on.dev/` serving Vercel deployment `dpl_4r1URUTNg6G37bqPyAjTqkwyb2up` (`starx-flow-1zrrwmklp-tarasinghsikh1903-9152s-projects.vercel.app`, Node `24.x`).
3. **Database:** Supabase `iotuxpcqewdzvqzncpad` (`47` migration ledger entries through `20261218010000_sxie_canonical_high_conflict_severity`; `0` critical Security Advisor errors).
4. **Preserved Accounts & Policies:** Owner's `google_calendar` and `microsoft_calendar` connections on `215ae89e-80bc-40f8-89e4-5dfd1254ddbe`, reviewer org `16d2ff94-4ff4-4909-a93b-25ffcb12df29`, and Vercel production `CREEM_API_KEY` are preserved intact. `docs/audit/` remains untouched.
5. **External Prerequisites Before Full Unattended CI Deploy / Public Meta Onboarding:**
   - Add `VERCEL_TOKEN`, `VERCEL_ORG_ID` (`team_fHvXnsz2z7mxWNY8RqCIGf1u`), `VERCEL_PROJECT_ID` (`prj_NmWOgLefyhigRXGQfGR2wO3fJwS1`) to GitHub Actions secrets in `Tara1903/starx-flow`.
   - Complete external Meta App Review for WhatsApp / Instagram / Messenger.
   - *(Optional / Owner-Declined)* Supabase Pro+ upgrade if HIBP breached-password screening is desired later.
6. **Next Program Gate:** Owner approval to commence StarX Command 2.0.

## Active continuation — current recovery

Resume from `CONTINUATION_PLAN.md` at HEAD c1305f5 on `feat/backend-final-completion`. Remote main matches the initial HEAD; local main is behind. Preserve existing uncommitted work and `docs/audit/`. Release workflow 50371804185 failed in Vercel build despite a passed checks job. Scheduled run 50325721391 timed out after dispatch; current scheduler status requires investigation. Prior declarations of automatic release and final acceptance need new evidence.

Latest continuation source commits are `4c6b2bc` and `fa5c8e9` on GitHub main. The currently running release attempt and Fleet lifecycle/cron concerns are recorded in `CONTINUATION_PLAN.md`; verify the actual canonical deployment before assuming either commit was promoted. Preserve the uncommitted continuation matrix and progress changes and all unrelated user files.

Continuation recovery: production still serves `c1305f5` on `dpl_77buiLxYyNZxj9jD62378py3KV9g`; GitHub main is `f2caabc`. The gated release run 50378457237 failed twice during GitHub checkout (connection failures and HTTP 503), before deployment. The Fleet lifecycle and started-attempt recovery gaps remain open. See `CONTINUATION_HANDOVER_REPORT.md` and `CONTINUATION_PLAN.md`.

## Final remediation restart

Read `FINAL_REMEDIATION_PLAN.md` before implementation. Local HEAD 6cc6192; main f2caabc; canonical production c1305f5 at dpl_77buiLxYyNZxj9jD62378py3KV9g. Existing worktree changes and immutable audit baseline are preserved. Fleet application-boundary controls, uncertain crash outcomes, scheduler delivery, Creem test event lifecycle and the gated release remain open.

## Shared quota recovery checkpoint

Continue in the canonical repository on `feat/backend-final-completion`, from the latest local commit containing `20261219020000_shared_ai_admission.sql` and `tests/test-shared-ai-admission-tcp.mjs`. `0ae82ce` is the pre-change checkpoint. Remote main remained `f2caabc` on recheck. The canonical Vercel deployment is still `dpl_77buiLxYyNZxj9jD62378py3KV9g`, as seen in the latest cron request records. The local standalone PostgreSQL server was stopped after the passing 89-migration and targeted TCP tests; use the existing standalone setup for additional tests. No schema change was applied to hosted Supabase. Keep the original 23-category and 12-gate denominators, existing owner changes and TypeScript default.

Resume outstanding provider outcome settlement and internal-provider path coverage, scheduler stage correlation and genuine Creem sandbox callback. Finish current-candidate regressions before the authorized gated release. Do not start Command 2.0. See `FINAL_REMEDIATION_PLAN.md` for exact test and hosted diagnostic evidence.

## Phase 1 checkpoint c0b3a88 — 2026-12-19

Resume in C:/Web Apps/starx-flow on feat/backend-final-completion. Source commits 7755dc9 and c0b3a88 preserve provider/scheduler and search/retrieval changes. Existing unrelated changes and docs/audit baseline remain untouched. Required forward migrations 20261219010000 through 20261219070000 are local; no production write. Actual main f2caabc, production c1305f5, dpl_77buiLxYyNZxj9jD62378py3KV9g. See FINAL_REMEDIATION_PLAN.md for test methods and PROVIDER_STATUS.md for linked checkout. Finish currently running browser scope retest, resolve owner charging-policy decision, fetch and verify the exact genuine checkout webhook privately once completed, measure 5 ms gate, then only eligible gated deployment and repeated hosted scheduler proof. Do not begin Command 2.0.


## Latest source and blocked release recovery — 2026-12-19

Canonical C:/Web Apps/starx-flow, feat/backend-final-completion, verified application 75a5fdc, CI f403834. Recovered source c5df4b9 during the continuation. Existing unrelated working changes and immutable baseline preserved. Local verification complete for the application changes including the added bundled receipts, exact TCP migrations 96, primary and scope browser, and integrated checks. Local PostgreSQL can be stopped after tests, restart via existing standalone pg_ctl setup if needed. Remaining steps require owner interactive Creem test checkout, exact signed event and lifecycle evidence, explicit performance exception if the owner approves a release despite 5 ms target, and authorized gated main release followed by correlated real scheduler and candidate hosted verification. Do not waive a mandatory requirement without owner authorization. Source releases preserve TypeScript default and Meta restrictions. See PROVIDER_STATUS.md and BACKEND_PERFORMANCE_REPORT.md.


## Current release recovery

Source 19f88b9, CI candidate smoke 3dfe4c5. Owner approved temporary 10 ms p95 target; latest result staff 8.558, customer 9.102. No further retrieval optimization this phase. Creem exact checkout and six genuine lifecycle events passed and acknowledged, test subscription canceled. No further checkout required. Hosted preflight verified prior production identity and nine pending migrations. Complete running final tests, controlled forward migration transaction, fast-forward main, gated deployment and hosted acceptance. Preserve unrelated changes, no new worktree.

## December 20 production release execution checkpoint

All nine forward migrations are committed and verified, ledger 56 through 20261219090000, previous 326 AI usage rows preserved at migration verification, 328 rows on subsequent aggregate read. Main fast-forwarded to `849a533`, then `b274407` after read-only task mutation repair. Release 50512914185 passed mandatory GitHub checks, failed before build at project inspection. Local explicit Vercel CLI API and scoped project inspection both verified the existing `starx-flow` project/team identity. Workflow commit `f1a1fe2b71bc81616198fe9218e71d0a5710ba22` scopes API/project/deploy/inspect/promotion commands explicitly. Main fast-forwarded to this commit. Release run https://github.com/Tara1903/starx-flow/actions/runs/50594146873 passed required checks; deployment failed at authenticated project API lookup with `User not found (404)` from Vercel using the existing GitHub VERCEL_TOKEN. Project/team identity assertions passed, so token access is the remaining release dependency. Local CLI authenticated project and deployment read access is available. The owner was asked to replace the GitHub VERCEL_TOKEN privately or authorize a one-time locally authenticated staged deployment with the same manual verification and passed CI safeguards. No credentials exposed or rotated. Canonical still points to `dpl_77buiLxYyNZxj9jD62378py3KV9g`/`c1305f5`, HTTP public health 200 and private endpoints 401. Hosted scheduler dispatch rows are created by the existing minute trigger; zero accepted receipts before the corrected route is deployed, so hosted scheduler acceptance remains open. Synthetic account authenticated successfully against current production, scoped to the existing test workspace with no connected customer accounts. No additional expenditure.
