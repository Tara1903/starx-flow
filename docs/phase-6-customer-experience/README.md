# StarX Flow — Phase 6: Unified Customer Experience & Business OS Integration

> **Current Gate:** **`M00_M02_COMPLETE_AWAITING_OWNER_APPROVAL`**
> **Authorized Scope This Session:** M00–M02 planning and local read-only inspection ONLY. Zero application edits, zero production mutations, zero pushes/deploys, zero hosted DB queries.

## Baseline Handover Verified Against Repository Evidence
- **Repository:** `C:\Web Apps\starx-flow` (`Tara1903/starx-flow`)
- **Local `main` HEAD:** `47c01f5c79c10d52d81a48c6abc0b9ef8d39ebfb` (`docs(phase-5.1): record ledger 80 release...`, ahead of `origin/main` by 1 local docs commit)
- **Live Production (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, Tokyo `hnd1`)
- **Supabase (`iotuxpcqewdzvqzncpad`, `ap-northeast-1`, PG 17.6, Free):** Ledger `80` (`max_version = 20261223060000`)
- **Phase 5.1 Score:** `9.0 / 10` (24h quiet observation started `2026-12-23T12:15:32Z` — **MUST remain undisturbed until at least Dec 24, 2026, 17:45:32 IST** and owner review)
- **Open Phase 5.1 Items:** `+7.17 GiB/day` active temp IO root cause unresolved; `SCHEDULER_RETENTION_ENABLED=false`; `pg_net 0.20.0` (upgrade pending image >= `0.20.3`); Vercel dashboard filter/period unverified; distributed edge/WAF rate limiting pending before unrestricted public launch.
- **Additional Spend:** `₹0`.
- **External Dependencies:** Meta App Review pending (WhatsApp/Instagram/Messenger unapproved for public onboarding); official ChatGPT plugin publication postponed due to publisher verification.

## Document Index (27 Persistent Source-of-Truth Files)
| # | Document | Purpose |
|---|---|---|
| 1 | [README.md](./README.md) | Overview, baseline, gate status, and index |
| 2 | [REQUIREMENTS.md](./REQUIREMENTS.md) | Binding M00–M28 scope and non-negotiable constraints |
| 3 | [CURRENT_STATE_AUDIT.md](./CURRENT_STATE_AUDIT.md) | M00 code-evidenced findings across shell, stores, APIs, UI, and tech debt |
| 4 | [ROUTE_INVENTORY.md](./ROUTE_INVENTORY.md) | Complete inventory of all 75 `page.tsx`, 3 `layout.tsx`, and 257 API routes |
| 5 | [FEATURE_PARITY_MATRIX.md](./FEATURE_PARITY_MATRIX.md) | Reality classification of all 14 customer domains |
| 6 | [CUSTOMER_JOURNEYS.md](./CUSTOMER_JOURNEYS.md) | End-to-end flows & 5 representative business scenarios |
| 7 | [INFORMATION_ARCHITECTURE.md](./INFORMATION_ARCHITECTURE.md) | Target navigation, route unification, and Command separation |
| 8 | [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | Graphite/emerald tokens, fonts, themes, glass cleanup |
| 9 | [COMPONENT_INVENTORY.md](./COMPONENT_INVENTORY.md) | All 33 UI primitives, 26 dashboard components, 20 screens, gaps |
| 10 | [APPLICATION_ARCHITECTURE.md](./APPLICATION_ARCHITECTURE.md) | Shared `app/dashboard/layout.tsx`, workspace context, BFF aggregation |
| 11 | [INTEGRATION_MAP.md](./INTEGRATION_MAP.md) | Cross-module links, channel states, external adapters |
| 12 | [DATA_AND_API_CONTRACTS.md](./DATA_AND_API_CONTRACTS.md) | Canonical schema rules, Phase 5.1 RPC reuse, proposed endpoints |
| 13 | [AI_ASSISTANT_SPEC.md](./AI_ASSISTANT_SPEC.md) | Unified `AutopilotAssistant` scoped context & gateway safety |
| 14 | [BUSINESS_OS_SPEC.md](./BUSINESS_OS_SPEC.md) | Overview BFF, insights, approvals, cross-module drills |
| 15 | [SECURITY_MODEL.md](./SECURITY_MODEL.md) | Tenant isolation, direct-mutation elimination, Command boundary |
| 16 | [ENTITLEMENT_MATRIX.md](./ENTITLEMENT_MATRIX.md) | Canonical plans (`$0/$19/$29/$59/$99`), add-ons, gating UX |
| 17 | [PERFORMANCE_BUDGETS.md](./PERFORMANCE_BUDGETS.md) | Phase 5.1 preservation rules, bundle, RPC, Realtime budgets |
| 18 | [ACCESSIBILITY_PLAN.md](./ACCESSIBILITY_PLAN.md) | WCAG 2.2 AA remediation targets (`GlassSheet`, `GlassTooltip`, contrast) |
| 19 | [TEST_STRATEGY.md](./TEST_STRATEGY.md) | Unit, PGlite, schema-contract, Playwright authenticated & mobile tests |
| 20 | [RISK_REGISTER.md](./RISK_REGISTER.md) | Ranked risks, mitigations, owners |
| 21 | [IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md) | Dependency-ordered M03–M28 plan & effort estimates |
| 22 | [ACCEPTANCE_MATRIX.md](./ACCEPTANCE_MATRIX.md) | Weighted 9.7/10 rubric & blocking gates |
| 23 | [TASK_TRACKER.md](./TASK_TRACKER.md) | Live milestone tracker |
| 24 | [DECISION_LOG.md](./DECISION_LOG.md) | ADRs and explicit M02 owner decisions required |
| 25 | [RELEASE_RUNBOOK.md](./RELEASE_RUNBOOK.md) | Zero-downtime rollout, rollback, and CI gates |
| 26 | [RECOVERY_STATE.md](./RECOVERY_STATE.md) | Exact Git checkpoints & resumability instructions |
| 27 | [FINAL_ACCEPTANCE_REPORT.md](./FINAL_ACCEPTANCE_REPORT.md) | Pre-M03 planning summary (updated through M28) |
