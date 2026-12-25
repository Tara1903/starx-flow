# 11 — External Dependencies & Owner Decisions Required (M00 Gate)

## Decisions Approved by Owner (2026-12-25)
| ID | Status | Binding Decision |
|---|---|---|
| **D-701** | **APPROVED** | Base commit **`9f1aadc592efb6b0af9498e040a8841b8be266b6`**, isolated worktree `C:/Web Apps/starx-flow-phase7` (`feat/phase-7-native-kmp`), M00 `466107b`, maintain `UPSTREAM_DEPENDENCY_MANIFEST.md`. No merge/prod deploy. |
| **D-702** | **APPROVED** | Evolve existing `mobile/` KMP workspace with component-level legacy audit (`Reusable`, `Refactorable`, `Replaceable`, `Obsolete`, `Security-sensitive`). |
| **D-703** | **APPROVED** | Migrate to **Room KMP + DataStore** where supported (platform adapters elsewhere), strict `(user_id, organization_id)` isolation, encryption, zero secrets in prefs/DB. |
| **D-704** | **APPROVED** | Android **`minSdk = 29`**, latest compatible installed compile/target SDK, tiered adaptive optical graphics (AGSL 33+, RenderEffect 31–32, Canvas 29–30). |
| **D-705** | **APPROVED** | **Creem** is the sole active Merchant of Record (Polar permanently retired `HTTP 410`). Zero Polar restoration. |
| **D-706** | **APPROVED (local only)** | Minimal additive backend contracts in Phase 7 worktree (zero prod apply): durable 8-char alphanumeric OTP cooldown/rate limit, org-scoped dashboard agent summary & agg, TV QR/device-code pairing, Watch approval nonce/replay protection, device/session list + remote revocation, versioned mobile/sync contracts. |
| **D-707** | **CONDITIONALLY APPROVED** | Free SDK/AVD downloads **on demand only** after checking disk space; one heavy workload at a time; pin JDK 17; throttle Gradle workers/memory; stop idle daemons/emulators. Use S22 & TCL TV when connected without blocking unrelated milestones. |
| **D-708** | **APPROVED** | Hybrid testing: local PG17/PGlite synthetic fixtures + isolated non-prod env flavors. Zero prod credentials/customer data in routine tests. |

## External Items Remaining Out-of-Scope / Optional Cost
- Google Play Console developer account / Apple Developer Program / EV Windows code-signing cert / paid macOS cloud runners: **NOT purchased, NOT required for local ₹0 Phase 7 dev.**
- Real ChromeOS device & real Linux GUI machine: unavailable locally right now (needed before claiming `runtime-verified` on those two).
- Separate pre-existing prod gates (Phase 5.2/5.3 temp-IO incident `6.52–6.65 GiB/day`, hosted migrations `80 → 84`, Meta live onboarding): tracked independently, untouched by Phase 7 M00.
