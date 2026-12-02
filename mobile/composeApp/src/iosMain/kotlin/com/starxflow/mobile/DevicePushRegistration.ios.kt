package com.starxflow.mobile

import androidx.compose.runtime.Composable
import com.starxflow.shared.data.notifications.MobileNotificationController

@Composable
actual fun rememberDevicePushRegistration(
    workspaceId: String?,
    controller: MobileNotificationController
): PushRegistrationState = PushRegistrationState(
    firebaseConfigured = false,
    permissionGranted = false,
    requestOrSyncAction = null
)
