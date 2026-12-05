# StarX Flow Android 1.0.0

Build 2 uses application ID `com.starxflow.mobile`, targets Android API 35, and supports API 26 and later. Its API base is `https://starx-flow.runs-on.dev`.

## Mobile changes

- The dark Compose palette, launcher, splash, and sign-in mark use the Liquid Emerald colors and the established StarX emblem from website revision `d4685a2`.
- Navigation announces the selected tab and provides 48 dp touch targets. Startup finishes the existing session restoration attempt before offering sign-in.
- Appointment creation uses a date picker and local time entry. The agenda and appointment form use the device time zone. The API still receives UTC instants.
- Android disables cleartext HTTP by default. Its backup and transfer configuration excludes the offline database and shared preferences.
- The More menu opens the existing authenticated web dashboard in the system browser. The browser manages its own sign-in and workspace selection. The native app passes no session or workspace identifier.

## Mobile coverage

The existing app has native sign-in, account settings, workspace switching, dashboard, inbox and human takeover, AI Fleet, CRM, appointments, orders, tasks, automation, analytics, notifications, and subscription and usage information. Available actions remain subject to workspace permissions and plan entitlements.

Use the web dashboard for AI Playground, Lead Finder, CRM segmentation and sequences, Google and Microsoft calendar connections, waiver and intake setup, and no-show and reputation recovery. Extended-window messaging remains subject to approval.

The shared tests use fixtures to exercise workspace boundary changes, offline queue reconciliation, session persistence, database migration, API contracts, and Firebase integration behavior. Live authenticated checks and a performance pass on the Galaxy S22 are separate from those tests.

## Local release build

With the existing Android SDK, JDK 17 or newer, production Firebase configuration, and local release signing configuration, run from `mobile`:

```powershell
.\gradlew.bat :shared:testDebugUnitTest :composeApp:lintRelease :composeApp:assembleRelease :composeApp:bundleRelease -x :composeApp:uploadCrashlyticsMappingFileRelease
```

The APK and AAB are created under `composeApp/build/outputs`. The website and device-testing handoff goes in `build/release-evidence/android-1.0.0`. Keep signing files, configuration, and build outputs local.

For the Galaxy S22 pass, install the signed APK with the same release signer as any existing installation. Verify sign-in and session restoration with an authorized test account, switch between authorized test workspaces, exercise the inbox and normal human takeover, create a test appointment, check offline retry and notification routing, and capture performance with the device connected. Use synthetic workspace data for screenshots or walkthroughs. Google Play and Apple App Store remain Coming Soon until their listings are available.
