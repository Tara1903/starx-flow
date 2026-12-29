import AuthenticationServices
import CryptoKit
import Foundation
import Security

/// Unified First-Party Browser Authentication for iOS / iPadOS (source-ready pending macOS/Xcode build).
///
/// Uses `ASWebAuthenticationSession` with `prefersEphemeralWebBrowserSession = false` so existing
/// StarX Flow website sessions are reused cleanly. Both "Continue with StarX Flow" (`provider: "starx"`)
/// and "Continue with Google" (`provider: "google"`) route through `/auth/native` with PKCE S256 and
/// exchange single-use authorization codes via `POST /api/auth/native/token`.
public enum StarXBrowserAuthProvider: String, Sendable {
    case starx
    case google
}

public struct StarXNativeTokenResponse: Decodable, Sendable {
    public let access_token: String
    public let refresh_token: String
    public let token_type: String
    public let expires_in: Int
    public let organization_id: String?
    public let provider_used: String?
}

public final class StarXNativeBrowserAuth: NSObject, ASWebAuthenticationPresentationContextProviding {
    private let baseURL: URL
    private let clientId: String
    private let callbackScheme = "starxflow"
    private let redirectUri = "starxflow://auth/callback"
    private var activeSession: ASWebAuthenticationSession?

    public init(baseURL: URL = StarXAppleEnvironment.defaultBaseURL, clientId: String = "starx-ios") {
        precondition(StarXAppleEnvironment.requiresHttps(baseURL), "StarX API base URL must use HTTPS.")
        self.baseURL = baseURL
        self.clientId = clientId
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        #if canImport(UIKit)
        return UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap(\.windows)
            .first(where: \.isKeyWindow) ?? ASPresentationAnchor()
        #else
        return ASPresentationAnchor()
        #endif
    }

    public func authorize(
        provider: StarXBrowserAuthProvider = .starx,
        deviceId: String? = nil,
        deviceLabel: String? = nil,
        platform: String = "ios_phone"
    ) async throws -> StarXNativeTokenResponse {
        let verifier = Self.generateCodeVerifier()
        let challenge = Self.sha256Base64URL(verifier)
        let state = Self.generateRandomBase64URL(byteCount: 32)

        var comps = URLComponents(url: baseURL.appendingPathComponent("auth/native"), resolvingAgainstBaseURL: false)!
        var items: [URLQueryItem] = [
            .init(name: "client_id", value: clientId),
            .init(name: "redirect_uri", value: redirectUri),
            .init(name: "response_type", value: "code"),
            .init(name: "code_challenge", value: challenge),
            .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state),
            .init(name: "provider", value: provider.rawValue),
            .init(name: "platform", value: platform)
        ]
        let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String
        if let deviceId { items.append(.init(name: "device_id", value: deviceId)) }
        if let deviceLabel { items.append(.init(name: "device_label", value: deviceLabel)) }
        if let appVersion { items.append(.init(name: "app_version", value: appVersion)) }
        comps.queryItems = items
        guard let authorizeURL = comps.url else { throw URLError(.badURL) }

        let callbackURL: URL = try await withCheckedThrowingContinuation { continuation in
            DispatchQueue.main.async {
                let session = ASWebAuthenticationSession(
                    url: authorizeURL,
                    callbackURLScheme: self.callbackScheme
                ) { url, error in
                    self.activeSession = nil
                    if let error {
                        continuation.resume(throwing: error)
                    } else if let url {
                        continuation.resume(returning: url)
                    } else {
                        continuation.resume(throwing: URLError(.cancelled))
                    }
                }
                session.presentationContextProvider = self
                session.prefersEphemeralWebBrowserSession = false
                self.activeSession = session
                session.start()
            }
        }

        let parsed = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)
        guard parsed?.scheme == callbackScheme, parsed?.host == "auth", parsed?.path == "/callback" else {
            throw NSError(domain: "StarXAuth", code: 400, userInfo: [NSLocalizedDescriptionKey: "Unexpected callback URI."])
        }
        var seen = Set<String>()
        let criticalKeys: Set<String> = ["code", "state", "error"]
        var query: [String: String] = [:]
        for item in parsed?.queryItems ?? [] {
            guard let val = item.value else { continue }
            if criticalKeys.contains(item.name) && seen.contains(item.name) {
                throw NSError(domain: "StarXAuth", code: 400, userInfo: [NSLocalizedDescriptionKey: "Duplicate callback parameter rejected."])
            }
            seen.insert(item.name)
            query[item.name] = val
        }
        if let err = query["error"] {
            throw NSError(domain: "StarXAuth", code: 403, userInfo: [NSLocalizedDescriptionKey: "Authorization cancelled or denied: \(err)"])
        }
        guard let returnedState = query["state"], Self.constantTimeEqual(returnedState, state) else {
            throw NSError(domain: "StarXAuth", code: 400, userInfo: [NSLocalizedDescriptionKey: "OAuth state verification failed."])
        }
        guard let code = query["code"], code.hasPrefix("sxna_") else {
            throw NSError(domain: "StarXAuth", code: 400, userInfo: [NSLocalizedDescriptionKey: "Missing authorization code."])
        }

        var req = URLRequest(url: baseURL.appendingPathComponent("api/auth/native/token"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "grant_type": "authorization_code",
            "code": code,
            "client_id": clientId,
            "redirect_uri": redirectUri,
            "code_verifier": verifier
        ])
        let ephemeral = URLSession(configuration: .ephemeral)
        defer { ephemeral.finishTasksAndInvalidate() }
        let (data, response) = try await ephemeral.data(for: req)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw URLError(.userAuthenticationRequired)
        }
        let tokens = try JSONDecoder().decode(StarXNativeTokenResponse.self, from: data)
        guard StarXKeychain.save(key: "starx_access_token", value: tokens.access_token),
              StarXKeychain.save(key: "starx_refresh_token", value: tokens.refresh_token) else {
            throw NSError(domain: "StarXAuth", code: 500, userInfo: [NSLocalizedDescriptionKey: "Could not securely store session credentials."])
        }
        return tokens
    }

    private static func constantTimeEqual(_ a: String, _ b: String) -> Bool {
        let ab = Array(a.utf8)
        let bb = Array(b.utf8)
        guard ab.count == bb.count else { return false }
        var diff: UInt8 = 0
        for i in ab.indices { diff |= ab[i] ^ bb[i] }
        return diff == 0
    }

    public func cancel() {
        activeSession?.cancel()
        activeSession = nil
    }

    private static func generateCodeVerifier() -> String {
        generateRandomBase64URL(byteCount: 48)
    }

    private static func generateRandomBase64URL(byteCount: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: byteCount)
        precondition(SecRandomCopyBytes(kSecRandomDefault, byteCount, &bytes) == errSecSuccess)
        return Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    private static func sha256Base64URL(_ input: String) -> String {
        let digest = SHA256.hash(data: Data(input.utf8))
        return Data(digest).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
