package com.starxflow.mobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build

object AndroidNotificationBridge {
    const val CHANNEL_ID = "starx_ops_alerts"
    const val CHANNEL_INBOX_ID = "starx_ops_inbox"
    const val CHANNEL_CALENDAR_ID = "starx_ops_calendar"
    const val CHANNEL_CRM_ID = "starx_ops_crm"
    const val EXTRA_WORKSPACE_ID = "com.starxflow.mobile.NOTIFICATION_WORKSPACE"
    const val EXTRA_ENTITY_ID = "com.starxflow.mobile.NOTIFICATION_ENTITY"
    const val EXTRA_EVENT_TYPE = "com.starxflow.mobile.NOTIFICATION_EVENT_TYPE"

    private val ALLOWED_TABS = setOf("dashboard", "inbox", "calendar", "crm", "orders", "tasks", "settings", "agents", "automation", "analytics")

    fun ensureNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return
            val specs = listOf(
                Triple(
                    CHANNEL_INBOX_ID,
                    "Inbox & Customer Messages",
                    "WhatsApp, Instagram, Messenger, Email, Web chat, and human handoffs."
                ) to NotificationManager.IMPORTANCE_HIGH,
                Triple(
                    CHANNEL_CALENDAR_ID,
                    "Appointments & Reminders",
                    "New bookings, reschedules, cancellations, and reminders."
                ) to NotificationManager.IMPORTANCE_HIGH,
                Triple(
                    CHANNEL_CRM_ID,
                    "Leads, Tasks & Orders",
                    "New captured leads, assigned team tasks, and order updates."
                ) to NotificationManager.IMPORTANCE_DEFAULT,
                Triple(
                    CHANNEL_ID,
                    "AI Workforce, Workflows & Security",
                    "AI agent fleet alerts, automation failures, and workspace security notices."
                ) to NotificationManager.IMPORTANCE_HIGH
            )
            for ((info, importance) in specs) {
                val (id, name, desc) = info
                if (manager.getNotificationChannel(id) == null) {
                    val channel = NotificationChannel(id, name, importance).apply {
                        description = desc
                        lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
                    }
                    manager.createNotificationChannel(channel)
                }
            }
        }
    }

    fun channelForEventType(eventType: String): String = when (eventType) {
        "inbox_message", "human_handoff", "unread_inbox_activity" -> CHANNEL_INBOX_ID
        "appointment_update", "appointment_reminder", "intake_submitted" -> CHANNEL_CALENDAR_ID
        "lead_created", "task_assigned", "order_update" -> CHANNEL_CRM_ID
        else -> CHANNEL_ID
    }

    /**
     * Parses only strict internal `starxflow://` deep-link routes.
     */
    fun extractSafeRouteTab(intent: Intent?): String? {
        val data = intent?.data ?: return null
        if (data.scheme != "starxflow") return null
        val host = data.host?.lowercase() ?: return null
        return host.takeIf { it in ALLOWED_TABS }
    }

    fun extractSafeEntityId(intent: Intent?): String? {
        val explicit = intent?.getStringExtra(EXTRA_ENTITY_ID)?.trim()
        if (!explicit.isNullOrBlank() && Regex("^[a-zA-Z0-9_-]{1,64}$").matches(explicit)) {
            return explicit
        }
        val path = intent?.data?.pathSegments?.firstOrNull()?.trim() ?: return null
        return path.takeIf { Regex("^[a-zA-Z0-9_-]{1,64}$").matches(it) }
    }
}
