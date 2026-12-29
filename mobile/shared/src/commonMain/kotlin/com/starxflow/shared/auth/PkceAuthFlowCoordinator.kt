package com.starxflow.shared.auth

import kotlinx.datetime.Clock
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
private data class PersistedPkceTx(
    val state: String,
    val codeVerifier: String,
    val redirectUri: String,
    val expiresAtEpochMs: Long,
    val clientId: String = "",
    val provider: String = "starx"
)

data class PendingPkceAuthorization(
    val state: String,
    val codeVerifier: String,
    val codeChallenge: String,
    val redirectUri: String,
    val authorizeUrl: String,
    val expiresAtEpochMs: Long
)

sealed interface PkceCallbackResult {
    data class Verified(
        val code: String,
        val state: String,
        val codeVerifier: String,
        val redirectUri: String,
        val clientId: String = ""
    ) : PkceCallbackResult

    data class Rejected(val reason: String) : PkceCallbackResult
}

/**
 * Pure KMP coordinator enforcing PKCE S256 redirect security (M05 — system browser only, zero WebViews):
 * - High-entropy CSPRNG state + verifier via [PkceHelper].
 * - Strict TTL expiration (default 10 minutes).
 * - Exact redirect URI match (`scheme`, `authority`, `path`).
 * - Constant-time `state` comparison.
 * - Single-use replay rejection.
 */
class PkceAuthFlowCoordinator(
    private val nowMs: () -> Long = { Clock.System.now().toEpochMilliseconds() }
) {
    private data class StoredTx(
        val state: String,
        val codeVerifier: String,
        val redirectUri: String,
        val expiresAtEpochMs: Long,
        val clientId: String = "",
        val provider: String = "starx",
        var consumed: Boolean = false
    )

    private val pending = mutableMapOf<String, StoredTx>()

    fun begin(
        authorizeEndpoint: String,
        clientId: String,
        redirectUri: String,
        scope: String = "openid profile email",
        ttlMs: Long = DEFAULT_TTL_MS
    ): PendingPkceAuthorization {
        require(authorizeEndpoint.startsWith("https://")) { "Authorize endpoint must use HTTPS." }
        require(isAllowedRedirectUri(redirectUri)) { "Redirect URI must be loopback HTTP or app-link HTTPS/starxflow scheme." }
        pruneExpired(nowMs())

        val verifier = PkceHelper.generateCodeVerifier()
        val challenge = PkceHelper.sha256CodeChallenge(verifier)
        val state = PkceHelper.generateState()
        val expiresAt = nowMs() + ttlMs.coerceIn(60_000L, 900_000L)
        val url = PkceHelper.buildAuthorizeUrl(
            authorizeEndpoint = authorizeEndpoint,
            clientId = clientId,
            redirectUri = redirectUri,
            scope = scope,
            state = state,
            codeChallenge = challenge
        )
        pending[state] = StoredTx(
            state = state,
            codeVerifier = verifier,
            redirectUri = redirectUri,
            expiresAtEpochMs = expiresAt
        )
        return PendingPkceAuthorization(
            state = state,
            codeVerifier = verifier,
            codeChallenge = challenge,
            redirectUri = redirectUri,
            authorizeUrl = url,
            expiresAtEpochMs = expiresAt
        )
    }

    fun beginSupabaseOAuth(
        supabaseUrl: String,
        redirectUri: String,
        provider: String = "google",
        ttlMs: Long = DEFAULT_TTL_MS
    ): PendingPkceAuthorization {
        val cleanBase = supabaseUrl.trim().trimEnd('/')
        require(cleanBase.startsWith("https://")) { "Supabase URL must use HTTPS." }
        require(isAllowedRedirectUri(redirectUri)) { "Redirect URI must be loopback HTTP or app-link HTTPS/starxflow scheme." }
        pruneExpired(nowMs())

        val verifier = PkceHelper.generateCodeVerifier()
        val challenge = PkceHelper.sha256CodeChallenge(verifier)
        val state = PkceHelper.generateState()
        val expiresAt = nowMs() + ttlMs.coerceIn(60_000L, 900_000L)
        val url = PkceHelper.buildSupabaseAuthorizeUrl(
            supabaseUrl = cleanBase,
            redirectUri = redirectUri,
            state = state,
            codeChallenge = challenge,
            provider = provider
        )
        pending[state] = StoredTx(
            state = state,
            codeVerifier = verifier,
            redirectUri = redirectUri,
            expiresAtEpochMs = expiresAt
        )
        return PendingPkceAuthorization(
            state = state,
            codeVerifier = verifier,
            codeChallenge = challenge,
            redirectUri = redirectUri,
            authorizeUrl = url,
            expiresAtEpochMs = expiresAt
        )
    }

    fun beginFirstPartyAuth(
        apiBaseUrl: String,
        clientId: String,
        redirectUri: String,
        provider: String = "starx",
        deviceId: String? = null,
        deviceLabel: String? = null,
        platform: String? = null,
        appVersion: String? = null,
        allowLoopbackHttp: Boolean = false,
        ttlMs: Long = DEFAULT_TTL_MS
    ): PendingPkceAuthorization {
        require(isAllowedRedirectUri(redirectUri)) { "Redirect URI must be loopback HTTP or app-link HTTPS/starxflow scheme." }
        pruneExpired(nowMs())

        val verifier = PkceHelper.generateCodeVerifier()
        val challenge = PkceHelper.sha256CodeChallenge(verifier)
        val state = PkceHelper.generateState()
        val expiresAt = nowMs() + ttlMs.coerceIn(60_000L, 900_000L)
        val normalizedProvider = if (provider.equals("google", ignoreCase = true)) "google" else "starx"
        val url = PkceHelper.buildFirstPartyAuthorizeUrl(
            apiBaseUrl = apiBaseUrl,
            clientId = clientId,
            redirectUri = redirectUri,
            state = state,
            codeChallenge = challenge,
            provider = normalizedProvider,
            deviceId = deviceId,
            deviceLabel = deviceLabel,
            platform = platform,
            appVersion = appVersion,
            allowLoopbackHttp = allowLoopbackHttp
        )
        pending[state] = StoredTx(
            state = state,
            codeVerifier = verifier,
            redirectUri = redirectUri,
            expiresAtEpochMs = expiresAt,
            clientId = clientId,
            provider = normalizedProvider
        )
        return PendingPkceAuthorization(
            state = state,
            codeVerifier = verifier,
            codeChallenge = challenge,
            redirectUri = redirectUri,
            authorizeUrl = url,
            expiresAtEpochMs = expiresAt
        )
    }

    fun exportPendingTx(state: String): String? {
        val tx = pending[state] ?: return null
        if (tx.consumed || nowMs() > tx.expiresAtEpochMs) return null
        return Json.encodeToString(
            PersistedPkceTx(
                state = tx.state,
                codeVerifier = tx.codeVerifier,
                redirectUri = tx.redirectUri,
                expiresAtEpochMs = tx.expiresAtEpochMs,
                clientId = tx.clientId,
                provider = tx.provider
            )
        )
    }

    fun restorePendingTx(encoded: String): Boolean {
        val parsed = runCatching { Json.decodeFromString<PersistedPkceTx>(encoded) }.getOrNull() ?: return false
        if (parsed.state.isBlank() || parsed.codeVerifier.isBlank() || !isAllowedRedirectUri(parsed.redirectUri)) return false
        if (nowMs() > parsed.expiresAtEpochMs) return false
        if (pending.containsKey(parsed.state)) return true
        pending[parsed.state] = StoredTx(
            state = parsed.state,
            codeVerifier = parsed.codeVerifier,
            redirectUri = parsed.redirectUri,
            expiresAtEpochMs = parsed.expiresAtEpochMs,
            clientId = parsed.clientId,
            provider = parsed.provider
        )
        return true
    }

    fun cancelPending(state: String? = null) {
        if (state == null) pending.clear() else pending.remove(state)
    }

    fun validateAndConsumeCallback(callbackUri: String): PkceCallbackResult {
        val now = nowMs()
        val base = callbackUri.substringBefore('?').substringBefore('#')
        val query = callbackUri.substringAfter('?', "").substringBefore('#')
        val params = parseQueryParams(query) ?: return PkceCallbackResult.Rejected(
            "Malformed callback: duplicate OAuth parameters rejected."
        )

        val returnedState = (params["state"] ?: params["starx_state"])?.takeIf { it.isNotBlank() }
        val returnedError = params["error"]
        if (!returnedError.isNullOrBlank()) {
            returnedState?.let { pending.remove(it) }
            val detail = params["error_description"]?.takeIf { it.isNotBlank() }
            val msg = if (detail != null) "$returnedError: $detail" else returnedError
            return PkceCallbackResult.Rejected("Authorization cancelled or denied: $msg")
        }

        val state = returnedState
            ?: return PkceCallbackResult.Rejected("Missing OAuth state parameter.")
        val code = params["code"]?.takeIf { it.isNotBlank() }
            ?: return PkceCallbackResult.Rejected("Missing authorization code.")

        val tx = pending.entries.firstOrNull { constantTimeEquals(it.key, state) }?.value
            ?: return PkceCallbackResult.Rejected("Unknown or expired OAuth state.")

        if (tx.consumed) {
            return PkceCallbackResult.Rejected("OAuth callback state was already consumed (replay blocked).")
        }
        if (now > tx.expiresAtEpochMs) {
            pending.remove(tx.state)
            return PkceCallbackResult.Rejected("Authorization request expired. Please start sign-in again.")
        }
        if (!isMatchingCallbackBase(base, tx.redirectUri)) {
            return PkceCallbackResult.Rejected("Redirect URI did not match the initiated authorization request.")
        }

        tx.consumed = true
        return PkceCallbackResult.Verified(
            code = code,
            state = tx.state,
            codeVerifier = tx.codeVerifier,
            redirectUri = tx.redirectUri,
            clientId = tx.clientId
        )
    }

    private fun pruneExpired(now: Long) {
        val expired = pending.filterValues { now > it.expiresAtEpochMs }.keys.toList()
        expired.forEach { pending.remove(it) }
    }

    private fun isMatchingCallbackBase(actualBase: String, expectedRedirectUri: String): Boolean {
        val actual = actualBase.trimEnd('/')
        val expected = expectedRedirectUri.trimEnd('/')
        if (constantTimeEquals(actual, expected)) return true
        // When a mobile browser stays on the verified App Link callback page and the user taps
        // "Open StarX Flow", it hands off via StarX Flow's custom scheme. Keep the match strictly
        // limited to this exact pair; token exchange still sends `tx.redirectUri` verbatim.
        return constantTimeEquals(expected, VERIFIED_APP_LINK_CALLBACK) &&
            constantTimeEquals(actual, CUSTOM_SCHEME_CALLBACK)
    }

    private fun isAllowedRedirectUri(uri: String): Boolean =
        uri.startsWith("http://127.0.0.1:") ||
            uri.startsWith("http://[::1]:") ||
            uri.startsWith("starxflow://") ||
            uri.startsWith("https://")

    private fun parseQueryParams(query: String): Map<String, String>? {
        if (query.isBlank()) return emptyMap()
        val out = linkedMapOf<String, String>()
        val criticalKeys = setOf("code", "state", "starx_state", "error")
        for (pair in query.split('&')) {
            if (pair.isBlank()) continue
            val eq = pair.indexOf('=')
            val rawK = if (eq >= 0) pair.substring(0, eq) else pair
            val rawV = if (eq >= 0) pair.substring(eq + 1) else ""
            val k = percentDecode(rawK)
            if (k in criticalKeys && out.containsKey(k)) {
                return null
            }
            out[k] = percentDecode(rawV)
        }
        return out
    }

    private fun percentDecode(input: String): String {
        val out = ArrayList<Byte>(input.length)
        var i = 0
        while (i < input.length) {
            val ch = input[i]
            if (ch == '%' && i + 2 < input.length) {
                val hex = input.substring(i + 1, i + 3).toIntOrNull(16)
                if (hex != null) {
                    out.add(hex.toByte())
                    i += 3
                    continue
                }
            } else if (ch == '+') {
                out.add(' '.code.toByte())
                i++
                continue
            }
            for (b in ch.toString().encodeToByteArray()) {
                out.add(b)
            }
            i++
        }
        return out.toByteArray().decodeToString()
    }

    private fun constantTimeEquals(a: String, b: String): Boolean {
        val ab = a.encodeToByteArray()
        val bb = b.encodeToByteArray()
        if (ab.size != bb.size) return false
        var diff = 0
        for (i in ab.indices) {
            diff = diff or (ab[i].toInt() xor bb[i].toInt())
        }
        return diff == 0
    }

    companion object {
        const val DEFAULT_TTL_MS: Long = 10 * 60 * 1000L
        private const val VERIFIED_APP_LINK_CALLBACK = "https://starx-flow.runs-on.dev/auth/native/callback"
        private const val CUSTOM_SCHEME_CALLBACK = "starxflow://auth/callback"
    }
}
