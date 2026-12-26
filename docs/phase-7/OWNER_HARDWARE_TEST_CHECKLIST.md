# Phase 7 Owner Hardware & Emulator Verification Checklist

Use this checklist when attaching your **Samsung Galaxy S22**, **TCL Android TV**, or booting the **`Pixel_10_Pro_XL` AVD**.  
All commands run against local/non-prod builds ONLY (`₹0` spend, zero production data or migrations).

> [!NOTE]
> Remember `D-707`: run **one heavy workload at a time** (close Gradle / WSL2 / heavy browsers before launching `Pixel_10_Pro_XL` AVD; ensure `>= 4 GB` free RAM).

---

## 0. Artifacts Produced by This Phase
Paths under `C:\Web Apps\starx-flow-phase7\mobile\`:
- Phone/Tablet/Foldable APK (debug): `composeApp\build\outputs\apk\debug\composeApp-debug.apk`
- Phone/Tablet/Foldable APK (R8 release unsigned): `composeApp\build\outputs\apk\release\composeApp-release-unsigned.apk` (and per-ABI splits when built with `-Pstarx.abiSplits=true`)
- Google Play Bundle (unsigned): `composeApp\build\outputs\bundle\release\composeApp-release.aab`
- Wear OS Companion APK (debug / release unsigned): `wearApp\build\outputs\apk\{debug,release}\`
- Android TV Display APK (debug / release unsigned): `tvApp\build\outputs\apk\{debug,release}\`
- Windows Desktop Portable Bundle: `desktopApp\build\compose\binaries\main\app\StarXFlow\`

---

## 1. Samsung Galaxy S22 (Physical Android Phone — AGSL API 33+/34+/35!)
**Estimated duration:** 10–15 minutes  
**Prerequisites:**
- Enable *Developer options* → *USB debugging* on the S22.
- Connect via USB data cable and accept the RSA debugging prompt.
- Ensure Android platform-tools (`adb`) is on `PATH`.

**Exact PowerShell commands:**
```powershell
adb devices -l
adb shell getprop ro.build.version.sdk
adb shell getprop ro.product.model
adb install -r -t "C:\Web Apps\starx-flow-phase7\mobile\composeApp\build\outputs\apk\debug\composeApp-debug.apk"
adb shell am start -n com.starxflow.mobile/.MainActivity --ez starx_preview_fixture true
# Capture real device screenshot + GPU gfxinfo (framestats):
adb shell dumpsys gfxinfo com.starxflow.mobile reset
# Interact for ~15 seconds (scroll Dashboard, open Design Lab, toggle Busy Backdrop & Light X/Y sliders)
adb shell dumpsys gfxinfo com.starxflow.mobile framestats > "$env:USERPROFILE\Desktop\s22-gfxinfo.txt"
adb exec-out screencap -p > "$env:USERPROFILE\Desktop\s22-design-lab.png"
```

**Expected evidence to return:**
1. `s22-design-lab.png` showing real live `GraphicsLayer` AGSL refraction + Fresnel edges + crisp foreground text over the busy striped backdrop (zero blur bleeding into text!).
2. `s22-gfxinfo.txt` confirming `Janky frames`, `50th/90th/95th/99th percentile` frame times (target `<= 16.67ms` at 60Hz or `<= 8.33ms` at 120Hz).
3. Confirmation of: Light & Dark toggle, Reduced Transparency / Motion switches, `Settings -> Devices` preview-before-approve pairing, and Creem Portal opening strictly in system Chrome (never WebView).
4. Optional logcat check for crashes/errors:
   ```powershell
   adb logcat -d -s AndroidRuntime:E StarX*:V | Select-Object -Last 60
   ```

---

## 2. TCL Android TV (10-Foot Read-Only Display + Pairing Flow)
**Estimated duration:** 10 minutes  
**Prerequisites:**
- On TCL TV: *Settings → System → About → Build* (tap 7×) → *Developer options → USB/Network debugging*.
- Note TV LAN IP (e.g., `192.168.1.42`). Must be on the same Wi-Fi/LAN as this PC.

**Exact PowerShell commands:**
```powershell
adb connect <TV_IP>:5555
adb devices -l
adb -s <TV_IP>:5555 shell getprop ro.build.version.sdk
adb -s <TV_IP>:5555 install -r -t "C:\Web Apps\starx-flow-phase7\mobile\tvApp\build\outputs\apk\debug\tvApp-debug.apk"
adb -s <TV_IP>:5555 shell am start -n com.starxflow.tv/.TvMainActivity
adb -s <TV_IP>:5555 exec-out screencap -p > "$env:USERPROFILE\Desktop\tcl-tv-pairing.png"
```

**Expected evidence to return:**
1. `tcl-tv-pairing.png` showing crisp 10-foot layout, zero customer PII pre-pair, D-pad focus ring clearly visible across metric tiles & *Generate Pairing Code* button.
2. Verify D-pad Left/Right/Up/Down navigation and Back button exit cleanly.
3. With a non-prod backend configured, verify *Generate Pairing Code* displays an 8-char code, phone/desktop *Preview & Approve* shows `Android TV Display (android_tv) • tv_display_readonly`, TV transitions to *Connected • Read-Only*, and revoking the device from Settings immediately transitions TV back to *Revoked • Re-pair* on the next poll (and pauses polling while backgrounded!).

---

## 3. `Pixel_10_Pro_XL` Android Emulator (AVD)
**Estimated duration:** 8–10 minutes  
**Prerequisites:**
- Stop Gradle/WSL2/heavy apps first; verify `FreeRAM_GB >= 4.0`:
  ```powershell
  [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB, 2)
  ```

**Exact PowerShell commands:**
```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
& "$sdk\emulator\emulator.exe" -avd Pixel_10_Pro_XL -gpu host -no-snapshot-load -memory 2048
# In a second terminal once booted:
adb wait-for-device
adb install -r -t "C:\Web Apps\starx-flow-phase7\mobile\composeApp\build\outputs\apk\debug\composeApp-debug.apk"
adb shell am start -n com.starxflow.mobile/.MainActivity --ez starx_preview_fixture true
Start-Sleep -Seconds 6
adb exec-out screencap -p > "$env:USERPROFILE\Desktop\pixel10-dashboard.png"
adb shell dumpsys gfxinfo com.starxflow.mobile > "$env:USERPROFILE\Desktop\pixel10-gfxinfo.txt"
# Cleanly shut down emulator when finished:
adb emu kill
```

**Expected evidence to return:**
1. `pixel10-dashboard.png` and `pixel10-gfxinfo.txt` (verify `API >= 35`, AGSL active in Design Lab, `Compact` bottom dock & `More` sheet, `Notifications` deep-link extra routing).
2. Also verify API 29–30 / 31–32 fallback visually if an older AVD image is installed later (do NOT claim runtime verified until tested on each API level).

---

## 4. Deferred External / Non-Local Targets (Honest Boundary)
- **Apple targets (`iPhone`, `iPad`, `macOS`, `Apple Watch`, `Apple TV`)**: Source-ready SwiftUI + KMP (`mobile/apple/`, `mobile/iosApp/`). Requires macOS + Xcode + Apple Developer account for compilation, XCTest execution, Metal profiling, signing, and TestFlight.
- **Linux GUI runtime**: WSL2 `StarX-SXIE-Verify` verifies headless Linux compilation & `.deb` packaging only; real desktop GPU rendering on Linux requires a physical/GUI Linux display session.
- **ChromeOS**: Not physically available locally; Android `EXPANDED` width class covers layout responsiveness only.
