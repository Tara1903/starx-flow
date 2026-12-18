# Android device verification

The existing isolated tracked-source fixture used only sdk.dir in local.properties, with no keystore or Firebase configuration. The Gradle wrapper completed :shared:allTests and :composeApp:assembleDebug offline. BUILD SUCCESSFUL, 85 tasks, 15 executed and 70 up-to-date. Earlier isolated clean build passed 11 shared tests. The present build reused previous outputs.

Installable Debug artifact is C:/Web Apps/StarX-Flow-1.0-Isolated-Debug.apk, 26,268,844 bytes, SHA-256 cdea0c79d7aad76b03a4b754be17730fae655c9c07ebfc508efa29b98828ab49. This is the existing local fixture's output and has not been verified on a physical device.

Device checklist using isolated synthetic accounts

1. Install and start the Debug APK, verify login and session recovery.
2. Switch workspace and verify dashboard, inbox, CRM and authorization.
3. Create a supported offline change, reconnect, and verify one durable synchronized result.
4. Exercise network interruption, error feedback and restart.
5. On separately configured authorized Firebase infrastructure, verify a synthetic push notification.

Hosted device testing and iOS/macOS/Xcode remain open. [Build log](evidence/hosted-phase-android-rebuild.txt)
