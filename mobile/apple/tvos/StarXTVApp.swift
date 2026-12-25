import SwiftUI

/// StarX Flow tvOS 10-foot Read-Only Display App (M24 — source-ready only; native Xcode build deferred).
/// Uses `/api/mobile/v1/pairing` (`tv_display_readonly`, 5-minute TTL, zero stored PII pre-pairing).
@main
struct StarXTVApp: App {
    var body: some Scene {
        WindowGroup {
            StarXTVDashboardView()
        }
    }
}

struct StarXTVDashboardView: View {
    @State private var pairingStatus = "Awaiting short-TTL device-code pairing"

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            HStack {
                VStack(alignment: .leading) {
                    Text("StarX Flow Live Display")
                        .font(.largeTitle.bold())
                    Text("Read-only workspace telemetry • tvOS 16+")
                        .font(.title3)
                        .foregroundColor(.secondary)
                }
                Spacer()
                Text(pairingStatus)
                    .font(.callout)
                    .padding(16)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16))
            }
            HStack(spacing: 28) {
                MetricTile(title: "Active Conversations", value: "—")
                MetricTile(title: "Upcoming Bookings", value: "—")
                MetricTile(title: "AI Workforce Active", value: "—")
            }
            Button("Generate Pairing Code") {
                pairingStatus = "Request via /api/mobile/v1/pairing"
            }
        }
        .padding(60)
    }
}

private struct MetricTile: View {
    let title: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(.headline).foregroundColor(.secondary)
            Text(value).font(.system(size: 54, weight: .bold))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(32)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 20))
        .focusable(true)
    }
}
