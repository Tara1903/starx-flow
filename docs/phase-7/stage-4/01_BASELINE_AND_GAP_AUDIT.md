# StarX Flow Phase 7, Stage 4 — Baseline & Gap Audit (`be4e5e33`)

## 1. Host & Connected Hardware Discovered (2026-12-29 16:16 IST)
- **RAM:** `15.69 GB` total / **`5.28 GB` free** (much healthier than Stage 3's `2.72 GB`; still strictly 1 heavy workload at a time).
- **Disk C:** **`122.55 GB` free**.
- **Connected ADB Devices:** **None currently connected** (`adb devices -l` empty). Owner has Samsung Galaxy S22 and TCL Android 11 TV available to connect later.
- **SDK & Packaging Tools:** Android Build Tools `36.0.0` (`apksigner.bat`, `aapt2.exe`), JDK 17 `keytool`, WiX `3.11` (`mobile/build/wix311/candle.exe`).
- **Signing Status:** `mobile/keystore.properties` absent → create dedicated **non-production internal testing keystore outside repo** (`C:\Users\taras\AppData\Local\StarX-Stage4-Keystore\`).

## 2. Locally Resolvable Gaps vs Externally Blocked Items
| Gap | Category | Stage 4 Action |
|---|---|---|
| Early installable Windows/Android testing builds | Local | **S4-01** — EXE/MSI/portable ZIP + signed testing APKs/AAB (universal, arm64, Wear, TV) |
| Live `DIRECT3D` GPU & RSS after-run | Local / Display | **S4-02** — test interactively once; provide exact 1-line command if sandbox cannot tick vsync |
| Desktop ProGuard (`material-icons-extended` `36 MiB`) | Local | **S4-03** — test Compose Desktop ProGuard / shrinking safely; keep dual-SQLite ADR |
| Rust `cosineTopK` not wired into live SXIE path | Local | **S4-04** — optional runtime-detected wiring in `wave1.ts` w/ TS fallback + edge-case parity suite |
| PG indexes only tested at small row counts | Local | **S4-05** — scale seed (`10k` leads, `2k` approvals, `200` devices) + warm-vs-warm `EXPLAIN ANALYZE` + `pgvector` hardened blueprint |
| In-process Class C replay guard (`consumedStepUpJtis`) | Local | **S4-06** — durable PG `autopilot_step_up_grants` + atomic `consume_autopilot_step_up_receipt` RPC + multi-process race test |
| Customer Class C step-up enrollment/verify endpoint | Local | **S4-06** — `POST /api/autopilot/step-up` reusing 8-char unambiguous alphanumeric OTP contract (keeps `428` fail-closed!) |
| Full web release gates (`lint`, `test:seo`, `test:integrity`, `test:security`, `test:schema`, `build`, `test:seo:build`) | Local | **S4-12** — execute all scripts present in `package.json` |
| Apple `#4,#5,#7,#11,#13` | External | `BLOCKED — EXTERNAL DEPENDENCY` (no macOS/Xcode host) |
| Physical S22 & TCL Android 11 TV testing | Owner HW | Provide testing builds & checklist; test immediately if connected |
| Hosted staging Supabase + `pgvector` HNSW + AV scanner (`ClamAV`) + TTS + Prod signing keystore | External | Document concise owner action checklist |
