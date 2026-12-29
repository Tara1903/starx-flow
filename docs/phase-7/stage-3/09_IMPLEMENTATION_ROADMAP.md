# StarX Flow Phase 7, Stage 3 — Dependency-Ordered Implementation Roadmap

| Milestone | Scope | Key Files | Verification Gate |
|---|---|---|---|
| **S3-00** | Discovery, 15 planning docs, genuine `f2f48b95` baselines | `docs/phase-7/stage-3/*`, `packages-baseline.json`, `rust-ts-baseline.json`, `db-baseline.json`, `desktop-gpu` | All baselines archived |
| **S3-01** | Bottleneck synthesis & prioritization | `01_BASELINE_PERFORMANCE_AUDIT.md` | Every change tied to measured hotspot |
| **S3-02** | GPU/shader & adaptive quality caching | `StarXGlassEngine.desktop.kt`, `StarXGlassEngine.android.kt`, `StarXBackdropContainer.android.kt`, `StarXLiquidShader.kt` | `:design-system:desktopTest` + live `DIRECT3D` benchmark |
| **S3-03** | Compose runtime (`LazyColumn` w/ stable keys, `remember` filtering) | `StarXPrimaryScreens.kt`, `StarXIntelligenceAndSystemScreens.kt` | Compile + desktop GPU/render check |
| **S3-04** | Startup & initialization (combined DataStore snapshot, deferred/parallel init) | `StarXPreferencesStore.kt`, `AndroidLiquidHost.kt`, `Main.kt` | Tests + cold-start check |
| **S3-05** | Memory/CPU/idle efficiency (bounded allocations, clean `ImageFilter` `.close()`) | `StarXGlassEngine.*.kt`, `StarXLiquidShader.kt` | Allocation-free controller + leak-free disposal |
| **S3-06** | PostgreSQL additive indexes + `pgvector` blueprint | `20261228180000_phase7_stage3_perf_indexes.sql`, `pgvector_migration_blueprint.sql` | Isolated PG 17.12 `EXPLAIN ANALYZE` before/after |
| **S3-07** | Rust zero-JSON binary `cosine_top_k` + selective routing | `crates/sxie-wave1/src/vector.rs`, `lib.rs`, `tests/test-stage3-rust-bench.ts` | Build `.node`, verify `1.000` top-K parity, benchmark TS vs Rust |
| **S3-08** | Shared Ktor `HttpClientEngine` + parallel `StarXAgenticLiveBridge` | `KoinModule.kt`, `StarX*ApiClient.kt`, `StarXAgenticLiveBridge.kt`, `AndroidLiquidHost.kt` | `:shared:desktopTest` + Stage 2.6 security checks |
| **S3-09** | Platform-specific checks (Windows borderless shell, Wear/TV isolation, Apple honesty) | `desktopApp`, `wearApp`, `tvApp`, `apple/` | Exact tier labels |
| **S3-10** | Packaging optimization (Desktop ProGuard config + release build size comparison) | `mobile/desktopApp/build.gradle.kts`, `proguard-rules.pro` | Exact before/after bytes (debug vs release separated) |
| **S3-11** | Full regression & security verification (`8/8` TS + `6/6` PG pipeline + KMP tests + `tsc`) | All suites | 0 regressions, 0 security weakens |
| **S3-12** | Independent audit, final report, ZIP + checksums + local commit → **STOP** | `starx-flow-phase7-stage3-performance-engineering.zip` | `testzip()` PASS, 0 secrets, local commit |
