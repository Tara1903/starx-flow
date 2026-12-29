# StarX Flow Phase 7, Stage 3 — Requirements & Scope

**Authorized:** 2026-12-28 (IST) — local implementation only (`f2f48b95` on `feat/phase-7-native-kmp`).  
**Prohibited:** Production DB changes, production deployments, remote pushes, merges, paid infrastructure (`₹0`), Electron/WebView substitutions, optical degradation of StarX Liquid V3.1, weakening Stage 2.6 security invariants.

## 1. Non-Negotiable Quality Targets
- Preserve exact StarX Liquid V3.1 optical spec: Transparency `100%`, Thickness `57%`, Refraction `70%`, Reflections `35%`, Spatial Depth `75%`, Liquid Transform `85%`, Motion Speed `65%`, Elasticity `25%`.
- Preserve all **13 exact device categories**: Android phone/tablet/foldable, iPhone, iPad, Windows, macOS, Linux, Chromebooks, Android TV (display-only), Apple TV, Wear OS (companion w/ phone handoff), Apple Watch. Apple remains **source-ready only — no macOS/Xcode host**.
- Preserve ALL Stage 2.6 security closure invariants (`mobileRouteSecurity.ts` server-validated attestation, cross-org device revocation, `class_c_approval` unconditional `428 STEP_UP_REQUIRED`, `403 PROHIBITED_CLASS_D`, fail-closed `SCANNER_UNAVAILABLE`, tenant isolation, atomic consume, emergency pause).
- Run strictly **one heavy workload at a time** on the development host (`i7-1355U`, Iris Xe, `15.69 GB` RAM / `2.72 GB` free at baseline, `124.77 GB` free disk).

## 2. Workstreams
- **A (`S3-00/01`):** Reproducible baselines (`StarXFlow.exe` live `DIRECT3D`, Rust/TS + vector cosine, PG 17.12 `EXPLAIN ANALYZE`, package sizes) & bottleneck diagnosis.
- **B (`S3-02`):** GPU shader/RenderEffect caching, backdrop recording optimization, adaptive quality anti-flicker & allocation-free tracking.
- **C (`S3-03/04`):** Compose runtime (`LazyColumn` w/ stable keys/contentTypes, derived/remembered state), startup optimization (single DataStore snapshot read, deferred non-critical init, parallel live refreshes).
- **D (`S3-05`):** Memory, CPU, bounded caches, idle suspension, background/SSE cleanup.
- **E (`S3-06`):** Additive PostgreSQL 17.12 composite/partial/covering indexes + `pgvector` architecture blueprint & evaluation.
- **F (`S3-07`):** Rust `crates/sxie-wave1` evaluation + zero-JSON binary `Float32Array` `cosine_top_k` benchmark vs TS; keep TS where Rust loses.
- **G (`S3-08`):** Single shared Ktor `HttpClientEngine`/pool across `StarXApiClient`, `StarXVerticalsApiClient`, `StarXAgenticApiClient`, plus parallelized `StarXAgenticLiveBridge` refreshes.
- **H (`S3-09`):** Platform-specific verification (Windows borderless shell, Android release/debug, Wear/TV isolation, Apple source-only, Linux/ChromeOS honesty tiers).
- **I (`S3-10`):** Packaging optimization (desktop ProGuard / icon shrinking / release packaging audit, Android release APK/AAB/ABI splits, dual-SQLite ADR).
- **J/K (`S3-11/12`):** Full regression & security verification, before/after comparison, independent audit, `starx-flow-phase7-stage3-performance-engineering.zip`, local commit → **STOP at Owner Performance Acceptance Gate**.

## 3. Target Acceptance Rubric (Unchanged §33 Weights)
GPU rendering & optical fidelity `16%` · Startup & interaction readiness `12%` · Frame pacing & animation `12%` · CPU/memory/energy `12%` · Packaging `7%` · Network & offline `8%` · PostgreSQL & vector `12%` · Rust & AI pipeline `12%` · Functional & security regression `6%` · Evidence quality `3%`. Target `9.70/10` — never fabricate or inflate scores.
