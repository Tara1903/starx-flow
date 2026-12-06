# StarX Flow Android 1.0.0

Build 6 uses application ID `com.starxflow.mobile`, targets Android API 35, and supports API 26 and later. Its API base is `https://starx-flow.runs-on.dev`.

## Mobile changes

- The dark Compose palette follows website revision `d4685a2`. The launcher, splash, and sign-in use the supplied emerald glass emblem. The Android launcher adapts to the system mask and includes a monochrome layer.
- Navigation announces the selected tab, provides 48 dp touch targets, and uses native selection feedback. On hardware-accelerated Android 13 and later the dark navigation dock uses a cached highlight shader. The existing Compose surfaces provide the fallback.
- Appointment creation uses a scrollable dialog with a date picker and local time entry. The agenda and appointment form use the device time zone. The API still receives UTC instants.
- Android disables cleartext HTTP by default. Its backup and transfer configuration excludes the offline database and shared preferences.
- The foreground inbox refreshes the visible list or thread, scopes results to the selected conversation, and preserves drafts when delivery fails or is unconfirmed.
- When a personal session gains its first workspace, Android rebinds the session only if the server confirms exactly one owned workspace for the same account. Android verifies the new workspace before opening it and clears the previous scope's cached data.
- Cold starts verify the saved workspace with the current access token while it remains valid. Android retries a temporary restoration failure when the network validates again. Firebase delivery uses the saved verified workspace to scope system notifications even when the app is in the background.
- When Android regains a validated connection, the app refreshes notifications and retries eligible workspace updates. Appointment creation stays in the manual outbox. Interrupted booking creation requires calendar verification before another attempt.
- The More menu opens the existing authenticated web dashboard in the system browser. The browser manages its own sign-in and workspace selection. The native app passes no session or workspace identifier.

## Mobile coverage

The app has native sign-in, account settings, workspace switching, dashboard, inbox and human takeover, AI Fleet, AI Playground, CRM, appointments, orders, tasks, automation, analytics, notifications, and subscription and usage information. AI Playground uses the current workspace to preview a receptionist response through the existing simulation endpoint with tools disabled. Available actions remain subject to workspace permissions and plan entitlements.

Use the web dashboard for Lead Finder, saved CRM segmentation and sequences, Google and Microsoft calendar connections, waiver and intake setup, and no-show and reputation recovery. Extended-window messaging remains subject to approval.

The shared tests use fixtures to exercise workspace boundary changes, offline queue reconciliation, session persistence, database migration, API contracts, and Firebase integration behavior. Live authenticated checks and a performance pass on the Galaxy S22 are separate from those tests.

## Local release build

With the existing Android SDK, JDK 17 or newer, production Firebase configuration, and local release signing configuration, run from `mobile`:

```powershell
.\gradlew.bat :shared:testDebugUnitTest :composeApp:lintRelease :composeApp:assembleRelease :composeApp:bundleRelease -x :composeApp:uploadCrashlyticsMappingFileRelease
```

The APK and AAB are created under `composeApp/build/outputs`. The device-testing and website handoff goes in the ignored `mobile/release/` directory. Keep signing files, local configuration, and distribution binaries out of Git.

For the Galaxy S22 pass, install the signed APK with the same release signer as any existing installation. Verify sign-in and session restoration with an authorized test account, switch between authorized test workspaces, exercise the inbox and normal human takeover, create a test appointment, check offline retry and notification routing, and capture performance with the device connected. Use synthetic workspace data for screenshots or walkthroughs. Google Play and Apple App Store remain Coming Soon until their listings are available.

## Direct download after approval

Use a first-party HTTPS release location with an immutable versioned pathname. Supply the verified APK size and SHA-256 to the existing website release metadata and generate the QR from the verified first-party download page. Before exposing either entry point, fetch the hosted APK, confirm its checksum and signer against the local release, and verify the download on an Android device. Keep the APK URL unset until the owner approves distribution.
