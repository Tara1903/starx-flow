# StarX Intelligence Engine 3.2 engineering report

**Interim Phase 0 report · owner decision pending**

The discovery phase reconciled the checkout with `216557e`, documented engine, workflow and authorization paths and re-ran the current release fixtures. TypeScript is the verified baseline for adoption comparisons. No performance candidate or production activation was attempted in Phase 0.

- The fresh Windows Rust large-fact p50 was 1.736–1.764 ms against 0.997–1.003 ms for TypeScript. Linux Rust was 1.708–1.812 ms against 0.813–0.856 ms for TypeScript. Both native platforms passed 304/304 in both fresh runs.
- Real PostgreSQL verified 85 migrations, durable approvals and receipts, and 9/9 retrieval. At 9,600 chunks, p95 remained 6.246–8.159 ms across all measured paths. The current observations confirm that broad server-side ranking and native kernel work are higher priorities than isolated boundary-crossing micro-optimizations.
- Fresh absolute times differed from 3.1 reports. The proposed evaluation locks payload, release build and order and records background and power conditions with independent repeats. The complete app and provider pipeline require their own controlled comparisons.

The plan prioritizes exact PostgreSQL retrieval and hot-kernel profiling, then tests native interface, bounded scheduling, caching and context candidates only when the measurements justify them. It retains TypeScript and prepared fallback paths until explicit promotion gates are met. The required hosted preview, external provider calendar reschedule reconciliation and iOS remain open.

The 9.7/10 target has no Phase 0 score. The final report will include optimized TS/Rust/SQL/adaptive before-and-after matrices, role and quality results, local and external verification status, benchmark variability, resource impact, changed files and release sequence. The proposal adds no engineering dependency or migration. No push, merge, deployment or production migration occurred.

[Approval roadmap](IMPLEMENTATION_ROADMAP.md) · [Baseline](BASELINE_BENCHMARKS.md) · [Acceptance criteria](ACCEPTANCE_CRITERIA.md) · [Risks](RISK_REGISTER.md) · [Recovery](RECOVERY_AND_RESUME.md)
