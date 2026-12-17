# Proposed architecture decisions

| Classification | Decision and rationale |
|---|---|
| Mandatory | Preserve the 3.1 HTTP, Kotlin, tenant, consent, provider and durable-action behavior. Use the frozen TypeScript reference for differential testing. PostgreSQL stays authoritative for current access, version visibility, leases and side effects |
| Mandatory | Keep TypeScript as the release default. Pure fallback may replay computation. Workflow fallback uses receipt and reservation state and cannot replay an ambiguous effect |
| Mandatory | Build a reproducible measurement harness before functional change. Record algorithm, boundary, database and simulated provider time independently |
| Evidence-dependent | Improve exact retrieval first. Start with selective versus broad plans and duplicate round trips. Evaluate safe predicate pushdown, ranked key projection, prepared values and index candidates in a disposable schema. Each accepted SQL change gets a forward migration or a reversible query path after full results and live authorization semantics match |
| Evidence-dependent | Improve Rust and TypeScript computation on the measured hot paths. Keep the public call shape while testing fewer scans, fewer conversions and early termination with the same ordered results. Compare per-module improvement against the better of the 3.1 runtimes |
| Experimental | Measure typed arguments, Buffer or batched native submission behind the existing internal mode seam. Test cancellation, ownership and backlog before considering retention. Continue with the current JSON protocol if its measured savings are immaterial |
| Experimental | SIMD, bounded native parallelism, thin or fat LTO and portable build profiles. Release must load on both tested targets. Require runtime feature checks and a scalar fallback for any CPU-specific path. Reuse existing installed tools |
| Evidence-dependent | Start incremental caching with within-request sharing of pure values. A cross-request process cache requires demonstrated improvement, workspace and visibility isolation, revisioned keys, current authorization before serving, expiration, explicit invalidation and measured capacity |
| Evidence-dependent | Retain the current prompt by default. Compare quality, token usage, model-turn count and TTFT before proposing a change. Mandate separate authorization for an externally observable contract change |
| Evidence-dependent | Adaptive routing is an opt-in per-engine decision table derived from repeatable crossover tests. Inputs include size, engine and bounded capacity plus addon health. The initial design has no per-request tuning or customer-specific selection |
| Deferred | Hosted deployment, real provider traffic, auto-confirmation of external calendar reschedule without a reliable correlation contract, iOS verification on a Windows-only host and production activation |
| Rejected | Early unordered candidate cutoff, production benchmark queries, customer data fixtures, unbounded cache or queue, unsafe Rust solely for performance, paid infrastructure and blind retry after an ambiguous external dispatch |

## Rollback approach

Keep each accepted performance change in a separate local checkpoint. Disable opt-in routing and shadow flags to restore the reference path. Disable caches and clear only versioned new entries. For accepted additive SQL, verify both a clean replay and upgrade from the preserved 3.1 fixture. Keep runtime entry points compatible during rollout and prepare a forward reversal for SQL behavior. Retain approval records and receipts through rollback. Existing external operations stay subject to reconciliation.

## Implemented decisions

- A configured write must return a durable acknowledgement. A transport failure leaves the caller with a retryable or reconcilable failure. Retrying with the original idempotency key delegates the commit decision to PostgreSQL. Only an unconfigured test process can use the in-memory fixture.
- Keep the existing JSON N-API boundary. The measured Windows reference spent about 0.084 ms in native JSON parsing and serialization versus 1.454 ms in extraction. Typed Rust entity attributes reduce materialization inside the kernel without changing the JS boundary.
- Start independent context reads together. Start dependent CRM reads only after the workspace-scoped lead is found. Use the existing authorized legacy owner path for unassigned records. Public context excludes CRM.
- Retain full text search behavior. Narrow rank-before-projection and custom planning remain experiments. The large-corpus tail gain did not meet the absolute budget and the narrow projection regressed several small-corpus paths.
- Retain the existing prompt, provider contract and per-engine runtime controls. The current native crossover, resource evidence and local-only simulation do not justify a new router, a cross-turn cache or production promotion.
