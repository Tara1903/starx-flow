import SwiftUI

/// StarX Flow tvOS 10-foot Read-Only Display App (M24 — source-ready only; native Xcode build deferred).
/// Uses `/api/mobile/v1/pairing` (`tv_display_readonly`, 5-minute TTL, zero stored PII pre-pairing)
/// and polls aggregate-only metrics via `GET /api/mobile/v1/pairing/verify`.
@main
struct StarXTVApp: App {
    var body: some Scene {
        WindowGroup {
            StarXTVDashboardView()
        }
    }
}

struct StarXTVDashboardView: View {
    private let client = StarXPairingClient()
    @State private var token: String? = StarXKeychain.read(key: "tv_pairing_token")
    @State private var userCode: String?
    @State private var metrics: StarXDisplayMetrics?
    @State private var status = "Awaiting pairing"

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            HStack {
                VStack(alignment: .leading, spacing: 6) {
                    Text("StarX Flow Live Display")
                        .font(.largeTitle.bold())
                    Text("Read-only aggregate telemetry • Zero customer PII • tvOS 16+")
                        .font(.title3)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Text(userCode.map { "CODE: \($0)" } ?? status)
                    .font(.title3.monospacedDigit().bold())
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16))
            }
            HStack(spacing: 24) {
                MetricTile(title: "Total Leads", value: metrics.map { "\($0.totalLeads)" } ?? "—")
                MetricTile(title: "Upcoming Bookings", value: metrics.map { "\($0.upcomingBookings)" } ?? "—")
                MetricTile(title: "Open Tasks", value: metrics.map { "\($0.openTasks)" } ?? "—")
                MetricTile(title: "Active Workflows", value: metrics.map { "\($0.activeWorkflows)" } ?? "—")
            }
            Button(token == nil ? "Generate Pairing Code" : "Re-pair Display") {
                Task { await startPairing() }
            }
        }
        .padding(56)
        .task {
            while !Task.isCancelled {
                await pollMetrics()
                try? await Task.sleep(nanoseconds: 30_000_000_000)
            }
        }
    }

    private func startPairing() async {
        do {
            let deviceId = StarXKeychain.read(key: "tv_device_id") ?? UUID().uuidString
            _ = StarXKeychain.save(key: "tv_device_id", value: deviceId)
            let initRes = try await client.initPairing(
                deviceId: deviceId,
                label: "Apple TV Display",
                platform: "tvos",
                scope: "tv_display_readonly"
            )
            userCode = initRes.userCode
            guard let deviceCode = initRes.deviceCode else { return }
            status = "Approve on phone or desktop"
            let interval = UInt64(max(initRes.intervalSeconds ?? 5, 5)) * 1_000_000_000
            for _ in 0..<24 {
                try await Task.sleep(nanoseconds: interval)
                let ex = try await client.exchange(deviceCode: deviceCode)
                if let tok = ex.pairingToken, !tok.isEmpty {
                    _ = StarXKeychain.save(key: "tv_pairing_token", value: tok)
                    token = tok
                    userCode = nil
                    await pollMetrics()
                    return
                }
            }
            userCode = nil
            status = "Code expired"
        } catch {
            status = "Connection error"
        }
    }

    private func pollMetrics() async {
        guard let tok = token else { return }
        if let (code, resp) = try? await client.verify(pairingToken: tok) {
            if code == 401 || code == 403 {
                StarXKeychain.delete(key: "tv_pairing_token")
                token = nil
                metrics = nil
                status = "Revoked • Re-pair"
            } else {
                metrics = resp?.displayMetrics
                status = "Connected • Read-Only"
            }
        }
    }
}

private struct MetricTile: View {
    let title: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(.headline).foregroundStyle(.secondary)
            Text(value).font(.system(size: 48, weight: .bold).monospacedDigit())
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(28)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 20))
        .focusable(true)
    }
}
