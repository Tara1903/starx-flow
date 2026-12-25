import SwiftUI

/// StarX Flow macOS Host Wrapper (M24 — source-ready only; native Xcode build deferred).
/// Primary macOS Business OS UI ships via Compose Desktop JVM (`:desktopApp`) with macOS Keychain interop.
@main
struct StarXMacApp: App {
    var body: some Scene {
        WindowGroup("StarX Flow") {
            VStack(spacing: 12) {
                Text("StarX Flow — macOS")
                    .font(.title.bold())
                Text("Launch via Compose Desktop bundle (`:desktopApp:packageDmg`) on macOS host.")
                    .foregroundColor(.secondary)
            }
            .frame(minWidth: 960, minHeight: 640)
            .padding()
        }
    }
}
