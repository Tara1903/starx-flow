package com.starxflow.shared.data.repository

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.domain.repository.AuthRepository

class AuthRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore
) : AuthRepository {
    override val currentUser = sessions.currentUser
    override val isLoggedIn = sessions.isLoggedIn

    override suspend fun restoreSession(): Boolean = sessions.serialized {
        if (sessions.current() != null) return@serialized true
        val stored = sessions.readStored()
        if (stored == null) {
            sessions.clear()
            return@serialized false
        }
        when (val verified = apiClient.renewSession(stored)) {
            is StarXResult.Success -> {
                sessions.activate(verified.data, restored = stored)
                true
            }
            is StarXResult.Error -> {
                if (verified.statusCode in setOf(400, 401, 403)) sessions.clear()
                false
            }
            StarXResult.Loading -> false
        }
    }

    override suspend fun refreshSession(): Boolean = sessions.serialized {
        val active = sessions.current() ?: return@serialized false
        when (val verified = apiClient.renewSession(active.credentials)) {
            is StarXResult.Success -> {
                sessions.activate(verified.data)
                true
            }
            is StarXResult.Error -> {
                if (verified.statusCode in setOf(400, 401, 403)) sessions.clear()
                false
            }
            StarXResult.Loading -> false
        }
    }

    override suspend fun sendOtp(email: String, purpose: String): StarXResult<String?> =
        when (val result = apiClient.sendOtp(email, purpose)) {
            is StarXResult.Success -> StarXResult.Success(result.data.expiresAt)
            is StarXResult.Error -> result
            StarXResult.Loading -> StarXResult.Loading
        }

    override suspend fun verifyOtp(email: String, code: String): StarXResult<User> = sessions.serialized {
        val otp = when (val result = apiClient.verifyOtp(email, code)) {
            is StarXResult.Success -> result.data
            is StarXResult.Error -> return@serialized result
            StarXResult.Loading -> return@serialized StarXResult.Loading
        }
        val user = otp.user ?: return@serialized StarXResult.Error("Missing verified account.")
        val hash = otp.tokenHash?.takeIf { it.isNotBlank() }
            ?: return@serialized StarXResult.Error("Missing secure session exchange.")
        val tokens = when (val result = apiClient.exchangeTokenHashForSession(hash)) {
            is StarXResult.Success -> result.data
            is StarXResult.Error -> return@serialized result
            StarXResult.Loading -> return@serialized StarXResult.Loading
        }
        when (val verified = apiClient.verifySession(tokens, user.id, user.onboardingComplete)) {
            is StarXResult.Success -> {
                sessions.activate(verified.data)
                StarXResult.Success(verified.data.user)
            }
            is StarXResult.Error -> verified
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun logout() {
        val token = sessions.serialized {
            val accessToken = sessions.current()?.credentials?.accessToken
            sessions.clear()
            accessToken
        }
        if (token != null) apiClient.revokeSession(token)
    }
}
