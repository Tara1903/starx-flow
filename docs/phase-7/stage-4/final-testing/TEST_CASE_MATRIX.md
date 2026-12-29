# StarX Flow Phase 7, Stage 4 — Final Test Case Matrix

| ID | Area | Environment Classification | Status | Key Evidence |
|---|---|---|---|---|
| `TC-ENV-01` | SDK / AVD / ADB / RAM / disk discovery | Local host | `PASS` | `DEVICE_INVENTORY.md` (`4.42 GB` free RAM, `119.03 GB` free SSD) |
| `TC-LAB-01` | Preserve `Pixel_10_Pro_XL`, delete obsolete AVDs (`0` exist) | Local host | `PASS` | Only `Pixel_10_Pro_XL` present |
| `TC-LAB-02` | Cold-boot `Pixel_10_Pro_XL` online via SDK `adb.exe` | Emulator (`android-36`) | `PASS` | `34.6s` boot, `config.ini` SHA-256 `MATCH=True` |
| `TC-SEC-01` | Web UI wired to `POST /api/autopilot/step-up` | Web build + lint | `PASS` | `ClassCStepUpModal.tsx` wired in `autopilot/page.tsx` |
| `TC-SEC-02` | Native KMP UI wired to `POST /api/autopilot/step-up` | KMP compile + release APK/EXE | `PASS` | `StarXVerticalsApiClient`, `StarXPrimaryScreens`, `AndroidLiquidHost`, `Desktop/Main.kt` |
| `TC-SEC-03` | Reverse-purpose OTP isolation (`BUG-S4-01`) | Real local PG `17.12` (`130` migs) | `PASS` | Login RPC ignores `class_c_step_up` (`consumed_at === null`, `15/15`) |
| `TC-SEC-04` | Cross-org/session/approval/replay/NULL/concurrency | Real local PG `17.12` (`130` migs) | `PASS` | `wins=1/replays=1`, `9/9` binding/`NULL`, `42501` ACLs |
| `TC-SEC-05` | `multiTenantRAG` bounded `K<=64` pre-pass (`BUG-S4-03`) | Real local PG + Rust addon | `PASS` | `FT-06` `80×64` `topIndex=42` (`rust_napi_binary_f32`) |
| `TC-SEC-06` | Narrow hash-locked `scan-secrets.cjs` (`BUG-S4-04`) | Local repo | `PASS` | `2,994` files, `0` unredacted secrets (`exit 0`) |
| `TC-WIN-01` | Packaged Windows EXE/MSI/Portable integrity & startup | Windows host | `PASS (smoke)` | `jdk.unsupported=True`, `startupCrashed=False`, stub `7.9 MB` |
| `TC-WIN-02` | Interactive Windows GPU `--benchmark-profile` | Unlocked desktop | `BLOCKED — OWNER HW` | Needs unlocked screen (`withFrameNanos` stalls in sandbox) |
| `TC-PX-01` | `Pixel_10_Pro_XL` release-signed universal APK | Emulator (`android-36`) | `PASS (unauth)` | `1344×2992`, `pidAlive=True`, `0` crashes, `30.4 MB` PSS, `BUG-S4-07` noted |
| `TC-TAB-01` | Temp Tablet AVD (`pixel_tablet`, `android-36`) | Temp AVD (deleted) | `PASS (unauth)` | `2560×1600` 2-pane auth, `1758ms` COLD, `0` crashes, `31.7 MB` PSS (`BUG-S4-07`, `BUG-S4-10`) |
| `TC-FLD-01` | Temp Foldable AVD (`7.6in Foldable`, `android-36`) | Temp AVD (deleted) | `PASS (unauth)` | `1768×2208` + outer `1080×2092` resize, `1821ms` COLD, `0` crashes, `30.6 MB` PSS (`BUG-S4-07`) |
| `TC-TV-01` | Temp Android TV AVD (`tv_1080p`, `android-30` API 30) | Temp AVD (deleted) | `PASS (unauth)` | `1920×1080`, `1004ms` COLD, Obsidian non-AGSL, D-pad verified (`tv-dpad.png`), `0` crashes, `29.9 MB` PSS (`BUG-S4-08`) |
| `TC-WR-01` | Temp Wear OS 5 AVD (`wearos_large_round`, `android-34`) | Temp AVD (deleted) | `PARTIAL (launch)` | `454×454`, `1230ms` COLD, `pidAlive=True`, `0` crashes, `26.4 MB` PSS; both PNGs show system `"Starting..."` splash (`BUG-S4-09`) |
| `TC-AI-01` | Live free-tier Gemini + NVIDIA semantic probes | Authorized live AI (no prod DB) | `PASS` | NVIDIA `2550ms` & Gemini `2209ms`, both `semanticAllPass=true` |
| `TC-MOD-01` | 2-org local backend isolation + gateway controls | Real local PG `17.12` | `PASS` | `6/6` (`FT-01`–`FT-06`) + `6/6` real pipeline (`P1`–`P6`) |
| `TC-PLT-01` | Linux/Chromebook config; Apple 5 targets | Local / External | `PARTIAL / BLOCKED` | Apple `#4,#5,#7,#11,#13` source-ready only (no macOS/Xcode); Linux GUI untested |
| `TC-CLN-01` | Temp AVDs deleted, `Pixel_10_Pro_XL` intact | Local host | `PASS` | Only `Pixel_10_Pro_XL` remains; `110.51 GB` free SSD |
| `TC-BLD-01` | Verified builds → `StarX-Flow-Phase7-Verified-Builds\` | Internal test cert | `PASS` | All 8 artifacts + `SHA256SUMS.txt` + `README_INSTALL.md` |
| `TC-WEB-01` | Final web gates (`lint`, `scan:secrets`, `security`, `integrity`, `schema`, `build`, `seo:build`) | Local repo | `PASS` | `7/7 PASS` (`web-build` `85.4s`, `test-seo-build` `5.8s`, `scan:secrets` `exit 0` `2,994` files) |
| `TC-HW-01` | Physical Samsung S22 + TCL Android 11 TV | Owner hardware | `BLOCKED — OWNER HW` | `adb devices -l` empty during run |
| `TC-AUD-01` | Independent audit (`ecc54adc`) + final ZIP + local commit | Read-only audit | `PASS` | `GO — INTERNAL VERIFIED RC / HOLD FOR EXTERNAL & PHYSICAL GATES` (`0` Critical/High; Local `9.1/10`) |
