import Foundation
import Security

/// Shared StarX Flow Apple API & Keychain bridge (M24 — source-ready only; Xcode build deferred).
/// Reuses the exact additive Phase 7 native contracts (`v1.1`). Zero Polar, zero embedded payment WebViews.
public enum StarXAppleEnvironment {
    public static let defaultBaseURL = URL(string: "https://starx-flow.runs-on.dev")!
    public static let otpAlphabet = Set("23456789ABCDEFGHJKMNPQRSTUVWXYZ")
    public static let otpLength = 8

    public static func validateOtp(_ raw: String) -> String? {
        let normalized = raw.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
        guard normalized.count == otpLength else { return "Enter the exact 8-character verification code." }
        guard normalized.allSatisfy({ otpAlphabet.contains($0) }) else {
            return "Verification codes exclude ambiguous characters (0, O, 1, I, L)."
        }
        return nil
    }

    public static func requiresHttps(_ url: URL) -> Bool {
        url.scheme?.lowercased() == "https" && url.host != nil
    }
}

public struct StarXDisplayMetrics: Decodable {
    public let activeWorkflows: Int
    public let openTasks: Int
    public let upcomingBookings: Int
    public let totalLeads: Int
}

public struct StarXPairingInitResponse: Decodable {
    public let success: Bool
    public let pairingId: String?
    public let deviceCode: String?
    public let userCode: String?
    public let pairingScope: String?
    public let intervalSeconds: Int?
}

public struct StarXPairingExchangeResponse: Decodable {
    public let success: Bool
    public let pairingToken: String?
    public let pairingScope: String?
    public let reason: String?
}

public struct StarXPairingVerifyResponse: Decodable {
    public let success: Bool
    public let pairingScope: String?
    public let displayMetrics: StarXDisplayMetrics?
    public let reason: String?
}

public enum StarXKeychain {
    private static let service = "com.starxflow.native.apple"

    public static func save(key: String, value: String) -> Bool {
        guard let data = value.data(using: .utf8) else { return false }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key
        ]
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        let updateStatus = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if updateStatus == errSecSuccess { return true }
        guard updateStatus == errSecItemNotFound else { return false }
        var insert = query
        attributes.forEach { insert[$0.key] = $0.value }
        return SecItemAdd(insert as CFDictionary, nil) == errSecSuccess
    }

    public static func read(key: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var ref: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &ref)
        guard status == errSecSuccess, let data = ref as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    public static func delete(key: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key
        ]
        SecItemDelete(query as CFDictionary)
    }
}

public actor StarXPairingClient {
    private let baseURL: URL
    private let session: URLSession

    public init(baseURL: URL = StarXAppleEnvironment.defaultBaseURL, session: URLSession = .shared) {
        precondition(StarXAppleEnvironment.requiresHttps(baseURL), "StarX API base URL must use HTTPS.")
        self.baseURL = baseURL
        self.session = session
    }

    public func initPairing(deviceId: String, label: String, platform: String, scope: String) async throws -> StarXPairingInitResponse {
        var req = URLRequest(url: baseURL.appendingPathComponent("api/mobile/v1/pairing"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: String] = [
            "action": "init",
            "deviceId": deviceId,
            "deviceLabel": label,
            "platform": platform,
            "pairingScope": scope
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await session.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200...299).contains(status) else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(StarXPairingInitResponse.self, from: data)
    }

    public func exchange(deviceCode: String) async throws -> StarXPairingExchangeResponse {
        var req = URLRequest(url: baseURL.appendingPathComponent("api/mobile/v1/pairing"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["action": "exchange", "deviceCode": deviceCode])
        let (data, response) = try await session.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200...299).contains(status) || status == 202 else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(StarXPairingExchangeResponse.self, from: data)
    }

    public func verify(pairingToken: String) async throws -> (Int, StarXPairingVerifyResponse?) {
        var req = URLRequest(url: baseURL.appendingPathComponent("api/mobile/v1/pairing/verify"))
        req.httpMethod = "GET"
        req.setValue("Bearer \(pairingToken)", forHTTPHeaderField: "Authorization")
        let (data, response) = try await session.data(for: req)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        let decoded = try? JSONDecoder().decode(StarXPairingVerifyResponse.self, from: data)
        return (code, decoded)
    }
}
