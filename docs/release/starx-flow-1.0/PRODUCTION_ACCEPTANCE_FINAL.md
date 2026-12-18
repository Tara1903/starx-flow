# Production acceptance decisions

Original denominator and requirements remain unchanged. PASS requires the original evidence tier. BLOCKED means required evidence remains unavailable.

| Gate | Decision | Current evidence or remaining requirement |
|---|---|---|
| Public site and basic liveness | PASS | Canonical domain maps to Ready candidate and public pages and health respond. |
| Clean web build and configured static checks | PASS | Candidate CI passed, production build succeeded and local required suites passed. |
| Working CI and reproducible SHA-linked deploy | PASS | GitHub main 8f9e059, successful CI and Vercel build log identifies same commit. |
| Complete signed-in tenant journey | BLOCKED | Synthetic login, onboarding and navigation verified. Full hosted provider-backed lifecycle remains open. |
| Tenant, identity and secret isolation | BLOCKED | Synthetic foreign workspace rejected and local security suites passed. Hosted policy drift and session revocation remain open. |
| Durable primary booking and verified settlement | BLOCKED | Appointment list and local booking fixtures pass. Live authorized settlement remains unverified. |
| At least one approved live operational channel | BLOCKED | No live send/receive cycle approved within zero-charge and no-customer constraints. |
| Supported AI and job reliability | BLOCKED | Pure compute, SQL publication, retrieval and completed synthetic outbox event passed. Live inference and provider receipt recovery remain open. |
| Migration reproducibility and recovery | BLOCKED | 12 migrations applied and recorded. Fresh backup/restore and hosted rollback compatibility remain unverified. |
| Dependency and security baseline | PASS | Local dependency and scanner checks passed, candidate CI passed. |
| Supported mobile releases and secure sessions | BLOCKED | Isolated Android Debug build exists. Physical device, push and iOS remain open. |
| Operational response, accessibility and scale | BLOCKED | Limited browser, logs and latency observations. Hosted capacity, response drill and accessibility signoff remain open. |

Four of twelve gates pass, or 3.3/10, against the unchanged 9.7/10 target. [Production verification](PRODUCTION_VERIFICATION_FINAL.md)
