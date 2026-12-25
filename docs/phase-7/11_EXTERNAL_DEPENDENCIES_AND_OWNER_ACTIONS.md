# 11 — External Dependencies & Owner Decisions Required (M00 Gate)

## Decisions Required Before Starting M01–M30
| ID | Decision Needed | Recommended Option | Alternative |
|---|---|---|---|
| **D-701** | **Phase 7 Base Commit** | **`9f1aadc`** (`feat/phase-5.3-disk-io-efficiency` — includes Phase 5.2+6+5.3 verified contracts & UI fixes; zero prod changes) | `0058e54` (`origin/main` — misses Phase 6/5.2.2/5.3 endpoints) |
| **D-702** | **KMP Workspace Path (ADR-001)** | **Evolve existing `mobile/`** cleanly (reuses `StarXMark`, Firebase bridge, `local.properties`, APK download pipeline) | Create parallel `apps/native/` workspace |
| **D-703** | **Local Persistence (ADR-002)** | **Migrate to Room KMP + DataStore** with `(user_id, organization_id)` scoping | Retain `SQLDelight 2.0.2` (lower migration churn, deviates from spec §3) |
| **D-704** | **Android `minSdk` (ADR-003)** | **`minSdk = 29`** (Android 10 baseline per spec; API 33+ AGSL, API 31–32 RenderEffect, API 29–30 Canvas fallback) | Keep existing `minSdk = 26` (Android 8+) |
| **D-705** | **Authoritative Billing Provider** | Confirm **Creem** (active in repo; Polar returns `HTTP 410`) | N/A (Polar is retired) |
| **D-706** | **Minimal Additive Backend Changes (M01)** | Approve designing (local-only first, no prod apply yet): (a) durable 30s OTP cooldown/rate limit, (b) org-scoped `/api/mobile/v1/dashboard/summary` `agents` + RPC agg, (c) TV QR/device-code pairing, (d) Watch approval nonce, (e) device/session revocation | Strictly zero backend contract changes (limits TV pairing / Watch approvals / durable OTP cooldown) |
| **D-707** | **Target Test Hardware / AVDs** | Download `tablet`, `foldable`, `Wear OS`, `Android TV` AVD images on Windows host (free, ~10–15 GB disk — check `51.73 GB` free!) + optional physical `Samsung S22` / `TCL Android TV` USB/ADB access | Defer Wear/TV/Tablet runtime checks until connected |
| **D-708** | **Staging / Test Tenant Credentials** | Provide isolated non-production Supabase/test tenant config (env/flavor only — never commit secrets!) | Use local PG17/PGlite synthetic fixtures only |

## External Items Remaining Out-of-Scope / Optional Cost
- Google Play Console developer account / Apple Developer Program / EV Windows code-signing cert / paid macOS cloud runners: **NOT purchased, NOT required for local ₹0 Phase 7 dev.**
- Real ChromeOS device & real Linux GUI machine: unavailable locally right now (needed before claiming `runtime-verified` on those two).
- Separate pre-existing prod gates (Phase 5.2/5.3 temp-IO incident `6.52–6.65 GiB/day`, hosted migrations `80 → 84`, Meta live onboarding): tracked independently, untouched by Phase 7 M00.
