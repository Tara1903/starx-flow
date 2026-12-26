package com.starxflow.shared.auth

import com.starxflow.shared.domain.model.User
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
internal data class StoredSession(
    val accessToken: String,
    val refreshToken: String,
    val expiresAt: Long,
    val user: User
)

internal class SessionScope(val userId: String, val organizationId: String)

internal data class ActiveSession(val credentials: StoredSession, val scope: SessionScope)

internal interface SessionPersistence {
    fun read(): String?
    fun write(value: String)
    fun clear()
}

internal class SecureSessionPersistence(private val storage: SecureStorage) : SessionPersistence {
    override fun read(): String? = storage.getString(SESSION_KEY)

    override fun write(value: String) {
        storage.putString(SESSION_KEY, value)
        check(read() == value) { "Secure session could not be saved" }
    }

    override fun clear() {
        // Remove ONLY the session entry so `native_device_id` and device-binding survive logouts and workspace switches.
        storage.remove(SESSION_KEY)
    }

    private companion object {
        const val SESSION_KEY = "starx_verified_session_v2"
    }
}

/** Checks the saved, verified workspace even when the app process has no active UI session. */
fun SecureStorage.isVerifiedWorkspace(organizationId: String): Boolean =
    decodeSession(SecureSessionPersistence(this).read())?.user?.organizationId
        ?.equals(organizationId, ignoreCase = true) == true

private fun decodeSession(value: String?): StoredSession? = value?.let {
    try {
        Json.decodeFromString<StoredSession>(it)
    } catch (_: IllegalArgumentException) {
        null
    }
}

class MobileSessionStore internal constructor(
    private val persistence: SessionPersistence,
    private val clearOfflineCache: () -> Unit
) {
    private val lock = Mutex()
    private val active = MutableStateFlow<ActiveSession?>(null)
    private val user = MutableStateFlow<User?>(null)
    private val loggedIn = MutableStateFlow(false)

    val currentUser = user.asStateFlow()
    val isLoggedIn = loggedIn.asStateFlow()

    internal fun current(): ActiveSession? = active.value

    internal suspend fun <T> serialized(block: suspend () -> T): T = lock.withLock { block() }

    internal suspend fun <T> inScope(scope: SessionScope, block: () -> T): T? =
        lock.withLock {
            if (active.value?.scope === scope) block() else null
        }

    internal fun readStored(): StoredSession? = decodeSession(persistence.read())

    // Call inside serialized. Old data is removed before a different account can become visible.
    internal fun activate(credentials: StoredSession, restored: StoredSession? = null) {
        val next = credentials.user
        val current = active.value
        val previous = current?.credentials?.user ?: restored?.user
        val sameWorkspace = previous?.id == next.id && previous.organizationId == next.organizationId
        val orgId = requireNotNull(next.organizationId)
        if (!sameWorkspace) {
            unpublish()
            persistence.clear()
            clearOfflineCache()
        }
        val scope = current?.scope?.takeIf { sameWorkspace } ?: SessionScope(next.id, orgId)
        persistence.write(Json.encodeToString(credentials))
        active.value = ActiveSession(credentials, scope)
        user.value = next
        loggedIn.value = true
    }

    private var sessionEpoch = 0L

    internal fun clear() {
        sessionEpoch++
        unpublish()
        try {
            persistence.clear()
        } finally {
            clearOfflineCache()
        }
    }

    suspend fun signOutSerialized() = lock.withLock { clear() }

    fun signOut() = clear()

    private fun unpublish() {
        active.value = null
        user.value = null
        loggedIn.value = false
    }

    companion object {
        fun createWithSecureStorage(
            storage: SecureStorage,
            clearOfflineCache: () -> Unit
        ): MobileSessionStore = MobileSessionStore(SecureSessionPersistence(storage), clearOfflineCache)
    }
}
