package com.starxflow.mobile

import androidx.compose.runtime.Composable
import com.starxflow.shared.data.notifications.MobileNotificationController

@Composable
actual fun rememberDevicePushRegistration(
    workspaceId: String?,
    controller: MobileNotificationController
): (() -> Unit)? = null
