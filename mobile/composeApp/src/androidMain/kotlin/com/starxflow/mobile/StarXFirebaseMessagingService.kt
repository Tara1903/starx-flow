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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.auth.isVerifiedWorkspace
import com.starxflow.shared.data.notifications.MobileNotificationController
import com.starxflow.shared.telemetry.StarXTelemetry
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import org.koin.compose.koinInject
import kotlin.coroutines.resume

private val refreshedToken = MutableStateFlow<String?>(null)
private val permissionGrantedFlow = MutableStateFlow<Boolean?>(null)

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
): PushRegistrationState {
    val context = LocalContext.current
    val telemetry: StarXTelemetry = koinInject()
    val tokenUpdate by refreshedToken.collectAsState()
    val permFlow by permissionGrantedFlow.collectAsState()
    val scope = rememberCoroutineScope()
    val configured = remember(context) {
        runCatching { FirebaseApp.getApps(context).isNotEmpty() }.getOrDefault(false)
    }
    var hasPermission by remember(permFlow) { mutableStateOf(canShowNotifications(context)) }
    val deviceLabel = remember {
        "${Build.MANUFACTURER} ${Build.MODEL} (Android ${Build.VERSION.RELEASE})".take(120)
    }

    suspend fun register() {
        hasPermission = canShowNotifications(context)
        if (!configured || workspaceId.isNullOrBlank() || !hasPermission) return
        val token: String? = tokenUpdate ?: suspendCancellableCoroutine { continuation ->
            runCatching {
                FirebaseMessaging.getInstance().token.addOnCompleteListener { result ->
                    if (continuation.isActive) {
                        continuation.resume(if (result.isSuccessful) result.result else null)
                    }
                }
            }.onFailure {
                if (continuation.isActive) continuation.resume(null)
            }
        }
        if (!token.isNullOrBlank()) {
            controller.registerDeviceToken(token = token, platform = "android", deviceLabel = deviceLabel)
        }
    }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasPermission = granted && canShowNotifications(context)
        permissionGrantedFlow.value = hasPermission
        telemetry.logEvent("push_permission_result", mapOf("granted" to granted.toString()))
        if (granted) scope.launch { register() }
    }

    LaunchedEffect(workspaceId, tokenUpdate, configured) {
        hasPermission = canShowNotifications(context)
        register()
    }

    return PushRegistrationState(
        firebaseConfigured = configured,
        permissionGranted = hasPermission,
        requestOrSyncAction = if (!configured || workspaceId.isNullOrBlank()) null else {
            {
                if (Build.VERSION.SDK_INT >= 33 &&
                    ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                ) {
                    telemetry.logEvent("push_permission_prompted")
                    permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else {
                    scope.launch { register() }
                }
            }
        }
    )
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
        val eventType = message.data["eventType"] ?: return
        val channelName = message.data["channel"]
        val uri = Uri.parse(route)

        if (!WORKSPACE_ID.matches(workspaceId) || !ALERT_ID.matches(alertId)) return
        if (uri.scheme != "starxflow" || uri.host !in ALLOWED_HOSTS) return

        // Enforce workspace isolation on device before rendering notification
        val isActiveWorkspace = runCatching { SecureStorage(this).isVerifiedWorkspace(workspaceId) }.getOrDefault(false)
        if (!isActiveWorkspace) return

        // Deduplicate rapid/redelivered notifications by alertId
        if (!markAlertSeen(alertId)) return

        val (defaultTitle, defaultBody) = when (eventType) {
            "inbox_message" -> {
                val ch = channelName?.takeIf { it.isNotBlank() }?.let { "$it " } ?: ""
                "New ${ch}customer message" to "Open StarX Flow to view the conversation in your workspace inbox."
            }
            "human_handoff" -> "Human handoff requested" to "An AI agent escalated a conversation for staff review."
            "unread_inbox_activity" -> "Unread inbox activity" to "Pending customer messages await staff attention."
            "appointment_update" -> "Calendar update" to "An appointment in your workspace schedule was updated."
            "appointment_reminder" -> "Upcoming appointment reminder" to "You have an upcoming scheduled appointment."
            "intake_submitted" -> "Pre-visit intake received" to "Open StarX Flow on an authorized admin session to review status."
            "lead_created" -> "New lead captured" to "A new lead was added to your workspace pipeline."
            "task_assigned" -> "Task assigned to you" to "A workspace task requires your follow-up."
            "order_update" -> "Order status updated" to "An order in your workspace was updated."
            "workflow_event" -> "Automation workflow event" to "An active workflow triggered an update."
            "automation_failure" -> "Automation alert" to "A workspace automation step needs attention."
            "agent_fleet_alert" -> "AI Workforce alert" to "An autonomous AI agent reported an event."
            "security_alert" -> "Workspace security update" to "Review recent account or workspace security activity."
            "app_update" -> "StarX Flow update available" to "Tap to open Application Updates and install the latest release."
            else -> return
        }

        val safeTitle = message.data["title"]?.takeIf { it.isNotBlank() }?.take(80) ?: defaultTitle
        val safeBody = message.data["body"]?.takeIf { it.isNotBlank() }?.take(160) ?: defaultBody

        val channelId = AndroidNotificationBridge.channelForEventType(eventType)
        AndroidNotificationBridge.ensureNotificationChannel(this)

        val deepUriBuilder = Uri.Builder().scheme("starxflow").authority(uri.host)
        uri.pathSegments.firstOrNull()?.takeIf { ALERT_ID.matches(it) }?.let { entitySeg ->
            deepUriBuilder.appendPath(entitySeg)
        }
        deepUriBuilder.fragment(alertId)

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            data = deepUriBuilder.build()
            putExtra(AndroidNotificationBridge.EXTRA_WORKSPACE_ID, workspaceId)
            putExtra(AndroidNotificationBridge.EXTRA_EVENT_TYPE, eventType)
            uri.pathSegments.firstOrNull()?.let { putExtra(AndroidNotificationBridge.EXTRA_ENTITY_ID, it) }
        }
        val requestCode = alertId.hashCode()
        val open = PendingIntent.getActivity(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val notification = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        getSystemService(NotificationManager::class.java)?.notify(alertId, 1, notification)
    }

    private companion object {
        val WORKSPACE_ID = Regex("^[0-9a-f-]{36}$", RegexOption.IGNORE_CASE)
        val ALERT_ID = Regex("^[a-zA-Z0-9_-]{1,80}$")
        val ALLOWED_HOSTS = setOf(
            "calendar",
            "inbox",
            "crm",
            "orders",
            "tasks",
            "settings",
            "agents",
            "automation",
            "analytics",
            "dashboard"
        )
        val seenAlerts = LinkedHashSet<String>()

        @Synchronized
        fun markAlertSeen(alertId: String): Boolean {
            if (seenAlerts.contains(alertId)) return false
            seenAlerts.add(alertId)
            if (seenAlerts.size > 200) {
                val it = seenAlerts.iterator()
                if (it.hasNext()) {
                    it.next()
                    it.remove()
                }
            }
            return true
        }
    }
}
