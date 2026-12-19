# Final backend remediation plan

Baseline: canonical checkout `C:/Web Apps/starx-flow`, local HEAD `6cc6192`, remote main `f2caabc`, canonical production deployment `dpl_77buiLxYyNZxj9jD62378py3KV9g` at `c1305f5`. Existing unrelated work and `docs/audit/` remain untouched; no new worktree. The 23-category and 12-gate denominators remain intact. TypeScript remains the production default.

1. Trace every Fleet producer and consumer and define documented state transitions. Use existing authoritative SQL admission, lease, cancellation, approval and settlement machinery where its guarantees are demonstrably sufficient; prove workspace membership, entitlements, quota and current authorization at the application boundary. Avoid replaying uncertain side effects.
2. Reproduce started-attempt crash and lost-acknowledgement behavior with isolated fixtures and independent workers. Reconcile or quarantine uncertain results rather than blindly retrying. Verify duplicate settlement, cancellation, role revocation, quota races and tenant isolation.
3. Audit synchronous AI and scheduler paths and apply narrowly scoped corrections only with reproducible failures. Correlate database HTTP outcomes with server requests; distinguish enqueued requests from received/settled responses. Exercise only synthetic records and prevent external customer contact.
4. Inspect the existing Creem test checkout and test-only webhook isolation. Verify genuine provider-generated events only when the safe test-mode path exists; retain interactive owner action as an explicit blocker if required. Never use live billing for test events.
5. Retry the existing gated hosted-build release when appropriate. Verify project identity, SHA, candidate readiness and health, freshness, single authoritative promotion path and canonical mapping. Do not deploy or apply migrations until necessary changes pass isolated tests and applicable release gates.
6. Run applicable security, RBAC, tenant, billing, scheduler, browser and build regressions. Update the original matrices without altering denominators, state evidence as PASS/FAIL/BLOCKED/DEFERRED, checkpoint exact work, and keep any unverified external requirements open.

Acceptance requires actual application-boundary and hosted evidence, not just SQL fixtures. The historical 9.8 score and ready declaration are superseded by the current continuation reassessment.

## First implementation checkpoint

The local Fleet worker now calls the existing `fleet_begin_execution` atomic admission and passes `FleetInferenceControl` to the provider. It rechecks the workspace entitlement and lease/requester guard before inference and tools, uses a deadline shorter than the lease, and calls `settle_fleet_execution`; uncertain admissions or settlement acknowledgements are not reset for blind retry. Synthetic application fixtures cover expired and archived workspaces, entitlement-read failures, quota denial, cancellation, active execution, and unknown admission/settlement outcomes. Existing Fleet database, AI admission and job lease fixtures pass. This is local-only; independent-worker, crash-after-start reconciliation, all AI entry points and hosted evidence remain open.

Scheduler read-only observations: the latest scheduled GitHub run on f2caabc again timed out after dispatch. The active pg_cron job remains configured each minute; 29 recent pg_net response rows had timeout outcomes. A single explicitly synthetic `?dry_run=1` diagnostic using the existing database bearer returned 403 without a timeout. That is not proof of authorized job execution, nor a root-cause diagnosis. No customer operation was triggered.

A separate real PostgreSQL 17 TCP suite passed concurrent outbox claims, stale-token fencing, child-process crash recovery, duplicate action prevention and approval reconciliation. That suite does not yet exercise the newly connected Fleet worker through independent PostgreSQL sessions. The Fleet PGlite and mocked provider-boundary tests passed, including a synthetic pending-approval result. A database-origin dry-run diagnostic returned 403 `UNAUTHORIZED_OPERATION` without timing out; this confirms an unauthorized request was rejected but does not prove the regular scheduler is healthy.

Additional audit: direct provider invocations in conversation summary, reply suggestion, voice simulation and sandbox require separate end-to-end quota and lifecycle analysis. Do not infer those paths are fully governed from the queued Fleet fix. The branch code is not yet production-ready; preserve it locally and do not apply database changes or promote it before full verification.

## Approval-claim correction checkpoint

A new PGlite regression reproduced a pending Fleet approval being reclaimed by the generic queue. Local additive migration `20261219010000_fleet_pending_approval_claim_fence.sql` excludes approval-pending Fleet records from both available claims and expired-lease cleanup while preserving the existing claim contract and grants. The Fleet fixture now verifies the approval hold, wrong-workspace denial and owner approval. A real PostgreSQL 17.12 replay of 88 migrations passed independent TCP claim races, pending-approval exclusion, and two concurrent Fleet admissions competing for one remaining synthetic quota slot. The migration is local only and has not been applied to production. Uncertain started attempts and application-level integration are still open.

## Release provenance checkpoint

The local workflow candidate validates the Vercel candidate ID and recorded Git SHA before promotion, checks current GitHub main immediately before promotion, and verifies that the canonical alias resolves to the same deployment ID afterward. Local shell fixtures accepted an up-to-date candidate and rejected a stale SHA. This narrows stale-release risk, but the GitHub check and Vercel promotion are separate operations, so a race remains if main advances between them; it is not yet proof of an absolute cross-system ordering guarantee. The workflow is not deployed or verified in CI.

## Started-attempt recovery checkpoint

The local forward migration now quarantines an expired, already-started Fleet attempt as `failed` with `fleet_outcome=uncertain` and an attempt-history entry. It excludes that attempt from future automatic claims and from the existing retry route until reconciliation; no external action is repeated. An expired lease that never reached admission remains reclaimable. It also moves expired approval holds to an explicit terminal `approval_expired` state without executing them. PGlite fixtures cover approval, expiration, unstarted recovery, current-role revocation and uncertain retry denial. A PostgreSQL 17.12 TCP test killed a separate worker after admission, expired the lease in a synthetic fixture, and observed quarantine without a second claim; independent workers also respected a one-slot quota and held approvals. This is local-only and does not prove end-to-end provider receipt reconciliation or that all application AI paths are governed.

The old release workflow was briefly retried and canceled before deployment because it did not contain this remediation. Final release must use a fully verified later commit and the authorized hosted build path.

The candidate additionally rechecks agent permissions and approval policy before inference and each tool; a synthetic mid-run revocation is rejected. Focused Fleet, queue, workspace admission, commercial and orchestrator fixtures passed; lint, source SEO, integrity (10/10), security/RBAC (40/40), build and build-aware SEO passed under the environment-file guard. A final build and lint also passed after the permission recheck. The earlier `npm ci` used the same unchanged lockfile and reported zero vulnerabilities. These checks do not establish hosted or all-entry-point acceptance.

## Direct AI subscription-state checkpoint

Local changes apply the existing read-only entitlement check to voice simulation and conversation suggestions, require confirmed entitlement reads for those routes and the existing sandbox gate, and make conversation summaries retain deterministic non-persisting behavior when a workspace is expired or entitlement state cannot be verified. Synthetic route/service fixtures check expired, unavailable and active cases without network access. These are local changes only. They do not implement atomic monthly quota admission or resolve shared-billing behavior across all direct paths; those requirements remain open.

Confirmed entitlement reads now fail closed for voice simulation, suggested replies and sandbox when production configuration is missing or the configured workspace read fails. Conversation summaries retain deterministic read-only output without AI inference or cache writes for expired or unverifiable workspaces. Synthetic tests cover expired, unavailable and active states; existing playground isolation (3/3), flagship P1/P2 (6/6), Fleet boundary and lint passed. Atomic quota admission and billing inheritance for these direct paths remain open.

## Scoped Fleet enqueue checkpoint

The local Fleet API now uses the existing `enqueue_fleet_execution` RPC instead of the generic queue insert. This preserves the selected workspace and requester in an atomic database operation with current membership, stop/paused state, quota and idempotency checks. The route requires a confirmed entitlement read. A synthetic route fixture checks queued, duplicate, forbidden, quota-exhausted, expired and database-unavailable outcomes and verifies scoped RPC arguments; lint passes. Shared parent-billing quota behavior and hosted execution still need independent verification.

## Latest verification and remaining gates

At local source checkpoint `b4c93ef`, the Fleet enqueue, direct AI entitlement, worker, approval, workspace admission and lease fixtures passed, as did lint, build and build-aware SEO. The earlier fixture-backed release sweep passed security 40/40, integrity 10/10, source SEO and build. An actual separate PostgreSQL worker crash, concurrent Fleet quota race and approval hold passed against the local 88-migration replay. These are not production acceptance.

Unresolved: atomic shared monthly quota across direct AI paths and parent-billing workspaces; complete application/provider receipt reconciliation for uncertain Fleet outcomes; safe normal scheduler delivery and all scheduler layers; real Creem test checkout and provider-generated webhook; browser and authenticated hosted workflows; fully verified gated deployment and production migration. GitHub run 50378457237 attempt 3 was deliberately canceled before deployment because it did not include this remediation. No production migration or deployment was made during this phase.

## Plan identity fence checkpoint

`UsageService.resolveUserPlan` normalizes `trial` to `free`, but the existing atomic admission SQL compares the raw `organizations.plan`. The local Fleet and conversation-orchestrator callers now read the raw plan and its normalized limits from one database response, passing the raw plan as the atomic fence. A PGlite case demonstrates that `free` mismatches a `trial` row and `trial` admits; synthetic Fleet enqueue, worker, orchestrator and lint checks passed. A failed plan read returns a service-unavailable result before Fleet enqueue. The direct staff AI monthly admission and shared billing requirements remain open.

## Recovery point after plan-fence verification

At local source `fe24ec9`, focused Fleet enqueue, direct AI state, Fleet execution, approval recovery, workspace admission and orchestrator usage fixtures passed. Lint, build and build-aware SEO passed on the latest source. Previous fixture-backed security and integrity checks passed 40/40 and 10/10. The isolated PostgreSQL suite replayed 88 migrations and verified independent claim and quota races, approval holds, and a separate admitted worker exit followed by uncertain-outcome quarantine. No production migration or deployment was performed.

Remain NOT READY: unified atomic monthly quotas for direct staff AI and shared-parent workspaces; full provider and tool receipt reconciliation; actual scheduler delivery and recovery; genuine Creem test checkout and provider-generated events; browser and authenticated hosted regressions; and a successful current-SHA gated release all remain open. The local freshness check does not eliminate every race between separate GitHub and Vercel operations. Do not start Command 2.0.
