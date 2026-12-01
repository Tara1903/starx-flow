# Release gates

| Original gate | Current evidence |
|---|---|
| Public site and basic liveness | Baseline pass. New branch stays local. |
| Clean web build and configured static checks | Local `npm ci --ignore-scripts` (108 packages, 0 vulnerabilities), Next 16.4.6 production build (156 static/dynamic units), lint (312 UI files, 0 violations), 22 SEO checks, and 10 integrity checks passed. |
| Working CI and reproducible SHA-linked deploy | CI definitions updated. Remote release run is open. |
| Complete signed-in tenant journey | Fixture browser checks and direct migration tests, with real channel and hosted account verification open. |
| Tenant, identity and secret isolation | Scoped roles, workspace preference and database restrictions checked locally. Hosted policy drift and historical revocation remain open. |
| Durable primary booking and verified settlement | Local atomic booking and signed workspace-owned Polar order and lifecycle fixtures passed. Live subscription purchases and tenant deposit settlement require separate authorized sandboxes. |
| At least one approved live operational channel | Signed Resend staff intake and durable staff reply passed provider fixtures and local PostgreSQL transactions. Hosted verification needs the dedicated receiving account, recipient and webhook configuration. |
| Supported AI and job reliability | Model fixtures, atomic workspace AI admission with quota handoff, and local queue budget, persistence and retry cases passed. Live inference and provider dispatch remain open. |
| Migration reproducibility and recovery | 45 migrations applied cleanly in local PostgreSQL (`PGlite` + `btree_gist`) compatibility replay (`test-migration-replay.mjs`), plus intake RLS and mobile push schema tests. Hosted Supabase migration execution and backup restore remain open. |
| Dependency and security baseline | `npm ci --ignore-scripts` clean (`0` vulnerabilities); `scan:secrets` checked 1069 tracked files (0 exposed secrets). Hosted security & key rotation remain open. |
| Supported mobile releases and secure sessions | Android `:shared:testDebugUnitTest` (3/3) and `:composeApp:assembleDebug` passed with workspace-scoped offline mutation outbox and push notification lifecycle. Device testing, release signing, and macOS/Xcode iOS build remain open. |
| Operational response, accessibility and scale | Browser regressions and local queue handback measurements passed. Public pages no longer request the Meta connection SDK. Hosted operations and capacity evidence remain open. |

The original denominator remains 12. Gates without their required evidence receive no additional credit.

[Original gate definitions](../audit/MASTER-AUDIT-REPORT.md#readiness-gates) · [Exact owner inputs](OWNER-ACTION-REQUIRED.md)
