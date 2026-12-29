# StarX Flow Phase 7, Stage 4 — Device & Environment Inventory

**Discovered:** 2026-12-29 17:36 IST

## Host Machine
- **OS:** Windows 10/11 build `10.0.26340` (x64)
- **RAM:** `15.69 GB` total · **`4.42 GB` free** at Step 0 (strictly 1 heavy workload at a time)
- **SSD (C:):** `335.45 GB` used · **`119.03 GB` free**
- **Automation Tools:** Python `3.12` (`PIL=True, cv2=True, uiautomation=False, pyautogui=False, pywinauto=False`), Node.js, `ffmpeg`, JDK 17 (`C:\Program Files\Microsoft\jdk-17.0.20.8-hotspot`, PATH default JDK 25)
- **Android Studio:** `AI-262.10968.63.2623.17128235`
- **Android SDK:** `C:\Users\taras\AppData\Local\Android\Sdk`
- **Android Emulator:** `37.3.10.0` (`build_id 16970787`)
- **`avdmanager` / `sdkmanager`:** `...\cmdline-tools\latest\bin\{avdmanager,sdkmanager}.bat`

## ADB Binaries (Dual Install Identified)
| Source | Path | Version | Policy |
|---|---|---|---|
| **Android SDK (Preferred)** | `C:\Users\taras\AppData\Local\Android\Sdk\platform-tools\adb.exe` | `37.0.3-16887417` | **USE EXPLICITLY FOR ALL COMMANDS** |
| WinGet (`PATH` default) | `C:\Users\taras\AppData\Local\Microsoft\WinGet\Packages\Google.PlatformTools_Microsoft.Winget.Source_8wekyb3d8bbwe\platform-tools\adb.exe` | `37.0.3-16887417` | Same version; do NOT mix in same run |

## Existing AVDs
| Name | Size | Device Profile | Image | RAM | GPU Config | Disposition |
|---|---:|---|---|---:|---|---|
| **`Pixel_10_Pro_XL`** | `8.99 GB` | `pixel_10_pro_xl` | `android-36/google_apis_playstore/x86_64` | `4096 MB` | `auto` (use CLI `-memory 2048 -no-snapshot-load` without altering `config.ini`) | **PRESERVE 100%** |

*Obsolete AVDs found:* **0** (nothing to delete).

## Installed System Images
- `system-images;android-36;google_apis_playstore;x86_64` (`2.28 GB`) — reused for Pixel 10 Pro XL, Tablet, and Foldable.

## Available Official Free System Images for Temporary AVDs
- Android TV (matches owner TCL Android 11): `system-images;android-30;android-tv;x86`
- Wear OS (x86_64 host match): `system-images;android-34;android-wear;x86_64` (Wear OS 5)

## Connected Physical Devices
- `adb devices -l` at Step 0: **None** (Samsung Galaxy S22 and TCL Android 11 TV untested unless connected later).

## Environment Isolation
- `C:\Web Apps\starx-flow-phase7\.env.local`: **ABSENT** (zero accidental prod DB connection).
- `C:\Web Apps\starx-flow\.env.local`: Present (key names inspected only; values never read into repo or DB tests; production Supabase keys NEVER used).
