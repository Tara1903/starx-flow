package com.starxflow.mobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build

object AndroidNotificationBridge {
    const val CHANNEL_ID = "starx_ops_alerts"
    const val EXTRA_WORKSPACE_ID = "com.starxflow.mobile.NOTIFICATION_WORKSPACE"
    private const val CHANNEL_NAME = "StarX Operational Alerts"
    private val ALLOWED_TABS = setOf("dashboard", "inbox", "calendar", "crm", "agents", "automation")

    fun ensureNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return
            val existing = manager.getNotificationChannel(CHANNEL_ID)
            if (existing == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Workspace inbox messages, human handoffs, and booking alerts."
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
                }
                manager.createNotificationChannel(channel)
            }
        }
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
}
