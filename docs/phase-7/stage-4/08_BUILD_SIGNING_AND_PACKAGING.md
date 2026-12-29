# StarX Flow Phase 7, Stage 4 — Build, Signing & Packaging

## 1. Non-Production Internal Testing Signing
- No production keystore exists inside the repo (`mobile/keystore.properties` absent).
- For Stage 4 internal testing builds ONLY, a dedicated **non-production self-signed testing keystore** is stored strictly **outside the repository** at `C:\Users\taras\AppData\Local\StarX-Stage4-Keystore\starx-stage4-internal-test.jks` (never committed, never copied into archives, never used for public distribution).
- Production release signing remains an owner-controlled external action (Play App Signing upload key / EV Windows Authenticode cert / Apple Developer ID).

## 2. Deliverable Folders
- **Early Testing Builds (`S4-01`):** `C:\Users\taras\Downloads\StarX-Flow-Stage4-Testing\`
- **Final Release-Candidate Builds (`S4-13`):** `C:\Users\taras\Downloads\StarX-Flow-Stage4-Final-Builds\`
- **Artifacts:** Windows portable ZIP + EXE/MSI (via bundled WiX `3.11`), Android release-signed testing APK (universal + `arm64-v8a`), release AAB, Wear OS APK, Android TV APK — verified via `apksigner`, `aapt2`, and SHA-256 checksums.
