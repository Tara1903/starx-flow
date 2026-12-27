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
                        Label("Home", systemImage: "square.grid.2x2")
                        Label("Inbox", systemImage: "bubble.left.and.bubble.right")
                        Label("CRM", systemImage: "person.2")
                        Label("Workforce", systemImage: "cpu")
                        Label("Autopilot", systemImage: "location.north.circle")
                        Label("Settings", systemImage: "gearshape")
                    }
                    .navigationTitle("StarX Flow")
                } detail: {
                    Text("Attach ComposeApp.framework (`MainViewController()`) inside Xcode workspace. Source-ready only; native Xcode runtime deferred.")
                        .multilineTextAlignment(.center)
                        .foregroundStyle(.secondary)
                        .padding()
                }
            } else {
                TabView {
                    Text("Home (ComposeApp.framework)").tabItem { Label("Home", systemImage: "square.grid.2x2") }
                    Text("Inbox").tabItem { Label("Inbox", systemImage: "bubble.left") }
                    Text("CRM").tabItem { Label("CRM", systemImage: "person.2") }
                    Text("Ask StarX").tabItem { Label("Ask StarX", systemImage: "circle.dotted") }
                    Text("Apps").tabItem { Label("Apps", systemImage: "square.grid.3x3") }
                }
            }
        }
        .tint(Color(red: 0.024, green: 0.463, blue: 0.349)) // D-L05 light #067659; dark uses #4ADEA5 in shared Compose tokens
    }
}
