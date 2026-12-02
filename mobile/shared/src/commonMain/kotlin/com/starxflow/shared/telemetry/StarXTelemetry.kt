package com.starxflow.shared.telemetry

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

interface TelemetryTraceHandle {
    fun putAttribute(key: String, value: String)
    fun putMetric(key: String, value: Long)
    fun stop()
}

object NoOpTraceHandle : TelemetryTraceHandle {
    override fun putAttribute(key: String, value: String) = Unit
    override fun putMetric(key: String, value: Long) = Unit
    override fun stop() = Unit
}

object TelemetrySanitizer {
    private val ALLOWED_EVENTS = setOf(
        "onboarding_completed",
        "workspace_selected",
        "dashboard_opened",
        "inbox_opened",
        "crm_opened",
        "calendar_opened",
        "agents_opened",
        "automation_opened",
        "analytics_opened",
        "appointment_created",
        "task_completed",
        "notification_opened",
        "offline_sync_completed",
        "push_permission_prompted",
        "push_permission_result",
        "app_update_banner_clicked"
    )

    private val BLOCKED_KEYS = setOf(
        "email", "phone", "mobile", "name", "customer_name", "message", "body", "content",
        "transcript", "notes", "token", "access_token", "refresh_token", "password", "otp",
        "code", "health", "diagnosis", "intake"
    )

    private val EMAIL_REGEX = Regex("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}")
    private val PHONE_REGEX = Regex("\\+?\\d[\\d\\s().-]{7,}\\d")
    private val BEARER_REGEX = Regex("Bearer\\s+[A-Za-z0-9._-]+", RegexOption.IGNORE_CASE)

    fun isAllowedEvent(name: String): Boolean = name in ALLOWED_EVENTS

    fun sanitizeParams(params: Map<String, String>): Map<String, String> {
        val result = linkedMapOf<String, String>()
        for ((rawKey, rawVal) in params) {
            val key = rawKey.lowercase().replace(Regex("[^a-z0-9_]"), "_").take(40)
            if (key.isBlank() || key in BLOCKED_KEYS) continue
            val clean = scrubText(rawVal).take(100)
            if (clean.isNotBlank()) result[key] = clean
        }
        return result
    }

    fun scrubText(input: String): String {
        return input
            .replace(BEARER_REGEX, "Bearer [REDACTED]")
            .replace(EMAIL_REGEX, "[EMAIL]")
            .replace(PHONE_REGEX, "[PHONE]")
            .take(300)
    }

    fun hashIdentifier(raw: String?): String? {
        val trimmed = raw?.trim().orEmpty()
        if (trimmed.isEmpty()) return null
        var hash = 2166136261u
        for (ch in trimmed) {
            hash = hash xor ch.code.toUInt()
            hash *= 16777619u
        }
        return "ws_${hash.toString(16)}"
    }
}

interface StarXTelemetry {
    val consentEnabled: StateFlow<Boolean>
    val isFirebaseConfigured: Boolean
    fun initialize(appVersion: String, buildType: String)
    fun setConsent(enabled: Boolean)
    fun setWorkspaceContext(workspaceId: String?)
    fun logEvent(name: String, params: Map<String, String> = emptyMap())
    fun recordNonFatal(tag: String, message: String, throwable: Throwable? = null)
    fun startTrace(name: String): TelemetryTraceHandle
}

suspend inline fun <T> StarXTelemetry.traceSuspend(
    traceName: String,
    attributes: Map<String, String> = emptyMap(),
    crossinline block: suspend () -> T
): T {
    val trace = startTrace(traceName)
    TelemetrySanitizer.sanitizeParams(attributes).forEach { (k, v) -> trace.putAttribute(k, v) }
    return try {
        val out = block()
        trace.putAttribute("outcome", "success")
        out
    } catch (e: Throwable) {
        trace.putAttribute("outcome", "error")
        throw e
    } finally {
        trace.stop()
    }
}

class NoOpStarXTelemetry(initialConsent: Boolean = true) : StarXTelemetry {
    private val _consent = MutableStateFlow(initialConsent)
    override val consentEnabled: StateFlow<Boolean> = _consent.asStateFlow()
    override val isFirebaseConfigured: Boolean = false
    override fun initialize(appVersion: String, buildType: String) = Unit
    override fun setConsent(enabled: Boolean) {
        _consent.value = enabled
    }
    override fun setWorkspaceContext(workspaceId: String?) = Unit
    override fun logEvent(name: String, params: Map<String, String>) = Unit
    override fun recordNonFatal(tag: String, message: String, throwable: Throwable?) = Unit
    override fun startTrace(name: String): TelemetryTraceHandle = NoOpTraceHandle
}
