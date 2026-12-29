# StarX Flow Phase 7, Stage 3 — Performance Architecture

## 1. Optimization Principles
1. **Measure before mutating:** Every change pairs a baseline metric (`f2f48b95`) with an identical-environment post-change measurement.
2. **Cache immutable GPU & network objects; invalidate narrowly:** Skia `ImageFilter`, Android `RenderEffect`, `Brush` gradients, `HttpClientEngine`, `Json` instances, and `FloatArray` scratch buffers are reused rather than allocated per frame or per client.
3. **Never trade security or optical truth for speed:**
   - No cross-tenant response caching.
   - No skipping `native_device_sessions` revocation lookup — instead add a covering PostgreSQL index so the lookup is an Index-Only Scan.
   - No replacing volumetric Snell `IOR 1.50` refraction with plain blur.
4. **Honest Hybrid Rust/TS Boundary:** Keep TypeScript for tiny JSON payloads (`< 1 KB`) where N-API marshalling dominates; route heavy CPU loops (17 KB+ fact extraction, zero-JSON binary `Float32Array` batch cosine similarity) to Rust only when benchmarks prove repeatable wins.

## 2. Target Architecture Changes
- **Optical Engine (`:design-system`):**
  - Quantized render-effect caches inside `StarXGlassSurface` (Desktop Skia `ImageFilter` + explicit `.close()` lifecycle; Android AGSL `RenderEffect` chain + cached blur `RenderEffect` per radius).
  - Dirty-guarded `StarXBackdropContainer.android.kt` gradient & `GraphicsLayer` recording.
  - Allocation-free `StarXAdaptiveQualityController` with preallocated scratch array & anti-flicker hysteresis cooldown.
- **UI & Startup (`:app-ui`, `:composeApp`, `:desktopApp`):**
  - `LazyColumn` with stable `key` + `contentType` on long Inbox/CRM/Tasks/Orders/Notifications/Knowledge record lists.
  - Single combined DataStore snapshot read (`prefs.snapshot`) in `AndroidLiquidHost` & `Main.kt` so startup avoids 4 sequential disk/flow roundtrips.
  - Deferred non-critical telemetry/notification setup after `setContent` where safe (keeping security/env config synchronous).
- **Network (`:shared`, `:app-ui`):**
  - Single shared `HttpClientEngine` (`createSharedHttpClientEngine()`) + shared `Json` instance injected by Koin across `StarXApiClient`, `StarXVerticalsApiClient`, and `StarXAgenticApiClient`.
  - Parallel `coroutineScope` fan-out in `StarXAgenticLiveBridge.refreshStage25(null)` and `refreshWorkforceExtras()`.
- **Database (`supabase/migrations/`):**
  - Additive migration `20261228180000_phase7_stage3_perf_indexes.sql` targeting real `EXPLAIN ANALYZE` `Seq Scan`/`Sort` findings (`leads`, `autopilot_approvals`, `native_device_sessions`).
  - Additive `pgvector` migration blueprint prepared (unapplied where extension is absent).
- **Rust Native (`crates/sxie-wave1`):**
  - Add zero-JSON binary `Buffer` `cosine_top_k(matrix_f32, query_f32, dim, k)` N-API export (optional/additive) and benchmark against pure TS at `1k`, `10k`, and `50k` × `768`-dim vectors.
  - Route `SXIE` calls selectively (`large facts` + binary vector search); keep TS for small JSON engines.
- **Packaging (`mobile/`):**
  - Evaluate Compose Desktop `proguard` release shrinking (`material-icons-extended-desktop` `36.02 MB` → stripped!) without removing icons used in `app-ui`.
  - Document dual-SQLite (`sqlite-jdbc` + `sqlite-bundled-jvm` `18.29 MB`) consolidation ADR without risky mid-stage schema rewrite.
