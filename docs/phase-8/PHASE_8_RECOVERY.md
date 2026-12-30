# Phase 8 — Recovery

- **Git Baseline Before Phase 8:** `214526455fba3b3ea7b835602052ab52e4c7b3ce` (`main`, post-Windows notifications build).
- **Previous Web Production Baseline:** `48596713f1e45abf8b3c47994d55743be81b5ac5` (GH Actions run `52753500413`, live FCM Web Push enabled).
- **GitHub Release Tag:** `v1.1.0-phase8` targets `214526455fba3b3ea7b835602052ab52e4c7b3ce`.
- **Rollback Plan:**
  - Website: revert the Phase 8 commit on `main` (zero DB migrations were added in Phase 8) or promote previous Vercel deployment `48596713`.
  - Release binaries: withdraw or mark release tag `v1.1.0-phase8` prerelease/draft on GitHub Releases if an integrity issue is found; Android in-app updater remains gated by `STARX_ANDROID_APPROVED_SHA256`.
  - Local ignored `google-services.json` remains intact at `C:\Web Apps\starx-flow-phase7-release\mobile\composeApp\google-services.json` (contains `com.starxflow.mobile`, `com.starxflow.tv`, `com.starxflow.wear`).
