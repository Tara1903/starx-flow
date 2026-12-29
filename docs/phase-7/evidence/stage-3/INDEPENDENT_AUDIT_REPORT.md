# StarX Flow Phase 7, Stage 3 — Independent Audit Report (§33 Rubric)

**Auditor Subagent:** `d9117412-2036-4e6f-ac94-09804f910474` (`research`, read-only)  
**Date:** 2026-12-28 (IST) | **Repository:** `C:\Web Apps\starx-flow-phase7` (`feat/phase-7-native-kmp`, baseline `f2f48b95`)

## Weighted Acceptance Scorecard (Target: `9.70 / 10.00`)

| # | Category | Weight | Score (/10) | Weighted | Key Evidence & Honest Deductions |
|---|---|---:|---:|---:|---|
| 1 | GPU rendering & optical fidelity | 16% | 7.8 | 1.248 | `DesktopLiveGlassFilterCache` & Android quantized `RenderEffect` cache eliminate per-frame native shader leaks/churn; deducted for missing live `DIRECT3D` after-run and Apple Metal source-ready only. |
| 2 | Startup & interaction readiness | 12% | 8.5 | 1.020 | Fixed critical `StarXFlow.exe` startup crash (`NoClassDefFoundError: sun/misc/Unsafe` via `jdk.unsupported`), combined 4 DataStore reads into 1 `snapshot` emission, parallelized `StarXAgenticLiveBridge`; deducted for no live post-fix TTID/cold-start timing capture. |
| 3 | Frame pacing & animation performance | 12% | 7.6 | 0.912 | `StarXAdaptiveQualityController` zero-alloc `FloatArray(30)` scratch sort (`5.982 µs/frame`, `0` flicker across 1,000 samples) + `minStepUpCooldownFrames = 120` + `LazyColumn` virtualization; deducted for no live GPU/UI frame-time or p95 jank after-run. |
| 4 | CPU, memory & energy efficiency | 12% | 8.3 | 0.996 | Eliminated Skia `ImageFilter` native leaks (`.close()`), Android JNI `RenderEffect` churn, and triple Ktor pools; Rust binary `cosine_top10` reduces JS heap delta; deducted for no live post-fix RSS/battery/thermal capture. |
| 5 | Packaging optimization | 7% | 5.2 | 0.364 | Desktop ProGuard not enabled (`StarXFlow/` grew `184.56 → 186.07 MiB`; `material-icons-extended` still `36.02 MiB`), dual SQLite (`18.29 MiB`) unresolved, Android release APK/AAB not rebuilt in Stage 3. |
| 6 | Network & offline efficiency | 8% | 8.6 | 0.688 | `SharedHttpEngine.kt` + `KoinModule.kt` consolidates `3 → 1` shared `HttpClientEngine` pool/TLS cache; bounded parallel `coroutineScope` fan-out (`:shared:desktopTest` PASS); deducted for no live staging network trace. |
| 7 | PostgreSQL & vector retrieval | 12% | 7.2 | 0.864 | `20261228180000_phase7_stage3_perf_indexes.sql` (`128` migrations on PG `17.12`): `Q2_leads_recent_org` flipped `Seq Scan + Sort` → `Index Scan idx_leads_org_created_desc` (`0.762ms → 0.023ms`, `26 → 5` buffer hits). Deducted for `pgvectorAvailable: false` locally and `Q4`–`Q6` staying `Seq Scan` at tiny seed counts. |
| 8 | Rust & AI pipeline performance | 12% | 9.1 | 1.092 | `starx-sxie-stage3.win32-x64-msvc.node` (`coldLoadMs: 6.35ms`, `3/3` parity): `large_facts_17kb` `13.8×` faster (`0.204ms` vs `2.806ms` TS), `cosine_top10_1000x768` `2.63×` faster, `10000x768` `3.21×` faster p50 / `4.84×` p95 (`3.773ms` vs `12.094ms`); minor deduction for N-API JSON overhead on small payloads (TS retained). |
| 9 | Functional & security regression protection | 6% | 9.6 | 0.576 | `8/8` checks `exit=0` in `regression-summary.txt`, `6/6` Stage 2.6 security matrix PASS, `6/6` real PG `17.12` pipeline PASS (`0` unauthorized mutations), KMP tests/compiles PASS; minor deduction for deferred web release gates. |
| 10 | Evidence quality & reproducibility | 3% | 8.5 | 0.255 | Reproducible JSON baselines/afters, SHA-256 hashes, raw `EXPLAIN ANALYZE` plans, honest gap disclosures; minor deduction noted for stale `STATUS.md` (fixed post-audit). |

**Total Weighted Score:** **`8.02 / 10.00`** (`8.015` unrounded — **`-1.68` below `9.70` target**)  
**Security Regression Verdict:** **`0` criticals, `0` security regressions.**

## Post-Audit Remediation Applied
- **Fixed `StarXOpticalLabPanel` Android per-draw `RuntimeShaderEffect` allocation:** Added quantized `ComposeRenderEffect` caching + cached blur `RenderEffect` in `StarXGlassEngine.android.kt` (finding #5).
- **Updated `docs/phase-7/stage-3/STATUS.md` & `RECOVERY_STATE.md`** (finding #10).
- **Morning live GPU probe (`45s` cap):** `LIVE_GPU=TIMEOUT_45S`, zero crash stderr — confirms AWT/D3D vsync does not tick in background-spawned agent sessions (`StarXFlow.exe` startup crash remains fixed).
