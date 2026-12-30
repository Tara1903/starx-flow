# Phase 8 — Security

- **Secrets Hygiene:** Verified `desktopApp/build/generated/starxEnv/starx-env.properties` contains only the 4 public keys (`starx.supabaseUrl`, `starx.supabaseAnonKey`, `starx.env`, `starx.apiBaseUrl`). Keystores, `keystore-pass.txt`, `.env*`, and `google-services.json` are excluded from Git and GitHub Releases.
- **Artifact Integrity:** Every binary URL on `/download` and `/api/releases/catalog` points strictly to HTTPS GitHub Release `v1.1.0-phase8` with an immutable 64-character lowercase SHA-256 digest matching `SHA256SUMS.txt`.
- **Android Signing:** All 5 APKs verified with `apksigner verify`; phone/tablet/foldable splits verified with APK Signature Scheme v3 (`E9:BA:16:60:16:E2:FF:F0:70:D3:5D:68:2C:09:60:72:82:1F:CB:90:71:F6:D8:5B:B0:5F:15:7E:23:50:4B:90`), matching `ANDROID_APP_LINK_SHA256_FINGERPRINTS` on Vercel Production.
- **Windows Signing Honesty:** EV Authenticode signing is unavailable under the ₹0 phase budget; Windows SmartScreen caution and SHA-256 verification commands are surfaced transparently before download.
- **No Unverified Downloads:** Unavailable/blocked platforms return zero binary artifacts (`artifacts: []`, `getPrimaryDownloadArtifact() === null`).
- **Popup Safety:** Zero tracking cookies or intrusive redirects; local/session storage handles only the 7-day snooze and session display cap.
- **Native Updater Isolation:** `/api/downloads/android` and `/api/mobile/v1/releases/latest` remain unchanged and protected by `STARX_ANDROID_APPROVED_SHA256` gating.
