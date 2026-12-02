package com.starxflow.mobile

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.starxflow.shared.data.notifications.MobileNotificationController
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

private val refreshedToken = MutableStateFlow<String?>(null)

private fun canShowNotifications(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= 33 &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return false
    val manager = context.getSystemService(NotificationManager::class.java)
    return manager?.areNotificationsEnabled() == true
}

@Composable
actual fun rememberDevicePushRegistration(
    workspaceId: String?,
    controller: MobileNotificationController
): (() -> Unit)? {
    val context = LocalContext.current
    val tokenUpdate by refreshedToken.collectAsState()
    val scope = rememberCoroutineScope()
    val configured = FirebaseApp.getApps(context).isNotEmpty()
    suspend fun register() {
        if (!configured || workspaceId.isNullOrBlank() || !canShowNotifications(context)) return
        val token: String? = tokenUpdate ?: suspendCancellableCoroutine { continuation ->
            FirebaseMessaging.getInstance().token.addOnCompleteListener { result ->
                if (continuation.isActive) continuation.resume(if (result.isSuccessful) result.result else null)
            }
        }
        if (!token.isNullOrBlank()) controller.registerDeviceToken(token, "android")
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) scope.launch { register() }
    }
    LaunchedEffect(workspaceId, tokenUpdate, configured) { register() }
    if (!configured || workspaceId.isNullOrBlank()) return null
    return {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else scope.launch { register() }
    }
}

class StarXFirebaseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        refreshedToken.value = token
    }

    override fun onMessageReceived(message: RemoteMessage) {
        if (!canShowNotifications(this)) return
        val workspaceId = message.data["organizationId"] ?: return
        val alertId = message.data["alertId"] ?: return
        val route = message.data["route"] ?: return
        val uri = Uri.parse(route)
        if (!WORKSPACE_ID.matches(workspaceId) || !ALERT_ID.matches(alertId)) return
        if (uri.scheme != "starxflow" || uri.host !in setOf("calendar", "inbox")) return
        val title = when (message.data["eventType"]) {
            "inbox_message" -> "New customer message"
            "human_handoff" -> "Human handoff requested"
            "appointment_update" -> "Calendar update"
            else -> return
        }
        AndroidNotificationBridge.ensureNotificationChannel(this)
        val intent = Intent(this, MainActivity::class.java).apply {
            data = Uri.Builder().scheme("starxflow").authority(uri.host).fragment(alertId).build()
            putExtra(AndroidNotificationBridge.EXTRA_WORKSPACE_ID, workspaceId)
        }
        val open = PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notification = NotificationCompat.Builder(this, AndroidNotificationBridge.CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(title)
            .setContentText("Open StarX Flow to see the update in your workspace.")
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        getSystemService(NotificationManager::class.java)?.notify(alertId, 1, notification)
    }

    private companion object {
        val WORKSPACE_ID = Regex("^[0-9a-f-]{36}$", RegexOption.IGNORE_CASE)
        val ALERT_ID = Regex("^[a-zA-Z0-9-]{1,80}$")
    }
}
