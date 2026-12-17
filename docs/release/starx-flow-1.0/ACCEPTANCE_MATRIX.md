# Acceptance matrix

The original denominator is 12. Phase 0 records inherited evidence and direct observations. Only final candidate checks earn new credit. [Original release gates](../../development/RELEASE-GATES.md)

| Original gate | Phase 0 evidence and required next check |
|---|---|
| Public site and liveness | Live homepage, pricing and health returned 200. Verify candidate desktop and mobile interaction states |
| Clean build and static checks | Prior SXIE production build exists. Rerun on the integrated candidate |
| SHA-linked delivery | Production alias points to main cfac205. Verify any future candidate deployment separately |
| Signed-in tenant journey | Prior synthetic tenant evidence. Rerun selected workspace, CRM, booking, intake and mobile |
| Tenant, identity and secrets | Prior RBAC and TCP isolation. Rerun on candidate and record hosted limitations |
| Booking and settlement | Local rehearsal plus prior test-mode evidence. Live merchant disposition separate |
| One approved live operational channel | Provider fixtures are available. Live approved channel needs evidence |
| AI and durable jobs | Prior TypeScript and TCP recovery. Reverify application boundaries |
| Migration and recovery | 85 local versions, 34 hosted versions. Rehearse exact incremental batch |
| Dependency and security | Verify scanner, npm, signed service boundaries and security suite |
| Mobile | Android shared and Debug history. Device and iOS require separate evidence |
| Operational response, accessibility, scale | Prior rendering and compute figures. Measure representative candidate paths |

Acceptance requires essential workflows and safety gates. Optional native performance has its own status.
