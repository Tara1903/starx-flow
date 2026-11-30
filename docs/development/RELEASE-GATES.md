# Release gates

| Original gate | Current evidence |
|---|---|
| Public site and basic liveness | Baseline pass. New branch stays local. |
| Clean web build and configured static checks | Local clean install, Next build, lint and type checks passed. |
| Working CI and reproducible SHA-linked deploy | CI definitions updated. Remote release run is open. |
| Complete signed-in tenant journey | Fixture browser checks and direct migration tests, with real channel and hosted account verification open. |
| Tenant, identity and secret isolation | Scoped roles, workspace preference and database restrictions checked locally. Hosted policy drift and historical revocation remain open. |
| Durable primary booking and verified settlement | Local atomic booking passed. Deposit settlement requires a compatible sandbox and merchant relationship. |
| At least one approved live operational channel | Signed Resend staff intake passed a provider fixture and local PostgreSQL transaction. Hosted verification needs the dedicated receiving account, recipient and webhook configuration. |
| Supported AI and job reliability | Fixture evidence for approved source paths. Live model access and queue operations remain open. |
| Migration reproducibility and recovery | 26 migrations applied in a local compatibility replay with btree_gist. Native Supabase replay and restore remain open. |
| Dependency and security baseline | Both npm graphs clear. Other security controls still require deployed verification. |
| Supported mobile releases and secure sessions | Android debug build passed. Signed release, real session and iOS testing remain open. |
| Operational response, accessibility and scale | Baseline coverage plus local checks. Hosted operational and capacity evidence remain open. |

The original denominator remains 12. Gates without their required evidence receive no additional credit.

[Original gate definitions](../audit/MASTER-AUDIT-REPORT.md#readiness-gates) · [Exact owner inputs](OWNER-ACTION-REQUIRED.md)
