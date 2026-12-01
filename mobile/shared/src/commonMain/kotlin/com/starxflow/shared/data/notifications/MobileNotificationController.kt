package com.starxflow.shared.data.notifications

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.NotificationPreferencesDto
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.UpdateNotificationPreferencesRequest
import com.starxflow.shared.data.repository.AuthRepositoryImpl
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

data class NotificationUiPreferences(
    val enabled: Boolean = true,
    val previewMode: String = "privacy_safe",
    val notifyInbox: Boolean = true,
    val notifyHandoffs: Boolean = true,
    val notifyBookings: Boolean = true,
    val activeDevicesCount: Int = 0,
    val isLoading: Boolean = false,
    val lastError: String? = null
)

class MobileNotificationController(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val secureStorage: SecureStorage? = null
) {
    private val _preferences = MutableStateFlow(NotificationUiPreferences())
    val preferences = _preferences.asStateFlow()

    suspend fun loadPreferences(): StarXResult<NotificationPreferencesDto> {
        if (sessions.current() == null) {
            return StarXResult.Error("Not authenticated", statusCode = 401)
        }
        _preferences.value = _preferences.value.copy(isLoading = true, lastError = null)
        return when (val res = apiClient.getNotificationPreferences()) {
            is StarXResult.Success -> {
                applyDto(res.data)
                res
            }
            is StarXResult.Error -> {
                _preferences.value = _preferences.value.copy(isLoading = false, lastError = res.message)
                res
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    suspend fun registerDeviceToken(token: String, platform: String): StarXResult<Boolean> {
        if (sessions.current() == null) {
            return StarXResult.Error("Not authenticated", statusCode = 401)
        }
        return when (val res = apiClient.registerPushToken(token, platform)) {
            is StarXResult.Success -> {
                secureStorage?.putString(AuthRepositoryImpl.KEY_PUSH_TOKEN, token)
                secureStorage?.putString(AuthRepositoryImpl.KEY_PUSH_PLATFORM, platform)
                res.data?.let { applyDto(it) }
                StarXResult.Success(true)
            }
            is StarXResult.Error -> res
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    suspend fun updatePreferences(
        enabled: Boolean? = null,
        previewMode: String? = null,
        notifyInbox: Boolean? = null,
        notifyHandoffs: Boolean? = null,
        notifyBookings: Boolean? = null
    ): StarXResult<NotificationPreferencesDto> {
        if (sessions.current() == null) {
            return StarXResult.Error("Not authenticated", statusCode = 401)
        }
        _preferences.value = _preferences.value.copy(isLoading = true, lastError = null)
        val req = UpdateNotificationPreferencesRequest(
            enabled = enabled,
            previewMode = previewMode,
            notifyInbox = notifyInbox,
            notifyHandoffs = notifyHandoffs,
            notifyBookings = notifyBookings
        )
        return when (val res = apiClient.updateNotificationPreferences(req)) {
            is StarXResult.Success -> {
                applyDto(res.data)
                res
            }
            is StarXResult.Error -> {
                _preferences.value = _preferences.value.copy(isLoading = false, lastError = res.message)
                res
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    fun reset() {
        _preferences.value = NotificationUiPreferences()
    }

    private fun applyDto(dto: NotificationPreferencesDto) {
        _preferences.value = NotificationUiPreferences(
            enabled = dto.enabled,
            previewMode = dto.previewMode,
            notifyInbox = dto.notifyInbox,
            notifyHandoffs = dto.notifyHandoffs,
            notifyBookings = dto.notifyBookings,
            activeDevicesCount = dto.activeDevicesCount,
            isLoading = false,
            lastError = null
        )
    }
}
