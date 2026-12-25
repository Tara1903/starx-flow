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
