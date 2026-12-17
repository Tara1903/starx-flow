# Security and correctness verification matrix

| Boundary | Required invariant | Planned evidence |
|---|---|---|
| Workspace and Supabase | Gateway membership and selected workspace match. RPC RLS and effective grants enforce scope. Revocation takes effect on the next affected read or action | Run separate TCP sessions and application admin, member, customer and sibling fixtures. Include stale token, concurrent role change, stale cached result and service-only function privilege checks |
| Knowledge | Active authorized current version only. Audiences, conflict flags and tie order preserved. Erasure or deletion removes reusable data | 9/9 existing retrieval, expanded multilingual, misspelled, ties, duplicates, stale/archived/unpublished/deleted cases and relevance judgments. Test conflicting sources and RLS under equivalent SQL |
| Native references and bounds | Stable structures, deterministic pure output, safe lengths and UTF behavior. Correct default and runtime fallback. No raw untrusted text in diagnostics | 304/304 per platform, property/fuzz testing on local boundary, malformed payload, size overflow, stop/deadline and addon failure tests. Retain the coding safety and dependency review |
| Model and context | User instructions cannot override trusted policy. Consent, access, context and tool constraints survive budget trimming. No duplicate model/effect attempts across cancellation | Grounded golden tests, conflicting and missing facts, policy and tool choice, handoff, safety and continuity. Provider simulations for timeout, retry, cancellation, malformed replies and ambiguous provider outcomes |
| Approval and side effects | Immutable, encrypted proposals. Recheck policy, requester and reviewer. At most one dispatch reservation. CAS and lease fences prevent stale settlement | Actual TCP restart, expiry, rejection, concurrent reviewers, revoked permissions, rollback, deduplicated event, crash before and after receipt, blocked blind redispatch and scoped audit |
| Message, bookings and calendar | Receipt identity matches tenant and action. StarX booking commit separate from external success. Provider reschedule requires reliable correlation | Fixture local receipt, duplicate/out-of-order and ambiguous external outcome, reconciliation/manual control. No exactly-once provider claim from local transaction evidence |
| Cache and resource limits | Explicit ownership, version, authorization, eviction, bounded body/queue and observable rejection. No sensitive cache or logs | Stampede, tenant collision, revocation, TTL, policy update, erasure, restart, saturation and long-run memory tests |
| Privacy, credentials and operations | Owner dotenv excluded from fixtures, no production writes, safe log output, retained user index and immutable audit | Secret scan via isolated task index, existing privacy export and erasure suites, scoped benchmarks, build and migration replay |
| API and clients | Preserve HTTP contracts and Android/iOS integration | Existing contract fixtures, browser regressions, KMP shared and Android build. iOS requires macOS/Xcode. Hosted preview requires separate authorization |

Defensive tests use synthetic fixtures. Security and correctness failures block the affected route even when performance improves.

## Post-approval local verification

| Boundary | Observed result |
|---|---|
| Durable enqueue | Configured transport outage, transaction rollback, terminated backend, lost commit acknowledgement, fresh-process retry, payload conflict and single claim/settlement verified through authenticated TCP. |
| Context | Exact selected workspace filter applied before reading a lead. Foreign and public contexts returned no CRM dossier or customer memories and performed no dependent customer-record reads. |
| Native | 316/316 deterministic cases on Windows and Linux. The fixture exercises selected-workspace authorization, shadow and fallback. |
| Retrieval | Full ordered field comparison retained across all three experimental RPC paths. Exact production ranking remains on the verified 3.1 SQL path. |
| Deployment boundaries | Live provider operation, iOS and hosted compatibility remain separate gates. |

The final TCP retest exercised the real scoped background worker after workflow enqueue. PostgreSQL committed one task and one successful settlement. Losing the transport acknowledgement surfaced a storage error. The worker did not issue a second settlement, a new process claimed no completed work, and a sibling workspace event stayed unclaimed. [Worker recovery](evidence/final-outbox-tcp.txt)
