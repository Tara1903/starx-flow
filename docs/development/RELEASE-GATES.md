# Release gates

| Original gate | Current evidence |
|---|---|
| Public site and basic liveness | Baseline pass. New branch stays local. |
| Clean web build and configured static checks | Local clean install, Next build, lint and type checks passed. |
| Working CI and reproducible SHA-linked deploy | CI definitions updated. Remote release run is open. |
| Complete signed-in tenant journey | Fixture browser checks and direct migration tests, with real channel and hosted account verification open. |
| Tenant, identity and secret isolation | Scoped roles, workspace preference and database restrictions checked locally. Hosted policy drift and historical revocation remain open. |
| Durable primary booking and verified settlement | Local atomic booking and signed workspace-owned Polar order and lifecycle fixtures passed. Live subscription purchases and tenant deposit settlement require separate authorized sandboxes. |
| At least one approved live operational channel | Signed Resend staff intake and durable staff reply passed provider fixtures and local PostgreSQL transactions. Hosted verification needs the dedicated receiving account, recipient and webhook configuration. |
| Supported AI and job reliability | Model fixtures, atomic workspace AI admission with quota handoff, and local queue budget, persistence and retry cases passed. Live inference and provider dispatch remain open. |
| Migration reproducibility and recovery | 39 migrations applied in a local compatibility replay with btree_gist. Native Supabase replay and restore remain open. |
| Dependency and security baseline | Both npm graphs clear. Other security controls still require deployed verification. |
| Supported mobile releases and secure sessions | Android debug build passed. Signed release, real session and iOS testing remain open. |
| Operational response, accessibility and scale | Browser regressions and local queue handback measurements passed. Public pages no longer request the Meta connection SDK. Hosted operations and capacity evidence remain open. |

The original denominator remains 12. Gates without their required evidence receive no additional credit.

[Original gate definitions](../audit/MASTER-AUDIT-REPORT.md#readiness-gates) · [Exact owner inputs](OWNER-ACTION-REQUIRED.md)
