package com.starxflow.shared.auth

import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi

/**
 * Pure Kotlin Multiplatform PKCE S256 & OAuth state helper (M05 — system browser only, zero embedded WebView).
 * Uses OS-backed CSPRNG (`SecureRandom` on JVM/Android, `SecRandomCopyBytes` on iOS/Apple) with
 * rejection sampling for zero modulo bias (H2)!
 */
@OptIn(ExperimentalEncodingApi::class)
object PkceHelper {
    private val urlAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"

    fun generateCodeVerifier(length: Int = 64): String {
        val safeLen = length.coerceIn(43, 128)
        val out = CharArray(safeLen)
        var filled = 0
        // 66-char alphabet: reject bytes >= 198 (66 * 3) to eliminate modulo bias
        val limit = (256 / urlAlphabet.length) * urlAlphabet.length
        while (filled < safeLen) {
            val chunk = platformSecureRandomBytes(safeLen - filled + 16)
            for (b in chunk) {
                val u = b.toInt() and 0xFF
                if (u < limit && filled < safeLen) {
                    out[filled++] = urlAlphabet[u % urlAlphabet.length]
                }
            }
        }
        return out.concatToString()
    }

    fun generateState(): String =
        Base64.UrlSafe.encode(platformSecureRandomBytes(32)).trimEnd('=')

    fun sha256CodeChallenge(verifier: String): String {
        val digest = platformSha256(verifier.encodeToByteArray())
        return Base64.UrlSafe.encode(digest).trimEnd('=')
    }

    fun buildAuthorizeUrl(
        authorizeEndpoint: String,
        clientId: String,
        redirectUri: String,
        scope: String,
        state: String,
        codeChallenge: String
    ): String {
        require(authorizeEndpoint.startsWith("https://")) { "OAuth authorization endpoint must use HTTPS." }
        return "$authorizeEndpoint?response_type=code" +
            "&client_id=${enc(clientId)}" +
            "&redirect_uri=${enc(redirectUri)}" +
            "&scope=${enc(scope)}" +
            "&state=${enc(state)}" +
            "&code_challenge=${enc(codeChallenge)}" +
            "&code_challenge_method=S256"
    }

    /**
     * Builds a Supabase GoTrue PKCE S256 authorize URL.
     * GoTrue consumes/drops any outer `state` query param before redirecting back to `redirect_to`,
     * so we attach our CSPRNG correlation nonce as `starx_state` inside `redirect_to` (which GoTrue
     * preserves across the OAuth round-trip alongside `?code=...`).
     */
    fun buildSupabaseAuthorizeUrl(
        supabaseUrl: String,
        redirectUri: String,
        state: String,
        codeChallenge: String,
        provider: String = "google"
    ): String {
        val cleanBase = supabaseUrl.trim().trimEnd('/')
        require(cleanBase.startsWith("https://")) { "Supabase URL must use HTTPS." }
        require(provider.matches(Regex("^[a-z0-9_-]{2,32}$"))) { "Invalid OAuth provider identifier." }
        val sep = if ('?' in redirectUri) '&' else '?'
        val callbackWithState = "$redirectUri${sep}starx_state=${enc(state)}"
        return "$cleanBase/auth/v1/authorize" +
            "?provider=${enc(provider)}" +
            "&redirect_to=${enc(callbackWithState)}" +
            "&code_challenge=${enc(codeChallenge)}" +
            "&code_challenge_method=S256"
    }

    private fun enc(v: String) = buildString {
        for (b in v.encodeToByteArray()) {
            val c = b.toInt() and 0xFF
            val ch = c.toChar()
            if (ch in 'A'..'Z' || ch in 'a'..'z' || ch in '0'..'9' || ch == '-' || ch == '_' || ch == '.' || ch == '~') {
                append(ch)
            } else {
                append('%')
                append(c.toString(16).uppercase().padStart(2, '0'))
            }
        }
    }
}

internal expect fun platformSha256(input: ByteArray): ByteArray
internal expect fun platformSecureRandomBytes(size: Int): ByteArray
