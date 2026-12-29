# StarX Flow Phase 7, Stage 3 — Platform & Packaging Optimization

## 1. Baseline Package Sizes (`f2f48b95`, `packages-baseline.json`)
| Artifact | Type | Baseline Size | Notes |
|---|---|---:|---|
| `composeApp-debug.apk` | Android Debug APK | `89.82 MiB` (`94,179,830 B`) | Unminified, all ABIs, extended icons |
| `composeApp-release-unsigned.apk` | Android Release APK | `15.17 MiB` (`15,903,136 B`) | R8 minified, universal ABIs |
| `composeApp-release.aab` | Android Release AAB | `10.90 MiB` (`11,427,089 B`) | Split-ready Play bundle |
| `wearApp-debug.apk` | Wear OS Debug APK | `78.17 MiB` (`81,965,593 B`) | Unminified |
| `wearApp-release-unsigned.apk` | Wear OS Release APK | `3.62 MiB` (`3,794,498 B`) | SQLite native libs excluded |
| `tvApp-debug.apk` | Android TV Debug APK | `78.20 MiB` (`81,998,589 B`) | Unminified |
| `tvApp-release-unsigned.apk` | Android TV Release APK | `3.63 MiB` (`3,810,910 B`) | SQLite native libs excluded |
| `StarXFlow/` (total) | Desktop Distributable | **`184.56 MiB`** (`193,522,481 B`) | `app/` `119.59 MiB` + `runtime/` `64.45 MiB` |
| `material-icons-extended-desktop` | Desktop JAR inside `app/` | **`36.02 MiB`** (`37,768,805 B`) | Largest single JAR (77 icons used) |
| `sqlite-jdbc` + `sqlite-bundled-jvm` | Desktop JARs inside `app/` | **`18.29 MiB`** | Dual SQLDelight + Room drivers |

## 2. Stage 3 Packaging Actions
1. **Desktop Release ProGuard / Shrinking Evaluation:** Check Compose Desktop `1.7.3` `buildTypes.release.proguard` (`isEnabled = true`) to strip unused `material-icons-extended` classes (`36 MiB` → `< 1 MiB`!) and verify `runtime/release` modules remain minimal (`java.base java.datatransfer java.xml java.prefs java.desktop java.logging jdk.crypto.ec`).
2. **Android Baseline/Startup Profile Readiness:** Keep `proguard-rules.pro` safe for Room/SQLite/Koin/Ktor/Serialization; verify `starx.abiSplits` release split size measurement separately from universal APK and debug APK! Never add production signing credentials.
3. **Dual-SQLite Consolidation ADR (`DECISIONS.md`):** Because both SQLDelight (`Agent/Calendar/Crm/Dashboard/Inbox/Orders/Tasks/Workflow` repos + offline queue) and Room (`RoomMessageEntity` + `StarXRoomDatabase` in `MainActivity`/`AndroidLiquidHost`/`Main.kt`) are actively referenced, consolidating to Room-only is tracked as a post-Stage-3 migration ADR rather than a risky mid-stage schema rewrite.
4. **Platform Verification Honesty Tiers:**
   - **Windows Desktop:** Live `DIRECT3D` GPU + distributable build.
   - **Android Phone/Tablet/Foldable + Wear OS + TV:** Local Gradle unit tests, debug/release APK/AAB build checks (AVD only if RAM permits — single heavy task!).
   - **Linux & ChromeOS:** Source + Gradle config verification (`WSL2` headless only; no graphical session claimed).
   - **Apple (`#4, #5, #7, #11, #13`):** **`Source-ready only — no macOS/Xcode host`**.
