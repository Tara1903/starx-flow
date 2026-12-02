package com.starxflow.shared.data.notifications

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.MobileNotificationFeedItemDto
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
    val notifyLeads: Boolean = true,
    val notifyTasks: Boolean = true,
    val notifyOrders: Boolean = true,
    val notifyWorkflows: Boolean = true,
    val notifyAgents: Boolean = true,
    val notifySecurity: Boolean = true,
    val activeDevicesCount: Int = 0,
    val isLoading: Boolean = false,
    val lastError: String? = null
)

data class NotificationFeedUiState(
    val isLoading: Boolean = false,
    val items: List<MobileNotificationFeedItemDto> = emptyList(),
    val unreadCount: Int = 0,
    val lastError: String? = null
)

class MobileNotificationController(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val secureStorage: SecureStorage? = null
) {
    private val _preferences = MutableStateFlow(NotificationUiPreferences())
    val preferences = _preferences.asStateFlow()

    private val _feed = MutableStateFlow(NotificationFeedUiState())
    val feed = _feed.asStateFlow()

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

    suspend fun loadFeed(): StarXResult<List<MobileNotificationFeedItemDto>> {
        if (sessions.current() == null) {
            return StarXResult.Error("Not authenticated", statusCode = 401)
        }
        _feed.value = _feed.value.copy(isLoading = true, lastError = null)
        return when (val res = apiClient.getNotificationFeed()) {
            is StarXResult.Success -> {
                _feed.value = NotificationFeedUiState(
                    isLoading = false,
                    items = res.data.items,
                    unreadCount = res.data.unreadCount,
                    lastError = null
                )
                StarXResult.Success(res.data.items)
            }
            is StarXResult.Error -> {
                _feed.value = _feed.value.copy(isLoading = false, lastError = res.message)
                res
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    suspend fun markFeedRead(notificationId: String? = null, markAll: Boolean = false) {
        if (sessions.current() == null) return
        val res = apiClient.markNotificationsRead(notificationId = notificationId, markAll = markAll)
        if (res is StarXResult.Success) {
            val updatedItems = _feed.value.items.map { item ->
                if (markAll || item.id == notificationId) item.copy(readAt = item.readAt ?: "read")
                else item
            }
            _feed.value = _feed.value.copy(
                items = updatedItems,
                unreadCount = updatedItems.count { it.readAt == null }
            )
        }
    }

    suspend fun registerDeviceToken(
        token: String,
        platform: String,
        deviceLabel: String? = null
    ): StarXResult<Boolean> {
        if (sessions.current() == null) {
            return StarXResult.Error("Not authenticated", statusCode = 401)
        }
        return when (val res = apiClient.registerPushToken(token, platform, deviceLabel)) {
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
        notifyBookings: Boolean? = null,
        notifyLeads: Boolean? = null,
        notifyTasks: Boolean? = null,
        notifyOrders: Boolean? = null,
        notifyWorkflows: Boolean? = null,
        notifyAgents: Boolean? = null,
        notifySecurity: Boolean? = null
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
            notifyBookings = notifyBookings,
            notifyLeads = notifyLeads,
            notifyTasks = notifyTasks,
            notifyOrders = notifyOrders,
            notifyWorkflows = notifyWorkflows,
            notifyAgents = notifyAgents,
            notifySecurity = notifySecurity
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
        _feed.value = NotificationFeedUiState()
    }

    private fun applyDto(dto: NotificationPreferencesDto) {
        _preferences.value = NotificationUiPreferences(
            enabled = dto.enabled,
            previewMode = dto.previewMode,
            notifyInbox = dto.notifyInbox,
            notifyHandoffs = dto.notifyHandoffs,
            notifyBookings = dto.notifyBookings,
            notifyLeads = dto.notifyLeads,
            notifyTasks = dto.notifyTasks,
            notifyOrders = dto.notifyOrders,
            notifyWorkflows = dto.notifyWorkflows,
            notifyAgents = dto.notifyAgents,
            notifySecurity = dto.notifySecurity,
            activeDevicesCount = dto.activeDevicesCount,
            isLoading = false,
            lastError = null
        )
    }
}
