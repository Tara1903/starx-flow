package com.starxflow.mobile

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobParameters
import android.app.job.JobService
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.starxflow.shared.core.Constants
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Battery-efficient periodic background discovery using Android JobScheduler
 * (network required + battery-not-low + 12h flex interval, zero background polling loop).
 */
class AppUpdateCheckJobService : JobService() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var activeJob: Job? = null

    override fun onStartJob(params: JobParameters?): Boolean {
        val jobParams = params ?: return false
        activeJob = serviceScope.launch {
            try {
                checkAndNotifyIfAvailable(applicationContext)
            } finally {
                jobFinished(jobParams, false)
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean {
        activeJob?.cancel()
        return true
    }

    override fun onDestroy() {
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun checkAndNotifyIfAvailable(context: Context) {
        val conn = (URL("${Constants.DEFAULT_API_BASE_URL}/api/mobile/v1/releases/latest")
            .openConnection() as HttpURLConnection).apply {
            connectTimeout = 10_000
            readTimeout = 10_000
            requestMethod = "GET"
        }
        val bodyText = try {
            conn.connect()
            if (conn.responseCode !in 200..299) return
            conn.inputStream.bufferedReader().use { it.readText() }
        } catch (_: Throwable) {
            return
        } finally {
            conn.disconnect()
        }

        val release = runCatching {
            val root = JSONObject(bodyText)
            root.optJSONObject("release")
        }.getOrNull() ?: return

        val approved = release.optBoolean("approved", false)
        val versionCode = release.optInt("versionCode", 0)
        val versionName = release.optString("versionName", "")
        val updatePolicy = release.optString("updatePolicy", "optional")
        val minSupported = release.optInt("minSupportedVersionCode", 0)

        if (!approved || versionCode <= BuildConfig.VERSION_CODE || versionName.isBlank()) return

        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val lastNotified = prefs.getInt(KEY_LAST_NOTIFIED_VC, 0)
        if (lastNotified >= versionCode) return

        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (!manager.areNotificationsEnabled()) return

        AndroidNotificationBridge.ensureNotificationChannel(context)
        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            data = Uri.parse("starxflow://settings")
            putExtra(AndroidNotificationBridge.EXTRA_EVENT_TYPE, "app_update")
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID,
            openIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val isMandatory = updatePolicy == "mandatory" || BuildConfig.VERSION_CODE < minSupported
        val title = if (isMandatory) {
            "Required StarX Flow update ($versionName)"
        } else {
            "StarX Flow $versionName available"
        }
        val notification = NotificationCompat.Builder(context, AndroidNotificationBridge.CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(title)
            .setContentText("Tap to open Application Updates and install build $versionCode.")
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        manager.notify(NOTIFICATION_ID, notification)
        prefs.edit().putInt(KEY_LAST_NOTIFIED_VC, versionCode).apply()
    }

    companion object {
        const val JOB_ID = 7108
        private const val NOTIFICATION_ID = 7109
        const val PREFS_NAME = "starx_app_update_prefs"
        private const val KEY_LAST_NOTIFIED_VC = "last_notified_version_code"
    }
}
