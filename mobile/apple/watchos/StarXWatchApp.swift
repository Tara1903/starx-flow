import SwiftUI

/// StarX Flow watchOS Companion App (M24 — source-ready only; native Xcode build deferred).
/// Mirrors Wear OS security boundary: real `/api/mobile/v1/pairing` (`watch_companion` scope),
/// read-only telemetry sync via `/api/mobile/v1/pairing/verify`, and mandatory iPhone handoff
/// for high/critical risk actions.
@main
struct StarXWatchApp: App {
    var body: some Scene {
        WindowGroup {
            StarXWatchCompanionView()
        }
    }
}

struct StarXWatchCompanionView: View {
    private let client = StarXPairingClient()
    @State private var token: String? = StarXKeychain.read(key: "watch_pairing_token")
    @State private var userCode: String?
    @State private var status = "Ready • Companion"
    @State private var summary = "Pair via iPhone Settings → Devices"
    @State private var pairingTask: Task<Void, Never>?

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Text("StarX")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
                Text(userCode ?? primaryMetricValue)
                    .font(.system(size: userCode != nil ? 20 : 34, weight: .semibold).monospacedDigit())
                    .foregroundStyle(.primary)
                Text(userCode != nil ? "Approve on iPhone" : "\(summary) · \(status)")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)

                if token == nil {
                    Button("Pair Watch") {
                        pairingTask?.cancel()
                        pairingTask = Task { await startPairing() }
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Color(red: 0.29, green: 0.87, blue: 0.65))
                    .foregroundStyle(Color(red: 0.02, green: 0.07, blue: 0.04))
                } else {
                    Button("Open on iPhone") {
                        status = "High-risk actions require iPhone"
                    }
                    .buttonStyle(.bordered)
                }
            }
            .padding()
        }
        .background(Color.black)
        .task { await refreshTelemetry() }
    }

    private var primaryMetricValue: String {
        summary.split(separator: " ").first.map(String.init) ?? "—"
    }

    private func startPairing() async {
        do {
            status = "Requesting code…"
            let deviceId = StarXKeychain.read(key: "watch_device_id") ?? UUID().uuidString
            guard StarXKeychain.save(key: "watch_device_id", value: deviceId) else {
                status = "Keychain storage error"
                return
            }
            let initRes = try await client.initPairing(
                deviceId: deviceId,
                label: "Apple Watch",
                platform: "watchos",
                scope: "watch_companion"
            )
            userCode = initRes.userCode
            guard let deviceCode = initRes.deviceCode else {
                userCode = nil
                status = "Invalid pairing response"
                return
            }
            status = "Approve on iPhone"
            let interval = UInt64(max(initRes.intervalSeconds ?? 5, 5)) * 1_000_000_000
            for _ in 0..<18 {
                try await Task.sleep(nanoseconds: interval)
                let ex = try await client.exchange(deviceCode: deviceCode)
                if let tok = ex.pairingToken, !tok.isEmpty {
                    guard StarXKeychain.save(key: "watch_pairing_token", value: tok) else {
                        userCode = nil
                        status = "Keychain save failed"
                        return
                    }
                    token = tok
                    userCode = nil
                    await refreshTelemetry()
                    return
                }
            }
            userCode = nil
            status = "Code expired"
        } catch is CancellationError {
            return
        } catch {
            userCode = nil
            status = "Expired or offline • Retry"
        }
    }

    private func refreshTelemetry() async {
        guard let tok = token else { return }
        do {
            let (code, resp) = try await client.verify(pairingToken: tok)
            if code == 401 || code == 403 {
                StarXKeychain.delete(key: "watch_pairing_token")
                token = nil
                status = "Revoked • Re-pair"
            } else if (200...299).contains(code), let m = resp?.displayMetrics {
                status = "Paired • Read-Only"
                summary = "\(m.openTasks) tasks • \(m.upcomingBookings) bookings"
            } else if !(200...299).contains(code) {
                status = "Server error (HTTP \(code))"
            }
        } catch {
            status = "Offline • Retry later"
        }
    }
}
