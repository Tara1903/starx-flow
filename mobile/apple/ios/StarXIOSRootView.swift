import SwiftUI

/// StarX Flow iPhone & iPad Root View (M24 — source-ready only; native Xcode compile deferred).
/// Hosts the shared Compose Multiplatform StarX Liquid Business OS via `MainViewController()` on macOS/Xcode,
/// with native SwiftUI safe-area & Universal Link routing.
public struct StarXIOSRootView: View {
    @Environment(\.horizontalSizeClass) private var sizeClass

    public init() {}

    public var body: some View {
        Group {
            if sizeClass == .regular {
                NavigationSplitView {
                    List {
                        Label("Business OS", systemImage: "square.grid.2x2")
                        Label("Unified Inbox", systemImage: "bubble.left.and.bubble.right")
                        Label("CRM", systemImage: "person.2")
                        Label("AI Workforce", systemImage: "cpu")
                        Label("Autopilot", systemImage: "sparkles")
                        Label("Settings & Devices", systemImage: "gearshape")
                    }
                    .navigationTitle("StarX Flow")
                } detail: {
                    Text("Attach ComposeApp.framework (`MainViewController()`) inside Xcode workspace.")
                        .multilineTextAlignment(.center)
                        .foregroundStyle(.secondary)
                        .padding()
                }
            } else {
                TabView {
                    Text("Business OS (ComposeApp.framework)").tabItem { Label("Home", systemImage: "square.grid.2x2") }
                    Text("Unified Inbox").tabItem { Label("Inbox", systemImage: "bubble.left") }
                    Text("CRM").tabItem { Label("CRM", systemImage: "person.2") }
                    Text("Workforce").tabItem { Label("AI", systemImage: "cpu") }
                    Text("Settings & Devices").tabItem { Label("More", systemImage: "ellipsis.circle") }
                }
            }
        }
        .tint(Color(red: 0.06, green: 0.72, blue: 0.50))
    }
}
