# Hosted acceptance phase 0

The immutable original gate definitions and denominator are in [release gates](../../development/RELEASE-GATES.md). The existing [acceptance matrix](ACCEPTANCE_MATRIX.md) retains the original requirements, prior implementation evidence and open conditions. No criteria changes are proposed. All twelve are launch gates.

| Order | Gate | Decision | Remaining dependency |
|---|---|---|---|
| 1 | Public liveness | PASS | Recheck production and preview at release |
| 2 | Clean build/static checks | PASS | Bind tested source to hosted candidate |
| 3 | SHA-linked CI/deploy | BLOCKED | Reauthenticate Vercel, isolate preview and run candidate CI |
| 4 | Signed-in journey | BLOCKED | Synthetic hosted accounts, isolated database and approved delivery |
| 5 | Tenant/identity/secret isolation | BLOCKED | Hosted policies, revocation and scoped preview verification |
| 6 | Booking and settlement | BLOCKED | Approved merchant/test provider and isolated accounts |
| 7 | Live operational channel | BLOCKED | Approved recipient, provider and webhook cycle |
| 8 | AI and job reliability | BLOCKED | Approved inference and hosted worker/receipt evidence |
| 9 | Migration and recovery | BLOCKED | Reconnect Supabase, current backup, schema rehearsal, authorized migration |
| 10 | Dependency/security baseline | PASS | Existing local scan and installation evidence |
| 11 | Mobile releases/sessions | BLOCKED | Physical Android device, push and macOS/iOS |
| 12 | Operations/accessibility/scale | BLOCKED | Hosted metrics, response drill, field accessibility and capacity |

Execution order is restore read-only access, establish isolated preview and schema, rehearse candidate and providers, perform device and operational checks, then request explicit production migration and promotion authorization. The local candidate source is 8f9e0599 and evidence checkpoint e4ec74d. No fresh hosted production verification is asserted.
