# Release gates

| Original gate | Current evidence |
|---|---|
| Public site and basic liveness | Production domain health and robots returned 200 after promotion. |
| Clean web build and configured static checks | Local `npm ci --ignore-scripts` (108 packages, 0 vulnerabilities), Next 16.4.6 production build (156 static/dynamic units), lint (312 UI files, 0 violations), 22 SEO checks, and 10 integrity checks passed. |
| Working CI and reproducible SHA-linked deploy | GitHub `main` and Vercel production match `5a2b27f`. Vercel built the GitHub commit. See the deployment evidence. |
| Complete signed-in tenant journey | Two synthetic users signed in through local Supabase Auth. JWT sessions, reciprocal workspace isolation, and CRM, booking, billing, AI quota and mobile push checks passed against the local Data API. External channel verification remains open. |
| Tenant, identity and secret isolation | Scoped roles, workspace preference and database restrictions checked locally. Hosted policy drift and historical revocation remain open. |
| Durable primary booking and verified settlement | Local atomic booking, Creem Test Mode catalog/checkout verification, and signed workspace-owned Creem subscription lifecycle and invoice fixtures passed. Live subscription purchases and tenant deposit settlement require production Creem live mode and an approved merchant deposit provider. |
| At least one approved live operational channel | Signed Resend staff intake and durable staff reply passed provider fixtures and local PostgreSQL transactions. Hosted verification needs the dedicated receiving account, recipient and webhook configuration. |
| Supported AI and job reliability | Model fixtures, atomic workspace AI admission with quota handoff, and local queue budget, persistence and retry cases passed. Live inference and provider dispatch remain open. |
| Migration reproducibility and recovery | The owner approved local Supabase CLI and Docker for the recovery rehearsal. The encrypted production archive restored into a network-disabled local Supabase PostgreSQL container. Six batches applied and the billing batch rolled back on the two unresolved records. All seven applied in a separate local CLI stack with synthetic data. Production Storage had zero objects. A synthetic private object recovered byte-for-byte. Production execution remains gated. |
| Dependency and security baseline | `npm ci --ignore-scripts` clean (`0` vulnerabilities); `scan:secrets` checked 1069 tracked files (0 exposed secrets). Hosted security & key rotation remain open. |
| Supported mobile releases and secure sessions | Android debug build and the Gradle `OfflineSyncAndSessionTest` passed. Local Supabase verified server-only push registration and preferences. Device testing, release signing, and macOS/Xcode iOS build remain open. |
| Operational response, accessibility and scale | Browser regressions and local queue handback measurements passed. Public pages no longer request the Meta connection SDK. Hosted operations and capacity evidence remain open. |

The original denominator remains 12. Gates without their required evidence receive no additional credit.

All development and tests use local Supabase. The only production project is `iotuxpcqewdzvqzncpad`. Its use is limited to backups, read-only release preflight, authorized migrations, and controlled production smoke checks.

[Original gate definitions](../audit/MASTER-AUDIT-REPORT.md#readiness-gates) · [Exact owner inputs](OWNER-ACTION-REQUIRED.md)
