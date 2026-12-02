package com.starxflow.mobile

import androidx.compose.runtime.Composable
import com.starxflow.shared.data.notifications.MobileNotificationController

@Composable
expect fun rememberDevicePushRegistration(
    workspaceId: String?,
    controller: MobileNotificationController
): (() -> Unit)?
