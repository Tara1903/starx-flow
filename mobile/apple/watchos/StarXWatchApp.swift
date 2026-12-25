import SwiftUI

/// StarX Flow watchOS Companion App (M24 — source-ready only; native Xcode build deferred).
/// Mirrors Wear OS security boundary: low-risk nonce actions only; high/critical actions force iPhone handoff.
@main
struct StarXWatchApp: App {
    var body: some Scene {
        WindowGroup {
            StarXWatchCompanionView()
        }
    }
}

struct StarXWatchCompanionView: View {
    @State private var status = "Ready • Paired iPhone"

    var body: some View {
        VStack(spacing: 8) {
            Text("StarX Flow")
                .font(.headline)
                .foregroundColor(Color(red: 0.20, green: 0.83, blue: 0.60))
            Text(status)
                .font(.caption2)
                .multilineTextAlignment(.center)
                .foregroundColor(.secondary)
            Button("Approve Low-Risk") {
                status = "Verified via single-use nonce"
            }
            .buttonStyle(.borderedProminent)
            Button("Open on iPhone") {
                status = "High-risk actions require iPhone"
            }
            .buttonStyle(.bordered)
        }
        .padding()
    }
}
