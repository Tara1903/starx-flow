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
    @State private var pairingTask: Task<Void, Never>?
    @State private var burnInOffset: CGSize = .zero

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            HStack {
                VStack(alignment: .leading, spacing: 6) {
                    Text("StarX Mission Control")
                        .font(.system(size: 44, weight: .semibold))
                    Text("Read-only aggregate display · Zero customer PII · tvOS 16+ · Source-ready")
                        .font(.title3)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Text(userCode.map { "CODE: \($0)" } ?? status)
                    .font(.title3.monospacedDigit().bold())
                    .foregroundStyle(Color(red: 0.29, green: 0.87, blue: 0.65))
                    .padding(.horizontal, 24)
                    .padding(.vertical, 14)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18))
            }
            HStack(spacing: 24) {
                MetricTile(title: "Total Leads", value: metrics.map { "\($0.totalLeads)" } ?? "—")
                MetricTile(title: "Upcoming Bookings", value: metrics.map { "\($0.upcomingBookings)" } ?? "—")
                MetricTile(title: "Open Tasks", value: metrics.map { "\($0.openTasks)" } ?? "—")
                MetricTile(title: "Active Workflows", value: metrics.map { "\($0.activeWorkflows)" } ?? "—")
            }
            Button(token == nil ? "Generate Pairing Code" : "Re-pair Display") {
                pairingTask?.cancel()
                pairingTask = Task { await startPairing() }
            }
        }
        .offset(burnInOffset)
        .padding(56)
        .background(Color.black)
        .task {
            var step = 0
            while !Task.isCancelled {
                await pollMetrics()
                step = (step + 1) % 4
                burnInOffset = step == 1 ? CGSize(width: 3, height: 2) : step == 2 ? CGSize(width: -3, height: -2) : .zero
                try? await Task.sleep(nanoseconds: 30_000_000_000)
            }
        }
    }

    private func startPairing() async {
        do {
            let deviceId = StarXKeychain.read(key: "tv_device_id") ?? UUID().uuidString
            guard StarXKeychain.save(key: "tv_device_id", value: deviceId) else {
                status = "Keychain storage error"
                return
            }
            let initRes = try await client.initPairing(
                deviceId: deviceId,
                label: "Apple TV Display",
                platform: "tvos",
                scope: "tv_display_readonly"
            )
            userCode = initRes.userCode
            guard let deviceCode = initRes.deviceCode else {
                userCode = nil
                status = "Invalid pairing response"
                return
            }
            status = "Approve on phone or desktop"
            let interval = UInt64(max(initRes.intervalSeconds ?? 5, 5)) * 1_000_000_000
            for _ in 0..<24 {
                try await Task.sleep(nanoseconds: interval)
                let ex = try await client.exchange(deviceCode: deviceCode)
                if let tok = ex.pairingToken, !tok.isEmpty {
                    guard StarXKeychain.save(key: "tv_pairing_token", value: tok) else {
                        userCode = nil
                        status = "Keychain save failed"
                        return
                    }
                    token = tok
                    userCode = nil
                    await pollMetrics()
                    return
                }
            }
            userCode = nil
            status = "Code expired"
        } catch is CancellationError {
            return
        } catch {
            userCode = nil
            status = "Pairing expired or connection error"
        }
    }

    private func pollMetrics() async {
        guard let tok = token else { return }
        do {
            let (code, resp) = try await client.verify(pairingToken: tok)
            if code == 401 || code == 403 {
                StarXKeychain.delete(key: "tv_pairing_token")
                token = nil
                metrics = nil
                status = "Revoked • Re-pair"
            } else if (200...299).contains(code) {
                metrics = resp?.displayMetrics
                status = "Connected • Read-Only"
            } else {
                status = "Server error (HTTP \(code))"
            }
        } catch {
            status = "Offline • Reconnecting…"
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
