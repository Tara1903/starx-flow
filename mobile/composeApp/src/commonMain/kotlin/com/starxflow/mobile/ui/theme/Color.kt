package com.starxflow.mobile.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

enum class StarXThemeMode {
    SYSTEM, DARK, LIGHT;

    companion object {
        fun fromStorage(raw: String?): StarXThemeMode = when (raw?.lowercase()) {
            "dark" -> DARK
            "light" -> LIGHT
            else -> SYSTEM
        }
    }
}

@Immutable
data class StarXColors(
    val isDark: Boolean,
    val background: Color,
    val secondaryBg: Color,
    val cardSurface: Color,
    val elevatedSurface: Color,
    val recessedSurface: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val freshGreen: Color,
    val border: Color,
    val borderEmerald: Color,
    val borderActive: Color,
    val scrim: Color,
    val iconButtonFill: Color,
    val disabledButtonStart: Color,
    val disabledButtonEnd: Color,
    val glassSubtle: List<Color>,
    val glassPremium: List<Color>,
    val glassFocal: List<Color>
)

val DarkStarXColors = StarXColors(
    isDark = true,
    background = Color(0xFF010B06),
    secondaryBg = Color(0xFF02110A),
    cardSurface = Color(0xFF071D13),
    elevatedSurface = Color(0xFF0C3A22),
    recessedSurface = Color(0xFF042515),
    textPrimary = Color(0xFFFAFAFA),
    textSecondary = Color(0xFFA4C7B5),
    textMuted = Color(0xFF89AA99),
    freshGreen = Color(0xFF63DFA0),
    border = Color(0x454E9D77),
    borderEmerald = Color(0x3310B981),
    borderActive = Color(0x6634D399),
    scrim = Color(0xB3010B06),
    iconButtonFill = Color(0x14FFFFFF),
    disabledButtonStart = Color(0xFF1E2822),
    disabledButtonEnd = Color(0xFF161F1A),
    glassSubtle = listOf(Color(0x1534D399), Color(0x0A4E9D77), Color(0x55071D13)),
    glassPremium = listOf(Color(0x264E9D77), Color(0x480C3A22), Color(0xD9071D13)),
    glassFocal = listOf(Color(0xF5042515), Color(0xF5071D13), Color(0xFA02110A))
)

val LightStarXColors = StarXColors(
    isDark = false,
    background = Color(0xFFF4F8F6),
    secondaryBg = Color(0xFFEAF2EE),
    cardSurface = Color(0xFFFFFFFF),
    elevatedSurface = Color(0xFFF0F7F3),
    recessedSurface = Color(0xFFE4EFE9),
    textPrimary = Color(0xFF0D1912),
    textSecondary = Color(0xFF425449),
    textMuted = Color(0xFF66786D),
    freshGreen = Color(0xFF059669),
    border = Color(0x1A0D1912),
    borderEmerald = Color(0x4510B981),
    borderActive = Color(0x80059669),
    scrim = Color(0x880D1912),
    iconButtonFill = Color(0x0D0D1912),
    disabledButtonStart = Color(0xFFD6E2DC),
    disabledButtonEnd = Color(0xFFC8D6CF),
    glassSubtle = listOf(Color(0xD9FFFFFF), Color(0x1410B981), Color(0xEEF4F8F6)),
    glassPremium = listOf(Color(0xE8FFFFFF), Color(0x2410B981), Color(0xFFF0F7F3)),
    glassFocal = listOf(Color(0xFAFFFFFF), Color(0xF0E6F4EC), Color(0xFAF0F7F3))
)

val LocalStarXColors = staticCompositionLocalOf { DarkStarXColors }

// Brand Constants (Shared Across Themes)
val StarXGreen = Color(0xFF10B981)            // Primary Emerald
val StarXDarkGreen = Color(0xFF059669)        // Deep Emerald
val StarXOnPrimary = Color(0xFF04140C)        // High-contrast ink on Primary Emerald
val StarXAccentGlow = Color(0x3310B981)       // Subtle Emerald Glow

// Theme-Aware Surface & Ink Tokens
val StarXBlack: Color @Composable get() = LocalStarXColors.current.background
val StarXSecondaryBg: Color @Composable get() = LocalStarXColors.current.secondaryBg
val StarXCharcoal: Color @Composable get() = LocalStarXColors.current.cardSurface
val StarXElevatedSurface: Color @Composable get() = LocalStarXColors.current.elevatedSurface
val StarXDarkSurface: Color @Composable get() = LocalStarXColors.current.recessedSurface
val StarXFreshGreen: Color @Composable get() = LocalStarXColors.current.freshGreen

val StarXTextPrimary: Color @Composable get() = LocalStarXColors.current.textPrimary
val StarXTextSecondary: Color @Composable get() = LocalStarXColors.current.textSecondary
val StarXTextMuted: Color @Composable get() = LocalStarXColors.current.textMuted

val StarXBorder: Color @Composable get() = LocalStarXColors.current.border
val StarXBorderEmerald: Color @Composable get() = LocalStarXColors.current.borderEmerald
val StarXBorderActive: Color @Composable get() = LocalStarXColors.current.borderActive
val StarXScrim: Color @Composable get() = LocalStarXColors.current.scrim

// Operational Status Colors
val StarXStatusActive = Color(0xFF10B981)     // Confirmed / Active
val StarXStatusWarning = Color(0xFFF59E0B)    // Pending / Needs Attention
val StarXStatusError = Color(0xFFEF4444)      // Cancelled / Lost / Error
val StarXStatusInfo = Color(0xFF3B82F6)       // Informational / Scheduled

// Channel Identity Colors
val StarXChannelWhatsApp = Color(0xFF25D366)
val StarXChannelInstagram = Color(0xFFE1306C)
val StarXChannelMessenger = Color(0xFF0084FF)
val StarXChannelEmail = Color(0xFF3B82F6)
val StarXChannelSMS = Color(0xFF8B5CF6)
val StarXChannelWeb = Color(0xFF10B981)

// Liquid Glass Tints (3 Tiers)
val GlassSubtleTint = Color(0x0AFFFFFF)
val GlassPremiumTint = Color(0x1814221A)
val GlassFocalTint = Color(0x3010B981)
