# Verification evidence

Wave 1 evidence remains in the [previous engineering report](../intelligence-engine-v3/FINAL_ENGINEERING_REPORT.md). Phase 3.1 evidence is in `evidence/`.

| Gate | Verified result |
|---|---|
| Web | `npm ci` installed 107 packages. Lint and production build `JFm0PBBpSnfKlQZ4ONVNy` passed, with 226 generated entries |
| Public and dashboard | SEO 28/28, 408 built artifacts. Chromium rendered the homepage, verified the anonymous dashboard redirect and exercised the compute and approval-access boundaries |
| Data and security | Integrity 10/10, RBAC 40/40, database security 10/10, PQC 20/20, privacy export and erasure passed |
| Product contracts | Billing entitlements 27/27, commercial architecture 12/12, Creem compliance 25/25 and lifecycle, admission, durable usage, workspace analytics and fleet passed |
| Intelligence | Frozen reference, mobile API contracts, 8/8 industry evals, 12 E2E adversarial paths, concurrency and crash recovery passed |
| PostgreSQL | 85 migrations under local Auth and extension shims, TCP tests, dormant approval recovery, receipt settlement, booking series, follow-up atomicity and 9/9 retrieval correctness |
| Rust | Formatting, 2/2 Rust unit tests, all-targets Clippy and 304/304 native differential checks on each platform. Rust Anything 6.1.0 analyzed the same five frozen sources using the local CLI |
| Native runtime | Windows HTTP, traced Linux artifact, packaged Linux HTTP and explicit missing-addon fallback. Each native or shadow process had one addon load when configured and zero when missing |
| Android and iOS | Android shared Gradle reran 16 tasks and passed 11/11 tests with the Kotlin compiler fallback. iOS was unavailable on Windows |

The existing SXIE E2E and concurrency suites caught an over-restrictive conversation-ID validation on internal simulated action calls. UUID validation now applies to the durable conversation boundary and both original suites passed their reruns. The cross-platform trace verifier was also corrected to handle Windows separators during Linux artifact replay. Evidence records observed fixture behavior only.

[TCP evidence](evidence/postgres-replay-and-approvals.txt) · [Build manifest](evidence/linux-artifact-manifest.jsonl) · [Windows HTTP](evidence/http-windows-final.jsonl) · [Linux HTTP](evidence/http-linux-final.jsonl) · [Linux fallback](evidence/http-linux-fallback.jsonl) · [Simulated workflow](evidence/workflow-simulated-windows.jsonl)
