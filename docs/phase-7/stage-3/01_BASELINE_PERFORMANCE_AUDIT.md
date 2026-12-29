# StarX Flow Phase 7, Stage 3 — Baseline Performance Audit (`f2f48b95`)

**Measured:** 2026-12-28 (IST) | **Commit:** `f2f48b95` on `feat/phase-7-native-kmp`

## 1. Host Environment
- **CPU:** 13th Gen Intel Core i7-1355U (10 cores / 12 logical)
- **GPU:** Intel Iris Xe Graphics (driver `32.0.101.7085`)
- **RAM:** `15.69 GB` total / **`2.72 GB` free** at start (`2.63 GB` free mid-run) — single heavy workload enforced
- **Disk C:** `124.77 GB` free / `329.71 GB` used
- **Toolchains:** Node `v26.4.0`, Python `3.12`, JDK `17.0.20` (Gradle) / JDK `25.0.5.8` (PATH), `rustc 1.100.1` + `rust-lld` + `msvc-sdk` (`StarX-SXIE-v3`), PostgreSQL `17.12` (no `pgvector`), WSL2 `StarX-SXIE-Verify` (no `pgvector`), Android AVD `Pixel_10_Pro_XL`

## 2. Genuine Baselines Recorded
1. **Packages (`packages-baseline.json`):**
   - Android Debug APKs: `composeApp-debug.apk` `89.82 MiB`, `tvApp-debug.apk` `78.20 MiB`, `wearApp-debug.apk` `78.17 MiB`
   - Android Release (R8): `composeApp-release-unsigned.apk` `15.17 MiB`, `composeApp-release.aab` `10.90 MiB`, `tvApp-release-unsigned.apk` `3.63 MiB`, `wearApp-release-unsigned.apk` `3.62 MiB`
   - Desktop Distributable (`StarXFlow/`): `184.56 MiB` (`app/` `119.59 MiB` + `runtime/` `64.45 MiB`); top JARs: `material-icons-extended-desktop-1.7.3.jar` (`36.02 MiB`), `skiko-windows-x64.dll` (`16.51 MiB`), `sqlite-jdbc` (`12.89 MiB`) + `sqlite-bundled-jvm` (`5.40 MiB`)
   - **Critical Baseline Bug Discovered:** Packaged `StarXFlow.exe` crashed on startup with `NoClassDefFoundError: sun/misc/Unsafe` in DataStore protobuf because `jdk.unsupported` was missing from `runtime/release`.
2. **Live Desktop `DIRECT3D` GPU:**
   - Prior V5 historical reference (`docs/phase-7/evidence/liquid-vnext-v5/desktop-live-gpu-metrics.json`): `dashboard avg=80.37ms (p50 45.12ms, p95 248.17ms, jank 91.38%)`, `designLabStress avg=46.88ms (p50 22.99ms, p95 109.46ms, jank 65.52%)`, `RSS 243.75 MB`.
   - **Honest Stage 3 Live GPU Limitation:** Fresh `--benchmark-profile` runs on `f2f48b95` and post-fix `StarXFlow.exe` stalled waiting on `withFrameNanos` inside `Window(visible=true)` during the late-night sleeping/background display session (no vsync tick delivered within timeout). Disclosed honestly — historical V5 numbers are NOT claimed as Stage 3 live before/after wins!
3. **PostgreSQL 17.12 (`db-baseline.json`, `127` migrations, `2,000` chunks / `1,000` leads / `1,000` traces / `200` approvals / `20` devices):**
   - `Q2_leads_recent_org`: `Seq Scan + Sort` (`0.762ms`, `26` buffer hits)
   - `Q3_traces_recent_org`: `Index Scan idx_ai_traces_org_created` (`0.172ms`, `5` hits)
   - `Q4_approvals_pending_org`: `Seq Scan + Sort` (`0.356ms`, `8` hits)
   - `Q5_device_revocation_lookup`: `Seq Scan` (`0.068ms`, `1` hit)
   - `Q6_leads_status_count_org`: `Seq Scan` (`0.627ms`, `26` hits)
   - `Q1_knowledge_fts_org`: `Function Scan` (`2.018ms`, `24` hits)
   - `pgvector`: `false` on both Windows PG `17.12` and WSL2 `StarX-SXIE-Verify`
4. **Rust vs TS (`rust-ts-baseline.json`, `starx-sxie-wave1.win32-x64-msvc.node`, `coldLoadMs=8.23ms`):**
   - `large_facts_17kb`: TS `7.52ms` vs Rust `2.23ms` (`3.37×`)
   - Small JSON payloads (`small_facts`, `context`, `cognitive`, `decision`, `forecast`): TS equal or `2.8×–40.6×` faster
   - `cosine_top10_1000x768`: TS `4.97ms` | `cosine_top10_10000x768`: TS `54.99ms`
