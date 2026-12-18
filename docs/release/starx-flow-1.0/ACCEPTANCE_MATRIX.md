# Acceptance matrix

The original twelve equal release gates remain fixed. Credit requires evidence at the gate's original tier. Partial and unverified gates receive zero. The local candidate and the current serving production revision are distinct. [Original release gates](../../development/RELEASE-GATES.md)

| Original gate | Decision | Evidence and outstanding proof |
|---|---|---|
| Public site and basic liveness | Pass | Current public health, pricing and homepage returned 200. Desktop/mobile flagship browser interactions passed on 7Z3Bk-oA57U08PP00Gv_O before the narrowly scoped inbox repair. Responsive route sweep passed. |
| Clean web build and configured static checks | Pass | Lockfile install, production build, TypeScript/design lint, SEO and integrity suite passed. Final build xCbtTOPpFSN0mbNmzgzTf. |
| Working CI and reproducible SHA-linked deploy | Open | Production is cfac205. No deployment or remote CI run of the local candidate. |
| Complete signed-in tenant journey | Open | Final synthetic interactions 49/49, scope suite 8/8, primary receptionist and booking journey, and real PostgreSQL scope checks. Actual hosted signed-in account lifecycle and provider delivery remain open. |
| Tenant, identity and secret isolation | Open | Local role/access, PQC, privacy, RLS and bundle checks. Hosted policy consistency and active-session revocation unverified. |
| Durable primary booking and verified settlement | Open | Scoped, atomic booking and test payment event fixtures. Live merchant and deposit settlement unverified. |
| At least one approved live operational channel | Open | Signed email and Website Chat fixture cycles. Approved live send/receive cycle outstanding. |
| Supported AI and job reliability | Open | Durable scheduling, fencing, rollback, retry, recovery and grounded fixtures. Live inference and dispatch remain open. |
| Migration reproducibility and recovery | Open | All 86 local migrations and exact 12-forward synthetic upgrade rehearsed. Current hosted backup, representative locks and reviewed migration execution remain open. |
| Dependency and security baseline | Pass | Verified lockfile install, zero npm-reported vulnerabilities, local security fixtures (40/40), credential scanning and final client-bundle pattern scan. |
| Supported mobile releases and secure sessions | Open | Eleven shared Android tests, isolated Debug build and local push contracts. Signed device operation and iOS remain open. |
| Operational response, accessibility and scale | Open | Responsive/browser testing, latency and replay measurements. Hosted capacity, monitoring response and field accessibility signoff remain open. |

The original gate denominator is 12. TypeScript is the release default. Optional native acceleration is independently evaluated.

**Observed launch gate score: 3/12, or 2.5/10.** The other nine mandatory gates remain open at their original evidence tier. Local synthetic results are counted in the diagnostic engineering scores and do not award hosted or live gate credit.
