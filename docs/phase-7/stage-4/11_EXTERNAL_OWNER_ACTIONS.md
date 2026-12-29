# StarX Flow Phase 7, Stage 4 — External Owner Actions

Only items requiring owner hardware, credentials, spending, or production authorization:
1. **Optional Hardware Testing:** Connect Samsung Galaxy S22 (USB debugging) and TCL Android 11 TV (ADB over Wi-Fi) to install builds from `C:\Users\taras\Downloads\StarX-Flow-Stage4-Testing\` (or `-Final-Builds\`).
2. **Interactive Live GPU Timing:** Run `StarXFlow.exe --benchmark-profile <dir> owner-run` on an unlocked screen to record hardware `DIRECT3D` frame pacing & RSS (sandbox background launches stall `withFrameNanos`).
3. **Production Signing Credentials:** Provision real Google Play upload key, Windows Authenticode certificate, and Apple Developer signing (Stage 4 uses an external non-production testing keystore only).
4. **Hosted Staging Supabase:** Authorize applying `20261228180000_phase7_stage3_perf_indexes.sql`, `20261229010000_phase7_stage4_durable_step_up.sql`, and `pgvector_migration_blueprint.sql` (`HNSW`).
5. **macOS / Xcode Host:** Build, sign, and verify Apple targets (`#4, #5, #7, #11, #13`).
6. **Optional Capabilities:** Provision `ClamAV`/cloud AV before enabling attachments and a TTS provider before enabling voice output.
7. **Merge / Push / Deploy Approval:** Explicit owner sign-off before merging `feat/phase-7-native-kmp`, pushing, or deploying.
