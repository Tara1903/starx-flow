# 10 — Release Packaging & Apple Activation Runbook (₹0 Strategy)

## 1. Zero-Cost Development & Distribution Strategy
- **Android (`debug` / direct APK):** Local Gradle build on JDK 17; zero store fee during dev/QA. Google Play publishing requires optional Play Console account (separate owner decision/cost).
- **Windows:** Compose Desktop native `.msi`/`.exe` installer (jpackage, x64) built locally; unsigned local test builds show SmartScreen warning (EV/OV code signing certificate is optional future cost).
- **Linux:** `.deb`/`.AppImage` via jpackage inside WSL2 `StarX-SXIE-Verify` (runtime GUI testing requires a real Linux desktop/VM before claiming full runtime-verified).
- **Wear OS / Android TV:** Separate APK targets/manifests/application IDs or flavors; local emulator/sideload for verification.
- **No paid CI macOS runners, no Apple Developer Program purchase during Phase 7.**

## 2. CI Isolation
- Keep `.github/workflows/check.yml` and `.github/workflows/vercel-deploy.yml` **untouched** for web/backend.
- Add separate native CI workflow(s) (M28) pinned to JDK 17, version catalog, lockfiles, artifact checksums (`SHA-256`), secret scan, and explicit non-green/skipped status for Apple native compilation.

## 3. Future Apple Activation Runbook (Post-Mac Access)
1. Provision Mac + Xcode (matching Kotlin/Compose Multiplatform version pinned in `libs.versions.toml`).
2. Check out exact approved `feat/phase-7-native-kmp` commit SHA.
3. Configure local-only signing team/bundle IDs/provisioning profiles (never committed), APNs key, and Associated Domains (`starx-flow.runs-on.dev`).
4. Build `iosApp`, `iPadOS` adaptive layout, `macOS` `.dmg`/`.app`, `watchOS` SwiftUI companion, and `tvOS` SwiftUI display.
5. Fix any real Swift/Kotlin-Native/Metal compiler issues surfaced by first native compile.
6. Run unit/UI/VoiceOver/Keychain/Metal refraction benchmarks on simulators + physical iPhone/iPad/Watch/TV.
7. Only after signing + store review + owner authorization may Apple targets move from `source-ready` to `release-ready`.
