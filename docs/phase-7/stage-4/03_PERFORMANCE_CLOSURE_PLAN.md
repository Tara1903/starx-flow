# StarX Flow Phase 7, Stage 4 — Performance Closure Record (Honest Executed Scope)

- **Android R8:** Active and verified (`StarXFlow-Android-arm64-v8a-1.1.0-test-signed.apk` `10.66 MiB`, Universal `16.10 MiB`, AAB `11.92 MiB`, Wear OS `4.18 MiB`, TV `4.14 MiB`).
- **Desktop Packaging (`S4-03`):** Compose Desktop `1.7.3` bundles ProGuard `7.2.2` (`kotlinx-metadata-jvm:0.4.1`), which produced `83` optional `okhttp3` warnings and stalled >5 min at `1.69 GB` RAM / `345s` CPU with `0` output JARs against Kotlin `2.1.20` + `material-icons-extended-desktop` (`36.02 MiB`). Cleanly reverted; `modules("jdk.unsupported")` retained. Post-Phase-7 recommendation: replace the `69` imported icons with generated `ImageVector` assets to eliminate the `36.02 MiB` JAR without ProGuard.
- **Live GPU Profiling (`S4-02`):** Sandbox background launches stall `withFrameNanos` because display vsync does not tick; owner has exact interactive command in `README_INSTALL.md`.
- **Database Scale (`S4-05`, `VACUUM ANALYZE`, warm-vs-warm PG `17.12`):** `10` tenants, `10,000` leads, `2,000` approvals, `200` devices (`indexBuildMs = 61.27ms`).
  - `Q2_leads_recent_org`: `1.603ms` (`259` hits) → **`0.043ms` (`16` hits)** (`Index Scan idx_leads_org_created_desc`).
  - `Q4_approvals_pending_org`: `0.235ms` (`79` hits) → **`0.145ms` (`79` hits)** (planner still selected existing `idx_autopilot_approvals_pending` + `Sort` at `200` total pending rows).
  - `Q5_device_revocation_lookup`: `0.053ms` (`4` hits, `Seq Scan`) → **`0.040ms` (`3` hits, `Index Only Scan idx_native_device_sessions_user_device`)**.
  - `Q6_leads_status_count_org`: `0.323ms` (`3` hits) → **`0.295ms` (`4` hits, `Index Only Scan idx_leads_org_status`)**.
  - Note: Initially measured without `VACUUM`, `Q6` showed `0.806ms → 1.026ms` (`Bitmap Heap Scan`); `VACUUM ANALYZE` restored the visibility map and flipped `Q6` to `Index Only Scan` (`0.295ms`). `5,000` knowledge chunks and insert-overhead benchmarking were NOT run locally (`pgvector` unavailable on local PG `17.12`); blueprint remains ready at `docs/phase-7/stage-3/pgvector_migration_blueprint.sql`.
