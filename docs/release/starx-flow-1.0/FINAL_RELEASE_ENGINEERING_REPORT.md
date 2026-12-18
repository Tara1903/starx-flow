# StarX Flow 1.0 — Final release engineering report

## Candidate disposition

Local release engineering has consolidated the Intelligence Engine 3.2 baseline and the existing application. The launch architecture remains Next.js, React, TypeScript, Supabase, existing inference integrations, durable governed work and the Kotlin Android application. Rust remains optional and disabled by default. Production promotion is open.

| Identity | Verified value |
|---|---|
| Repository | C:/Web Apps/starx-flow |
| Branch and active tip | integration/sxie-v3-wave1 at 8fd0457 |
| Starting intelligence checkpoint | 6456105 |
| Phase 0 | a76b67c |
| Initial integrated candidate | 87a814d6be41712d0fa99f9494c511d2f5a7cf45 |
| Workflow edit repair candidate | 4efd969ec237fde9528cb3b51dc9e5b19da2727f |
| Release candidate with scoped workflow list | c95fadfad02ef99b091ab9d9ed1a5e9270f3acb8 |
| Latest inbox scope candidate | 8f9e0599e8095be2c04ccb88af5c951ad2b55b4e |
| Previous production-mode build | x8PKCyFmFImvICJ3c1P5x |
| Prior production-mode build with workflow list repair | 7Z3Bk-oA57U08PP00Gv_O |
| Final production-mode build with inbox scope repair | xCbtTOPpFSN0mbNmzgzTf |
| Currently serving observed deployment | dpl_GcBjZoaBv2frUAtXqURZEK5nBQuu at cfac2059efc1db6e0052ca272bb5e06902153918 |
| Final evidence checkpoint | refs/checkpoints/starx-flow-1.0-local-verification |

A temporary Git index verified that the candidate tree matches the canonical checkout's application, mobile, dependency and migration paths. The working checkout retains pre-existing changes. Source and evidence snapshots are local commits; no new checkout, merge, push, hosted migration or deployment was performed. All fixture writes were synthetic and isolated. Hosted observations were limited to read-only production metadata and public liveness. Additional expenditure was ₹0.

## Engineering changes and verification

- Reproduced the immediate eligibility of a 60-minute follow-up. The new additive enqueue migration calculates due time within the durable database insert, preserves the first committed due time upon retry and handles zero delay correctly. Real SQL verification covered pre-due claim denial, idempotent scheduling, one resulting task, lost acknowledgement, scoped restart and lease fencing.
- A five-tab browser scenario reproduced lost workflow edits. The current selected-workspace PATCH route uses an atomic edit-version predicate, returns HTTP 409 for a stale in-scope revision and retains 404 for an inaccessible workflow. The editor passes the revision at draft creation. Unversioned clients retain the existing request shape and obtain a scoped revision before comparison. Real PostgreSQL TCP admitted one concurrent edit and rejected stale and foreign revisions. The hosted catalog already contains the supporting revision column and trigger.
- The revision repair passed the five-tab scenario. A subsequent test exposed a toggle while the legacy list was displayed during a selected-workspace fetch. The release candidate uses the authoritative scoped list and passes the exact displayed version for activation changes. The preceding isolated repeat recovered the dashboard after reconnect and passed 48 of 49 interactions, leaving the toggle as the only fixture failure before the final change.
- The next build verified the toggle and direct workflow configuration, while an intermittent unread-count discrepancy remained. Source inspection identified a selected-workspace authorization defect that could admit same-owner foreign conversations and an unscoped browser fallback when the selected list was empty. The correction scopes both conversation list and direct record access, preserves legacy records within the personal workspace, and treats an empty authorized response as authoritative. A configured loopback Data API check passed selected access, same-owner foreign and legacy denial, and the empty-list policy. [Direct check](evidence/inbox-direct-scope.txt)
- Restricted development-only cursor and motion study access in production mode. The approved public creative architecture and marketing product demonstration remain intact.
- Retained the Intelligence Engine 3.2 fail-closed durable producer, retry identity, scoped worker, context, receipt reconciliation, approval and governed action behavior. The correction extends durable follow-up timing. No native kernel or pricing architecture changes were introduced.
- Corrected outdated synthetic test assumptions for the Android registry, quota thresholds, localized handoff, demo consent, current business selection and workflow interaction changes; preserved the functional assertions.

The final candidate build passed TypeScript and design lint for 473 UI files, generated 226 static/dynamic build units, passed 28 SEO checks and inspected 408 built artifacts without a privacy or identity violation. Integrity passed 10/10. The lockfile installation reported zero vulnerabilities. Another 330 final candidate JavaScript bundles were screened against sensitive credential patterns with zero matches. Security/RBAC (40/40), PQC, Creem and commercial suites passed their reported synthetic regressions. The initial 37-command regression sweep had three fixture-specific failures; those were repaired and retested. Additional staff email and priority 1/2 suites passed. Actual Android Debug assembly passed eleven shared tests and produced a 26,268,844-byte APK with signing and Firebase settings excluded.

The final build passed all 49 interactive browser journeys with zero uncaught page errors, all eight scope checks and the primary receptionist, handoff, booking and calendar fixture. The preceding integrated builds passed 105/105 form cases, public booking and desktop/mobile flagship interactions. Their public and form source was unaffected by the final inbox repair. The initial failed and corrected browser runs are retained alongside the passing results. [Final browser](evidence/inbox-candidate-browser.txt) · [Interaction results](evidence/inbox-candidate-browser-interactions.json) · [Public flagship](evidence/release-flagship/browser-report.json) · [Form results](evidence/candidate-browser-forms.json)

The integrated real PostgreSQL 17.12 replay ran all 86 migrations, including the 12 forward versions against a pre-SXIE fixture with existing knowledge, and passed nine retained exact multilingual retrieval scenarios. Hosted PostgreSQL is 17.6 and has 34 ledger versions. The production catalog inspection identified shared legacy prerequisites and confirmed no new outbox/approval infrastructure at the observed serving revision. The forward allowlist reconciles the divergent histories without blanket migration synchronization. [Migration plan](MIGRATION_PLAN.md) · [TCP suite](evidence/final-workflow-tcp.txt) · [Final build](evidence/inbox-candidate-build.txt) · [Static checks](evidence/inbox-candidate-lint.txt) · [SEO](evidence/inbox-candidate-seo.txt) · [Integrity](evidence/inbox-candidate-integrity.txt)

## Performance and optional native runtime

| Measurement | 3.2 reference | Integrated candidate observation |
|---|---:|---:|
| Full synthetic inbound Web turn, TypeScript p50/p95 | 31.445 / 35.581 ms | 31.668 / 33.085 ms |
| CRM context fixture p50 | 46–47 ms | 45.659 ms |
| Sustained compute throughput evidence | 14,012 requests, 900.04 seconds, zero errors, p95 41.26 ms | Final Windows build 952 verified requests, 60.18 seconds, zero errors, 15.82 req/s, p95 104.335 ms |
| Windows missing-addon compute p95, four clients | Previous build 35.14 ms on TypeScript mode | Final artifact 125.280 ms (48 dense requests); earlier busy-host run 129.79 ms |
| Linux Node 24.x missing-addon compute p95, four clients | Previous 3.2 Linux TypeScript 28.95 ms | Final artifact 89.505 ms; previous repaired artifact 115.209 ms during competing local browser activity |
| Exact SQL search at 9,600 chunks | Existing 5 ms p95 target | Still open; 9/9 exact retrieval tests retained |
| Native fact extraction p50 | Windows 2.029 ms, Linux 1.920 ms | Unchanged engine; promotion budgets remain open |

The final Windows 60.18-second run produced p50/p95/p99 of 75.511/104.335/137.871 ms versus the prior 15-minute 31.65/41.26/49.34 ms. Both ran four clients with paced synthetic batches. The final run's peak RSS was approximately 262 MiB versus the previous 193 MiB. Its 60-second duration cannot establish memory retention. A second 60-second run of the preserved earlier integrated artifact DuVOIQFqh4GR-ewq6qCy2 under current host conditions verified 944 responses with zero errors, p50/p95/p99 of 80.11/121.148/137.962 ms, throughput 15.73 req/s and peak RSS approximately 261 MiB. The final mixed workload delivered similar throughput and memory and lower p95, while the bounded dense four-client run had a higher p95 (125.280 vs 92.518 ms). The compute route, SXIE modules, benchmark and dependency lockfile match checkpoint 6456105 exactly. The two short runs do not establish a repeatable regression specific to the new application changes. Absolute tail latency, memory retention and hosted capacity acceptance remain open.

The final Linux artifact booted on Node 24.14.0 and returned expected outputs in TypeScript, Rust-requested fallback and shadow-requested fallback modes without an addon load. TypeScript serial p50/p95/p99 was 22.094/28.703/29.713 ms and peak RSS approximately 195.5 MiB. The simulated Web turn includes approximately 23 ms of synthetic provider timing and excludes live network or model latency. The unchanged native modules retained 316 deterministic cases on Windows, with separate earlier 3.2 Linux parity evidence. The bounded input checks include malformed and oversized inputs. The release uses TypeScript and preserves its fallback.

[Representative Web turn](evidence/candidate-workflow-performance.jsonl) · [Final Windows soak](evidence/inbox-candidate-windows-soak.txt) · [Earlier artifact under current conditions](evidence/earlier-artifact-windows-soak.txt) · [Final Node 24 and archive SHA-256](evidence/inbox-candidate-node24.txt) · [Unchanged compute source](evidence/compute-source-baseline.txt) · [Prior performance](../../intelligence-engine-v3.2/FINAL_ENGINEERING_REPORT.md)

## Hosted and commercial disposition

The existing production alias served home, pricing and health successfully at inspection. Project metadata identifies Next.js and Node 24.x. Vercel variable name/target inspection was limited to configuration metadata, with no isolated preview scope observed. Local runtime packaging is a separate compatibility check. The five deployed Supabase Edge Functions have JWT requirements in their configuration. No live inference, provider write, email, outbound messaging, payment, calendar mutation, hosted migration, or device operation was triggered.

The existing seven-day trial, monthly/annual plans, add-ons, scoped usage accounting and test-mode billing lifecycle passed local checks. Live merchant settlement and calendar/provider activation remain independently gated. The existing Meta scope remains unchanged. Android shared and Debug verification passed. Physical signed-device, FCM and iOS acceptance remain open.

## Readiness scoring

Each dimension below uses equal evidence indicators within that dimension. An indicator receives credit only when the described checks actually exist. These dimensions are diagnostic and are deliberately independent of the original twelve-gate launch denominator.

| Dimension | Verified indicators | Open indicators | Score |
|---|---|---|---:|
| Web platform | Build, lint, SEO, responsive flagship, public liveness | Hosted candidate smoke | 8.3/10 (5/6) |
| Backend | Scoped API, booking, task/outbox, intake and role-tested workflows, revision fencing | Hosted integrated workflow | 8.3/10 (5/6) |
| Intelligence functional | Grounded fixture quality, exact retrieval, multilingual coverage, scoped context, API compatibility, approval controls, governed execution | Live grounded inference | 8.8/10 (7/8) |
| Database | Complete replay, seeded forward upgrade, retrieval/grants, read-only catalog reconciliation | Hosted backup and lock rehearsal, approved execution | 6.7/10 (4/6) |
| Security | Role checks, workspace scope, PQC, privacy, credential scanning | Hosted policy drift, historical and ongoing revocation | 7.1/10 (5/7) |
| Reliability | Durable rejection, idempotent retry, schedule, worker/lease fencing, approval recovery, concurrent edit guard | Inbound recovery before durable record, live receipts | 7.5/10 (6/8) |
| Android | Shared tests, isolated Debug build, local API contract | Signed device sync, real push | 6.0/10 (3/5) |
| Commercial | Entitlement transitions, trial and pricing, usage, signed event and webhook fixtures | Live merchant settlement, live billing lifecycle | 6.7/10 (4/6) |
| Production operations | Serving identity, migration and rollback plan, local operational evidence | Hosted preview, hosted monitoring drill, candidate SHA-linked delivery, capacity proof | 4.3/10 (3/7) |
| Native acceleration | Windows and Linux parity evidence, bounded native input behavior, missing-addon fallback, governed shadow effects | Windows and Linux absolute performance budgets, repeatable end-to-end advantage | 6.3/10 (5/8) |

**Overall launch readiness is 3/12 (2.5/10) on the original gate denominator.** Public liveness, clean build/static checks, and the dependency/security baseline passed. Nine other mandatory gates remain open, including SHA-linked delivery, hosted security and workflow checks, live integrations, device validation and operations. The 9.7/10 target is unmet. Native acceleration requires independent owner approval before production activation. [Original gate matrix](ACCEPTANCE_MATRIX.md)

## Release steps remaining

1. Review the exact local candidate and current evidence. Establish an isolated, protected preview with a confirmed zero-cost binding and synthetic database.
2. Recheck current hosted catalog, backup/restore, migration hashes, prior deployment compatibility, and representative lock timing. Approve and execute the exact reviewed forward batch only in a separately authorized window.
3. Verify the hosted candidate on Node 24.x, synthetic authenticated workspace journey, RLS and API scope, queue/cron behavior, edge contracts, monitored operation and rollback.
4. Exercise approved live operational channel, Gemini/NVIDIA inference, calendar, Resend and Creem with owner-approved synthetic accounts, scopes and quotas. Verify live receipts and settlement.
5. Complete signed Android device sync and FCM, and the independent macOS/Xcode iOS checks. Complete operational and accessibility signoff.
6. Obtain a separate production promotion decision for the TypeScript candidate. Keep the previous deployment available and follow the documented smoke and rollback sequence.

[Feature matrix](FEATURE_VERIFICATION_MATRIX.md) · [Hosted plan](HOSTED_VERIFICATION_PLAN.md) · [Deployment and rollback](DEPLOYMENT_AND_ROLLBACK_RUNBOOK.md) · [External dependencies](EXTERNAL_DEPENDENCY_STATUS.md) · [Owner actions](OWNER_ACTIONS.md) · [Recovery](RECOVERY_AND_RESUME.md)

## Hosted acceptance follow-up

Read-only authenticated CLI checks reconfirmed GitHub main cfac205, Vercel production deployment dpl_GcBjZoaBv2frUAtXqURZEK5nBQuu, Node 24.x, and 34 hosted database migration versions. The latest CI Check on production main failed its Android download test. Local candidate repair passed the relevant earlier test. No candidate CI or hosted preview is yet verified. Vercel reported no preview variables. An isolated synthetic database and safe provider/job configuration remain unidentified.

The isolated Android fixture completed an offline wrapper rebuild and shared test task, with output artifact and device checklist recorded separately. The original twelve gate results remain 3 PASS and 9 BLOCKED, or 2.5/10. Hosted application, live provider and physical-device scores are unverified. [Phase 0 gates](HOSTED_ACCEPTANCE_PHASE0.md) · [Hosted evidence](HOSTED_VERIFICATION_EVIDENCE.md) · [Android](ANDROID_DEVICE_VERIFICATION.md) · [Owner actions](OWNER_ACTIONS.md)

## Live domain and synthetic workspace verification

The canonical domain now serves deployment dpl_6YXRnUtp7WPkSpzrZXu4WHFEJkYy at commit 8f9e0599e8095be2c04ccb88af5c951ad2b55b4e. Four of the original 12 release gates pass, or 3.3/10. Synthetic production login, dashboard navigation, inactive workflow revision fencing, workspace isolation, task and AI specialist persistence, SQL knowledge publication, retrieval and one completed outbox event have been verified. The knowledge record was published through an RPC with no embedding; production ingestion and paid inference are open. The synthetic account, workspace and test records remain in the production project, with the account password generated and rotated locally without disclosure. [Detailed evidence](PRODUCTION_VERIFICATION_FINAL.md) · [Gate decisions](PRODUCTION_ACCEPTANCE_FINAL.md)
