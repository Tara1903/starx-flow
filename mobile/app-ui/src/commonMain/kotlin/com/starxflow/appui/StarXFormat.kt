package com.starxflow.appui

import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToLong

/**
 * Pure Kotlin Multiplatform decimal & grouping formatters (zero JVM `String.format` dependency so iOS compiles cleanly!).
 */
internal fun formatDecimal(value: Double, decimals: Int = 2): String {
    if (value.isNaN() || value.isInfinite()) return "0"
    val d = decimals.coerceIn(0, 6)
    val factor = 10.0.pow(d)
    val rounded = (value * factor).roundToLong()
    val neg = rounded < 0L
    val absRounded = abs(rounded)
    val intPart = absRounded / factor.toLong()
    val intStr = formatGroupedInt(intPart)
    if (d == 0) return (if (neg) "-" else "") + intStr
    val fracPart = (absRounded % factor.toLong()).toString().padStart(d, '0')
    return (if (neg) "-" else "") + "$intStr.$fracPart"
}

internal fun formatGroupedInt(value: Long): String {
    val s = abs(value).toString()
    if (s.length <= 3) return if (value < 0) "-$s" else s
    val sb = StringBuilder()
    var count = 0
    for (i in s.lastIndex downTo 0) {
        sb.append(s[i])
        count++
        if (count % 3 == 0 && i > 0) sb.append(',')
    }
    if (value < 0) sb.append('-')
    return sb.reverse().toString()
}

internal fun formatFloat(value: Float, decimals: Int = 2): String =
    formatDecimal(value.toDouble(), decimals)

internal fun formatEnumLabel(raw: String): String = when (raw.lowercase()) {
    "web_chat", "web" -> "Web Chat"
    "whatsapp" -> "WhatsApp"
    "instagram" -> "Instagram"
    "email" -> "Email"
    "sms" -> "SMS"
    "sop" -> "SOP"
    "faq" -> "FAQ"
    "followup" -> "Follow-up"
    "claude-desktop-mcp" -> "Claude Desktop MCP"
    "vscode-assistant" -> "VS Code Assistant"
    "ai" -> "AI Assistant"
    "user" -> "Customer"
    "system" -> "Internal Note"
    "human" -> "Human"
    "full_os" -> "Full access"
    "tv_display_readonly" -> "Read-only TV"
    "watch_companion" -> "Watch companion"
    "android_tv" -> "Android TV"
    "wear_os" -> "Wear OS"
    else -> raw.replace('_', ' ').replace('-', ' ')
        .split(' ')
        .filter { it.isNotBlank() }
        .joinToString(" ") { part -> part.replaceFirstChar { it.uppercase() } }
}

internal fun formatInvoiceCode(rawId: String): String {
    val clean = rawId.trim()
    val match = Regex("^inv[_-]?(\\d+)$", RegexOption.IGNORE_CASE).matchEntire(clean)
    return if (match != null) {
        "INV-${match.groupValues[1].padStart(4, '0')}"
    } else clean.uppercase()
}

internal fun formatScopeLabel(scope: String): String = when (scope.lowercase()) {
    "leads:read" -> "Read leads"
    "leads:write" -> "Manage leads"
    "calendar:read" -> "Read calendar"
    "calendar:write" -> "Manage bookings"
    "knowledge:read" -> "Read knowledge"
    "knowledge:write" -> "Edit knowledge"
    "inbox:read" -> "Read conversations"
    "inbox:write" -> "Reply in inbox"
    "orders:read" -> "Read orders"
    "tasks:read" -> "Read tasks"
    "tasks:write" -> "Manage tasks"
    else -> formatEnumLabel(scope.replace(':', ' '))
}

internal fun planRank(planId: String): Int = when (planId.lowercase()) {
    "free", "trial" -> 0
    "starter" -> 1
    "growth" -> 2
    "pro", "enterprise" -> 3
    else -> 1
}
