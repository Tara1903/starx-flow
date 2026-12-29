# StarX Flow Phase 7, Stage 3 — Benchmark & Acceptance Matrix

| Scenario / Metric | Baseline (`f2f48b95` / Same-Host) | Stage 3 After | Improvement / Verdict | Evidence Tier |
|---|---:|---:|---|---|
| **StarXFlow.exe startup** | `CRASH` (`NoClassDefFoundError: sun/misc/Unsafe`) | **Starts cleanly (`jdk.unsupported` added)** | **CRITICAL bug fixed** (`+0.02 MiB` runtime) | Local packaged executable |
| **Desktop SKSL `StarXGlassSurface`** | Allocates & leaks `ImageFilter.makeRuntimeShader` per invalidation | `DesktopLiveGlassFilterCache` quantized reuse + `.close()` | **Leak & per-frame native alloc eliminated** | Source-verified + compiled |
| **Android AGSL `StarXGlassSurface`** | Recreates `RenderEffect` blur + chain per invalidation | Cached blur + quantized `ComposeRenderEffect` cache | **Per-frame JNI churn eliminated** | Source-verified + compiled |
| **Android `StarXBackdropContainer`** | Re-records `backdropLayer` + allocates `Brush` every `drawBehind` | Dirty-keyed record + `remember` brushes | **Static frame re-record eliminated** | Source-verified + compiled |
| **`StarXAdaptiveQualityController`** | `copyOf` + `Arrays.sort` every frame; no step-up cooldown | Preallocated scratch buffer + `120`-frame cooldown | **`5.98 µs/frame`, `0` flicker** (`1,000` frames) | Pure JVM unit bench |
| **Ktor `HttpClient` pools** | `3` separate `HttpClient()` pools | **`1` shared `HttpClientEngine` (`ConnectionPool(6)`)** | **`3 → 1` pool / socket / TLS cache** | `:shared:desktopTest` PASS |
| **`StarXAgenticLiveBridge` refresh** | `7` sequential + `5` sequential N+1 HTTP calls | Bounded parallel `coroutineScope` fan-out | **Eliminated sequential waterfall** | Compiled + verified |
| **Android startup DataStore reads** | `4` sequential `.first()` calls | **`1` combined `prefs.snapshot.first()`** | **`4 → 1` cold-start emission** | Compiled + verified |
| **Dual-pane `UnifiedInboxScreen`** | Eager `verticalScroll` + `forEach` | **`LazyColumn` w/ stable `key` + `contentType`** | **Virtualized offscreen rows** | Compiled + verified |
| **`Q2_leads_recent_org` (PG 17.12)** | `Seq Scan + Sort`, `0.762ms`, `26` hits | **`Index Scan idx_leads_org_created_desc`, `0.023ms`, `5` hits** | **`33×` faster exec, `5.2×` fewer hits** | Real PG 17.12 `EXPLAIN ANALYZE` |
| **`Q4/Q5/Q6` indexes (PG 17.12)** | Missing partial/covering indexes | Additive indexes added (scale-ready) | Planner keeps 1-page scan on tiny seed (honest) | Real PG 17.12 `EXPLAIN ANALYZE` |
| **`large_facts_17kb` (Rust vs TS)** | TS `2.806ms` (`409 ops/s`) | **Rust `0.204ms` (`4,602 ops/s`)** | **`13.8×` faster p50, `11.3×` ops/s** | Same-run Node `v26.4.0` |
| **`cosine_top10_1000x768` (Rust vs TS)** | TS `2.056ms` (`p95 2.52ms`) | **Rust binary `f32` `0.782ms` (`p95 0.84ms`)** | **`2.63×` faster p50, `3.04×` ops/s** | Same-run, parity `1.000` |
| **`cosine_top10_10000x768` (Rust vs TS)** | TS `12.094ms` (`p95 21.21ms`) | **Rust binary `f32` `3.773ms` (`p95 4.38ms`)** | **`3.21×` faster p50, `4.84×` p95** | Same-run, parity `1.000` |
| **Desktop `StarXFlow/` size** | `184.56 MiB` (`app 119.59`, `rt 64.45`) | `186.07 MiB` (`app 121.08`, `rt 64.47`) | **Unshrunk (`material-icons-extended` still `36.02 MiB`, dual SQLite `18.29 MiB`)** | Measured exact bytes |
| **Android Release AAB / APKs** | `10.90 MiB` AAB / `3.62` Wear / `3.63` TV | *Not repackaged in Stage 3* | `compileDebugKotlinAndroid` PASS; prior R8 sizes unchanged | Prior build artifact |
| **Live `DIRECT3D` GPU before/after** | V5 ref: `80.37ms` / `46.88ms` | *Stalled on sleeping display vsync* | **NOT claimed as improved** — requires interactive display | Honest limitation |
| **`pgvector` HNSW benchmark** | Not installed locally | Blueprint SQL prepared | **Blocked locally** (no PG extension / C compiler) | Honest limitation |
| **Stage 2.6 Security Regressions** | Baseline `f2f48b95` | `7/7` TS + `6/6` PG (`128` migs) + `49` KMP + `tsc=0` | **`0` regressions, `0` criticals** | Executed live |
