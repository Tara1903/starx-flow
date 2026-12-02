package com.starxflow.mobile

import androidx.compose.runtime.Composable
import com.starxflow.shared.data.notifications.MobileNotificationController

data class PushRegistrationState(
    val firebaseConfigured: Boolean = false,
    val permissionGranted: Boolean = false,
    val requestOrSyncAction: (() -> Unit)? = null
)

@Composable
expect fun rememberDevicePushRegistration(
    workspaceId: String?,
    controller: MobileNotificationController
): PushRegistrationState
