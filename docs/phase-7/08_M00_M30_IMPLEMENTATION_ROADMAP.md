# 08 — M00–M30 Implementation Roadmap & Dependency Graph

**No calendar launch promises.** Jan 1, 2027 is an aspirational target, **not** an engineering commitment for 13 native device categories. Sequence strictly follows dependencies; parallelize only independent tasks after M02.

```text
M00 (Plan + Approval) -> M01 (Contracts) -> M02 (KMP Foundation)
  -> M03 (StarX Liquid + Live Optical Prototype GATE)
  -> M04 (Adaptive Shell) -> M05 (Auth/8-char OTP) -> M06 (Workspaces/Entitlements)
  -> M07 (Offline/Room KMP/Outbox) -> M08 (Realtime/Background)
  -> Feature Verticals: M09 -> M10 -> M11 -> M12 -> M13 -> M14 -> M15 -> M16 -> M17 -> M18 -> M19 -> M20 -> M21
  -> Platform Delivery: M22 (Android Phone/Tab/Fold + Wear + TV), M23 (Windows/Linux + ChromeOS), M24 (Apple source-ready)
  -> Gates: M25 (Security/Isolation) -> M26 (Perf/Battery) -> M27 (E2E/Regression) -> M28 (Packaging/CI) -> M29 (Independent Audit) -> M30 (Owner Handover)
```

| Milestone | Key Deliverables | Hard Gate / Blocker |
|---|---|---|
| **M00** | This 14-doc package + host probe + worktree `feat/phase-7-native-kmp` | **STOP — Owner Approval Required** |
| **M01** | Typed contract matrix, Creem/OTP/summary/pairing additive proposals, isolated test-tenant harness | Approved ADR-001..007 |
| **M02** | Pinned version catalog, Gradle JDK 17 lock, Room KMP/DataStore (or ADR-002 choice), DI/MVI, env-flavored config | Clean `:shared`/`:android`/`:desktop` build |
| **M03** | Tokens, Light/Dark/System, Design Lab, **live AGSL & SKSL refraction prototype** vs blur-only baseline | Captured proof + frame timing |
| **M04** | Adaptive shell (`<600..>=1600dp`), deep links, keyboard/shortcuts, state preservation | Navigation/back/focus tests |
| **M05** | 8-char alphanumeric OTP, GoTrue exchange, PKCE S256 browser OAuth, hardware/OS secure storage, refresh mutex | Deny/replay/race tests |
| **M06** | Multi-workspace switcher, RBAC, Creem entitlements, stale-session guard | Cross-tenant negative tests |
| **M07** | `(user_id, organization_id)` cache, `/api/mobile/v1/sync`, durable outbox allowlist, recovery | Crash/conflict/revocation tests |
| **M08** | Realtime signal client + progressive backoff + gap reconciliation + WorkManager | Disconnect/dedup/order tests |
| **M09–M21** | Full Business OS, Inbox, CRM, Calendar, Orders/Creem Billing, Workforce, Autopilot, Intelligence/KB, Automation, Connect, Analytics, Settings/GDPR, Notifications/Command/Continuity | Feature + negative + both-theme UI tests |
| **M22** | Phone/Tablet/Foldable + Wear OS + Android TV (10-ft D-pad, read-only, QR pairing) | AVDs (`tablet`/`fold`/`wear`/`tv`) + physical S22/TCL if attached |
| **M23** | Windows installer (x64), Linux package (WSL2 build; GUI VM needed for runtime proof), ChromeOS notes | Real ChromeOS & Linux GUI access for full runtime claims |
| **M24** | iPhone, iPad, macOS, Apple Watch (SwiftUI), Apple TV (SwiftUI) **source-ready** + Xcode/CI/signing runbook | Native Apple compile/runtime **deferred** |
| **M25–M27** | Threat-model tests, secret/SBOM scan, perf/battery benchmarks, E2E/visual/a11y regression | 0 C/H defects, real benchmark data |
| **M28–M30** | Reproducible APKs/Windows/Linux artifacts + SHA-256, independent audit, final scorecard & handover | Owner merge/release authorization |

**Rough Effort Estimate (Single Senior Agent, Serial on 16 GB Host):** Foundation + Prototype (M01–M08): high iteration; Full 13-feature Parity (M09–M21): largest body; Ecosystem + QA (M22–M29): requires extra AVDs/hardware. Not compressible to 6 days (Jan 1, 2027) without cutting scope.
