package com.starxflow.shared.data.network

import com.starxflow.shared.auth.ActiveSession
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SessionScope
import com.starxflow.shared.auth.StoredSession
import com.starxflow.shared.core.StarXResult
import kotlinx.datetime.Clock

/**
 * Validates external HTTPS destinations opened in the system browser (Creem checkout/portal,
 * StarX Flow web app, Supabase Auth). Blocks userinfo `@` spoofing and arbitrary external hosts.
 */
fun isAllowedStarXExternalUrl(rawUrl: String): Boolean {
    val url = rawUrl.trim()
    if (!url.startsWith("https://", ignoreCase = true)) return false
    val afterScheme = url.substring(8)
    val authority = afterScheme.substringBefore('/').substringBefore('?').substringBefore('#')
    if (authority.isEmpty() || authority.contains('@') || authority.contains('\\')) return false
    val host = authority.substringBefore(':').lowercase()
    return host == "starx-flow.runs-on.dev" ||
        host == "creem.io" ||
        host.endsWith(".creem.io") ||
        host.endsWith(".supabase.co")
}

internal data class StarXAuthContext(
    val accessToken: String,
    val scope: SessionScope,
    val deviceId: String?
)

/**
 * Shared single-flight authentication & token-refresh coordinator used by BOTH
 * [StarXApiClient] and [StarXVerticalsApiClient].
 *
 * Guarantees:
 * - Concurrent callers share exactly one in-flight token refresh via `sessions.serialized`.
 * - Refresh failures returning 400/401/403 clear the local session cleanly.
 * - Workspace/session changes during refresh fail closed (stale scope discarded).
 * - Optional `X-Device-ID` is propagated uniformly for server-side revocation checks.
 */
class StarXTokenProvider internal constructor(
    internal val sessions: MobileSessionStore,
    private val deviceIdProvider: () -> String? = { null },
    private val renewer: suspend (StoredSession) -> StarXResult<StoredSession>
) {
    internal fun currentDeviceId(): String? = deviceIdProvider()?.takeIf { it.length in 8..128 }

    internal fun isScopeActive(scope: SessionScope): Boolean =
        sessions.current()?.scope === scope

    internal suspend fun acquireAuthContext(): StarXAuthContext? {
        val original = sessions.current() ?: return null
        val now = Clock.System.now().epochSeconds
        val active = if (original.credentials.expiresAt <= now + 30) {
            refreshActiveSession(original)
                ?: original.takeIf { sessions.current() === original && it.credentials.expiresAt > now }
                ?: return null
        } else {
            original
        }
        if (active.scope !== original.scope || sessions.current()?.scope !== active.scope) {
            return null
        }
        return StarXAuthContext(
            accessToken = active.credentials.accessToken,
            scope = active.scope,
            deviceId = currentDeviceId()
        )
    }

    internal suspend fun getAuthToken(): String? = acquireAuthContext()?.accessToken

    private suspend fun refreshActiveSession(previous: ActiveSession): ActiveSession? = sessions.serialized {
        val active = sessions.current() ?: return@serialized null
        if (active.scope !== previous.scope) return@serialized null
        if (active !== previous) {
            val now = Clock.System.now().epochSeconds
            return@serialized if (active.credentials.expiresAt > now + 5) active else null
        }

        when (val renewed = renewer(active.credentials)) {
            is StarXResult.Success -> {
                sessions.activate(renewed.data)
                sessions.current()
            }
            is StarXResult.Error -> {
                if (renewed.statusCode in setOf(400, 401, 403)) {
                    sessions.clear()
                }
                null
            }
            StarXResult.Loading -> null
        }
    }
}
