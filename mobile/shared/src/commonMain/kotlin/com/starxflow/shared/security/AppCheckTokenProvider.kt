package com.starxflow.shared.security

/**
 * Platform-abstracted Firebase App Check token provider.
 * Android provides Play Integrity (release) or Debug provider (debug builds only)
 * when FirebaseApp is configured. iOS & tests default to null.
 */
interface AppCheckTokenProvider {
    suspend fun getToken(forceRefresh: Boolean = false): String?
}

object NoOpAppCheckTokenProvider : AppCheckTokenProvider {
    override suspend fun getToken(forceRefresh: Boolean): String? = null
}
