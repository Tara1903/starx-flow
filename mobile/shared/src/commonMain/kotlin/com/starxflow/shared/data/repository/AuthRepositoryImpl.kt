package com.starxflow.shared.data.repository

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.Constants
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.UpdateSettingsProfileRequest
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.model.GdprExportSummary
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.domain.model.WorkspaceOption
import com.starxflow.shared.domain.model.WorkspaceSettingsProfile
import com.starxflow.shared.domain.repository.AuthRepository

class AuthRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val secureStorage: SecureStorage? = null,
    private val offlineSyncManager: OfflineSyncManager? = null
) : AuthRepository {
    override val currentUser = sessions.currentUser
    override val isLoggedIn = sessions.isLoggedIn

    override fun hasSavedSession(): Boolean = sessions.readStored() != null

    override suspend fun restoreSession(): Boolean = sessions.serialized {
        if (sessions.current() != null) {
            offlineSyncManager?.refreshStatus()
            return@serialized true
        }
        val stored = sessions.readStored()
        if (stored == null) {
            sessions.clear()
            offlineSyncManager?.clearOnSessionReset()
            return@serialized false
        }
        when (val verified = apiClient.restoreVerifiedSession(stored)) {
            is StarXResult.Success -> {
                sessions.activate(verified.data, restored = stored)
                offlineSyncManager?.refreshStatus()
                true
            }
            is StarXResult.Error -> {
                if (verified.statusCode in setOf(400, 401, 403)) {
                    sessions.clear()
                    offlineSyncManager?.clearOnSessionReset()
                }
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
                offlineSyncManager?.refreshStatus()
                true
            }
            is StarXResult.Error -> {
                if (verified.statusCode in setOf(400, 401, 403)) {
                    sessions.clear()
                    offlineSyncManager?.clearOnSessionReset()
                }
                false
            }
            StarXResult.Loading -> false
        }
    }

    override suspend fun sendOtp(
        email: String,
        purpose: String,
        metadata: Map<String, String>?
    ): StarXResult<String?> =
        when (val result = apiClient.sendOtp(email, purpose, metadata)) {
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
                offlineSyncManager?.refreshStatus()
                StarXResult.Success(verified.data.user)
            }
            is StarXResult.Error -> verified
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun logout() {
        val registeredToken = secureStorage?.getString(KEY_PUSH_TOKEN)
        val registeredPlatform = secureStorage?.getString(KEY_PUSH_PLATFORM)
        if (sessions.current() != null) {
            if (!registeredToken.isNullOrBlank() && !registeredPlatform.isNullOrBlank()) {
                runCatching { apiClient.unregisterPushToken(registeredToken, registeredPlatform, allForUser = false) }
            } else {
                runCatching { apiClient.unregisterPushToken(allForUser = true) }
            }
        }
        secureStorage?.remove(KEY_PUSH_TOKEN)
        secureStorage?.remove(KEY_PUSH_PLATFORM)
        val token = sessions.serialized {
            val accessToken = sessions.current()?.credentials?.accessToken
            sessions.clear()
            offlineSyncManager?.clearOnSessionReset()
            accessToken
        }
        if (token != null) apiClient.revokeSession(token)
    }

    override suspend fun listWorkspaces(): StarXResult<List<WorkspaceOption>> =
        apiClient.listWorkspaces()

    override suspend fun switchWorkspace(workspace: WorkspaceOption): StarXResult<User> {
        val res = apiClient.switchWorkspace(workspace)
        if (res is StarXResult.Success) {
            offlineSyncManager?.refreshStatus()
        }
        return res
    }

    override suspend fun getSettingsProfile(): StarXResult<WorkspaceSettingsProfile> =
        apiClient.getFullSettingsProfile()

    override suspend fun updateSettingsProfile(request: UpdateSettingsProfileRequest): StarXResult<Boolean> {
        val scope = sessions.current()?.scope
        val result = apiClient.updateSettingsProfile(request)
        if (result is StarXResult.Success && result.data && scope != null && scope.userId == scope.organizationId &&
            sessions.current()?.scope === scope
        ) {
            refreshSession()
        }
        return result
    }

    override suspend fun getCustomIndustries() =
        apiClient.getCustomIndustries()

    override suspend fun createCustomIndustry(request: com.starxflow.shared.data.network.CreateCustomIndustryRequest) =
        apiClient.createCustomIndustry(request)

    override suspend fun exportGdprData(): StarXResult<GdprExportSummary> =
        apiClient.exportGdprData()

    override suspend fun getMetaCatalogStatus() =
        apiClient.getMetaCatalogStatus()

    override suspend fun syncMetaCatalog() =
        apiClient.syncMetaCatalog()

    override suspend fun getEntitlementsOverview() =
        apiClient.getEntitlementsOverview()

    override suspend fun getLatestAppRelease() =
        apiClient.getLatestAppRelease()

    companion object {
        const val KEY_PUSH_TOKEN = "${Constants.KEY_ACCESS_TOKEN}_push_token"
        const val KEY_PUSH_PLATFORM = "${Constants.KEY_ACCESS_TOKEN}_push_platform"
    }
}
