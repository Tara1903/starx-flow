package com.starxflow.wear

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.starxflow.shared.auth.SecureStorage

/**
 * Firebase Cloud Messaging service for StarX Flow Wear OS companion.
 * Stores refreshed FCM token safely and renders glanceable privacy-safe wrist alerts.
 */
class WearFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        if (token.isBlank()) return
        runCatching { SecureStorage(applicationContext).putString(KEY_WEAR_FCM_TOKEN, token) }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        if (!canPostNotifications(this)) return
        val title = message.data["title"]?.takeIf { it.isNotBlank() }?.take(60)
            ?: message.notification?.title?.take(60)
            ?: "StarX Flow"
        val body = message.data["body"]?.takeIf { it.isNotBlank() }?.take(120)
            ?: message.notification?.body?.take(120)
            ?: "Open StarX Flow on your phone to review."
        val alertId = message.data["alertId"]?.takeIf { it.matches(ALERT_ID) }
            ?: "wear-${System.currentTimeMillis()}"

        ensureChannel(this)
        val openIntent = Intent(this, WearMainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            this,
            alertId.hashCode(),
            openIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(title)
            .setContentText(body)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        getSystemService(NotificationManager::class.java)?.notify(alertId, 1, notification)
    }

    companion object {
        const val KEY_WEAR_FCM_TOKEN = "wear_fcm_token"
        private const val CHANNEL_ID = "starx_wear_alerts"
        private val ALERT_ID = Regex("^[a-zA-Z0-9_-]{1,80}$")

        fun ensureChannel(context: Context) {
            val nm = context.getSystemService(NotificationManager::class.java) ?: return
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL_ID, "StarX Watch Alerts", NotificationManager.IMPORTANCE_DEFAULT)
                )
            }
        }

        fun canPostNotifications(context: Context): Boolean {
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) return false
            return context.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() == true
        }
    }
}
