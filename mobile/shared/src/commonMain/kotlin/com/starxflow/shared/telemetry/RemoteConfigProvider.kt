package com.starxflow.shared.telemetry

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Non-sensitive mobile configuration fetched from Firebase Remote Config.
 * Strictly NEVER overrides subscriptions, tenant RBAC, auth, AI safety,
 * health-data restrictions, or backend security policies.
 */
data class RemoteConfigSnapshot(
    val minSupportedVersionCode: Long = 1L,
    val recommendedVersionCode: Long = 1L,
    val maintenanceActive: Boolean = false,
    val maintenanceNotice: String = "",
    val uiGlassIntensity: String = "standard",
    val enableAiSuggestionChips: Boolean = true,
    val enableExperimentalFleetInsights: Boolean = false,
    val updateBannerEnabled: Boolean = true,
    val updateTitle: String = "Update available",
    val updateMessage: String = "A newer version of StarX Flow is available.",
    val source: String = "defaults"
)

interface RemoteConfigProvider {
    val config: StateFlow<RemoteConfigSnapshot>
    suspend fun refresh(force: Boolean = false)
}

class DefaultRemoteConfigProvider : RemoteConfigProvider {
    private val _config = MutableStateFlow(RemoteConfigSnapshot())
    override val config: StateFlow<RemoteConfigSnapshot> = _config.asStateFlow()
    override suspend fun refresh(force: Boolean) = Unit
}
