package com.starxflow.mobile

import android.content.Context
import android.os.Bundle
import com.google.firebase.FirebaseApp
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.firebase.appcheck.AppCheckProviderFactory
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.crashlytics.FirebaseCrashlytics
import com.google.firebase.perf.FirebasePerformance
import com.google.firebase.perf.metrics.Trace
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.FirebaseRemoteConfigSettings
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.security.AppCheckTokenProvider
import com.starxflow.shared.telemetry.NoOpTraceHandle
import com.starxflow.shared.telemetry.RemoteConfigProvider
import com.starxflow.shared.telemetry.RemoteConfigSnapshot
import com.starxflow.shared.telemetry.StarXTelemetry
import com.starxflow.shared.telemetry.TelemetrySanitizer
import com.starxflow.shared.telemetry.TelemetryTraceHandle
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

private class AndroidPerfTraceHandle(
    private val trace: Trace
) : TelemetryTraceHandle {
    override fun putAttribute(key: String, value: String) {
        val cleanKey = key.lowercase().replace(Regex("[^a-z0-9_]"), "_").take(32)
        val cleanVal = TelemetrySanitizer.scrubText(value).take(96)
        if (cleanKey.isNotBlank() && cleanVal.isNotBlank()) {
            runCatching { trace.putAttribute(cleanKey, cleanVal) }
        }
    }

    override fun putMetric(key: String, value: Long) {
        val cleanKey = key.lowercase().replace(Regex("[^a-z0-9_]"), "_").take(32)
        if (cleanKey.isNotBlank()) {
            runCatching { trace.putMetric(cleanKey, value) }
        }
    }

    override fun stop() {
        runCatching { trace.stop() }
    }
}

class AndroidStarXTelemetry(
    private val context: Context,
    private val secureStorage: SecureStorage
) : StarXTelemetry {

    private val _consent = MutableStateFlow(
        secureStorage.getString(KEY_TELEMETRY_CONSENT)?.toBooleanStrictOrNull() ?: true
    )
    override val consentEnabled: StateFlow<Boolean> = _consent.asStateFlow()

    override val isFirebaseConfigured: Boolean
        get() = runCatching { FirebaseApp.getApps(context).isNotEmpty() }.getOrDefault(false)

    override fun initialize(appVersion: String, buildType: String) {
        if (!isFirebaseConfigured) return
        applyCollectionFlags(_consent.value)
        runCatching {
            val crashlytics = FirebaseCrashlytics.getInstance()
            crashlytics.setCustomKey("app_version", appVersion.take(32))
            crashlytics.setCustomKey("build_type", buildType.take(24))
            crashlytics.setCustomKey("kmp_target", "android")
        }
    }

    override fun setConsent(enabled: Boolean) {
        _consent.value = enabled
        secureStorage.putString(KEY_TELEMETRY_CONSENT, enabled.toString())
        if (isFirebaseConfigured) {
            applyCollectionFlags(enabled)
        }
    }

    private fun applyCollectionFlags(enabled: Boolean) {
        runCatching { FirebaseCrashlytics.getInstance().setCrashlyticsCollectionEnabled(enabled) }
        runCatching { FirebaseAnalytics.getInstance(context).setAnalyticsCollectionEnabled(enabled) }
        runCatching { FirebasePerformance.getInstance().isPerformanceCollectionEnabled = enabled }
    }

    override fun setWorkspaceContext(workspaceId: String?) {
        if (!isFirebaseConfigured) return
        val hashed = TelemetrySanitizer.hashIdentifier(workspaceId) ?: "unselected"
        runCatching { FirebaseCrashlytics.getInstance().setCustomKey("workspace_hash", hashed) }
        if (_consent.value) {
            runCatching { FirebaseAnalytics.getInstance(context).setUserProperty("workspace_scope", hashed) }
        }
    }

    override fun logEvent(name: String, params: Map<String, String>) {
        if (!_consent.value || !isFirebaseConfigured) return
        if (!TelemetrySanitizer.isAllowedEvent(name)) return
        val clean = TelemetrySanitizer.sanitizeParams(params)
        val bundle = Bundle().apply {
            clean.forEach { (k, v) -> putString(k, v) }
        }
        runCatching { FirebaseAnalytics.getInstance(context).logEvent(name, bundle) }
    }

    override fun recordNonFatal(tag: String, message: String, throwable: Throwable?) {
        if (!_consent.value || !isFirebaseConfigured) return
        val cleanTag = tag.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(32)
        val cleanMsg = TelemetrySanitizer.scrubText(message)
        runCatching {
            val crashlytics = FirebaseCrashlytics.getInstance()
            crashlytics.log("[$cleanTag] $cleanMsg")
            crashlytics.recordException(
                NonFatalDiagnosticException("[$cleanTag] $cleanMsg", throwable?.let {
                    RuntimeException(TelemetrySanitizer.scrubText(it.message ?: it::class.simpleName.orEmpty()))
                })
            )
        }
    }

    override fun startTrace(name: String): TelemetryTraceHandle {
        if (!_consent.value || !isFirebaseConfigured) return NoOpTraceHandle
        val safeName = name.lowercase().replace(Regex("[^a-z0-9_]"), "_").take(64)
        return runCatching {
            val trace = FirebasePerformance.getInstance().newTrace(safeName)
            trace.start()
            AndroidPerfTraceHandle(trace)
        }.getOrElse { NoOpTraceHandle }
    }

    private class NonFatalDiagnosticException(message: String, cause: Throwable?) : Exception(message, cause)

    companion object {
        const val KEY_TELEMETRY_CONSENT = "starx_telemetry_consent_enabled"
    }
}

class AndroidRemoteConfigProvider(
    private val context: Context
) : RemoteConfigProvider {

    private val _config = MutableStateFlow(RemoteConfigSnapshot())
    override val config: StateFlow<RemoteConfigSnapshot> = _config.asStateFlow()
    private var defaultsInitialized = false

    private fun isConfigured(): Boolean =
        runCatching { FirebaseApp.getApps(context).isNotEmpty() }.getOrDefault(false)

    private fun ensureDefaults(rc: FirebaseRemoteConfig) {
        if (defaultsInitialized) return
        defaultsInitialized = true
        val settings = FirebaseRemoteConfigSettings.Builder()
            .setMinimumFetchIntervalInSeconds(if (BuildConfig.DEBUG) 60L else 3600L)
            .build()
        rc.setConfigSettingsAsync(settings)
        rc.setDefaultsAsync(R.xml.remote_config_defaults)
        rc.setDefaultsAsync(
            mapOf(
                "min_supported_version_code" to 1L,
                "recommended_version_code" to 1L,
                "maintenance_active" to false,
                "maintenance_notice" to "",
                "ui_glass_intensity" to "standard",
                "enable_ai_suggestion_chips" to true,
                "enable_experimental_fleet_insights" to false,
                "update_banner_enabled" to true,
                "update_title" to "Update available",
                "update_message" to "A newer version of StarX Flow is available with reliability and security updates."
            )
        )
    }

    override suspend fun refresh(force: Boolean) {
        if (!isConfigured()) return
        val rc = runCatching { FirebaseRemoteConfig.getInstance() }.getOrNull() ?: return
        ensureDefaults(rc)
        val ok = suspendCancellableCoroutine { cont ->
            val task = if (force) rc.fetch(0L).continueWithTask { rc.activate() } else rc.fetchAndActivate()
            task.addOnCompleteListener { result ->
                if (cont.isActive) cont.resume(result.isSuccessful)
            }
        }
        _config.value = readSnapshot(rc, source = if (ok) "remote" else "offline_cached")
    }

    private fun readSnapshot(rc: FirebaseRemoteConfig, source: String): RemoteConfigSnapshot {
        return RemoteConfigSnapshot(
            minSupportedVersionCode = rc.getLong("min_supported_version_code").coerceAtLeast(1L),
            recommendedVersionCode = rc.getLong("recommended_version_code").coerceAtLeast(1L),
            maintenanceActive = rc.getBoolean("maintenance_active"),
            maintenanceNotice = rc.getString("maintenance_notice").take(220),
            uiGlassIntensity = rc.getString("ui_glass_intensity").ifBlank { "standard" },
            enableAiSuggestionChips = rc.getBoolean("enable_ai_suggestion_chips"),
            enableExperimentalFleetInsights = rc.getBoolean("enable_experimental_fleet_insights"),
            updateBannerEnabled = rc.getBoolean("update_banner_enabled"),
            updateTitle = rc.getString("update_title").ifBlank { "Update available" },
            updateMessage = rc.getString("update_message").ifBlank {
                "A newer version of StarX Flow is available."
            },
            source = source
        )
    }
}

class AndroidAppCheckTokenProvider(
    private val context: Context
) : AppCheckTokenProvider {

    @Volatile
    private var installed = false
    private val tokenMutex = Mutex()
    @Volatile
    private var failureBackoffUntilMs: Long = 0L

    private fun ensureInstalled(): Boolean {
        val configured = runCatching { FirebaseApp.getApps(context).isNotEmpty() }.getOrDefault(false)
        if (!configured) return false
        if (installed) return true
        synchronized(this) {
            if (installed) return true
            runCatching {
                val appCheck = FirebaseAppCheck.getInstance()
                val factory: AppCheckProviderFactory = if (BuildConfig.DEBUG) {
                    val debugFactory = runCatching {
                        Class.forName("com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory")
                            .getMethod("getInstance")
                            .invoke(null) as? AppCheckProviderFactory
                    }.getOrNull()
                    debugFactory ?: PlayIntegrityAppCheckProviderFactory.getInstance()
                } else {
                    PlayIntegrityAppCheckProviderFactory.getInstance()
                }
                appCheck.installAppCheckProviderFactory(factory)
                installed = true
            }
        }
        return installed
    }

    override suspend fun getToken(forceRefresh: Boolean): String? {
        if (!ensureInstalled()) return null
        val now = System.currentTimeMillis()
        if (!forceRefresh && now < failureBackoffUntilMs) return null
        return tokenMutex.withLock {
            val checkNow = System.currentTimeMillis()
            if (!forceRefresh && checkNow < failureBackoffUntilMs) return@withLock null
            val token = withTimeoutOrNull(2500L) {
                suspendCancellableCoroutine { cont ->
                    runCatching {
                        FirebaseAppCheck.getInstance().getAppCheckToken(forceRefresh)
                            .addOnCompleteListener { task ->
                                val tok = if (task.isSuccessful) task.result?.token else null
                                if (cont.isActive) cont.resume(tok)
                            }
                    }.onFailure {
                        if (cont.isActive) cont.resume(null)
                    }
                }
            }
            if (token == null) {
                failureBackoffUntilMs = System.currentTimeMillis() + 45_000L
            } else {
                failureBackoffUntilMs = 0L
            }
            token
        }
    }
}
