# Dependency map

| Workflow | Required local components | Hosted dependency |
|---|---|---|
| Sign-in and workspace | Next.js auth APIs, Supabase Auth, RLS, invitations and onboarding RPCs | Hosted Auth configuration and approved delivery channel |
| Customer turn | Receptionist input, scoped context, workspace knowledge, entitlements, provider gateway | Configured model quotas and approved channel |
| Durable action | Workspace event outbox, action ledger, leases, approval and receipt RPCs | 11 ordered migration versions plus existing cron identity and worker authorization |
| Mobile | KMP client, mobile v1, workspace membership, push device registration and delta sync | Approved Android object, FCM and physical-device QA |
| Billing | Creem catalog, entitlement resolution, webhook verification, workspace admission and replay guards | Production merchant values and provider verification |
| Public | Approved visual system, existing assets, representatives of interactive layouts | Serving Vercel alias, metadata and public traffic |
| Release | Verified commit, environment mapping, schema preflight and rollback | Production approvals, backup/recovery point, isolated preview binding |

The Vercel metadata inventory returned 88 names in the reported scope and no native-mode or preview entries. This is name-level evidence. Production values and preview connectivity remain outside that inventory.
