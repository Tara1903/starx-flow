package com.starxflow.mobile.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp

// Unified Spatial Design System tokens synced with src/styles/liquid-emerald.css
internal object SpatialPalette {
    // Neutral Graphite Dark Foundation
    val DarkCanvas = Color(0xFF090B0F)
    val DarkAppBg = Color(0xFF0D1117)
    val DarkSurfacePrimary = Color(0xFF11151C)
    val DarkSurfaceSecondary = Color(0xFF151A22)
    val DarkSurfaceElevated = Color(0xFF191F28)
    val DarkSurfaceOverlay = Color(0xFF202732)
    val DarkBorderSubtle = Color(0xFF252D37)
    val DarkBorderStandard = Color(0xFF28313D)
    val DarkBorderStrong = Color(0xFF394554)
    val DarkTextPrimary = Color(0xFFF1F5F9)
    val DarkTextSecondary = Color(0xFF9CA9B8)
    val DarkTextMuted = Color(0xFF778494)

    // Crafted Light Appearance
    val LightCanvas = Color(0xFFF7F8FA)
    val LightSurfaceSecondary = Color(0xFFF0F2F5)
    val LightSurfacePrimary = Color(0xFFFFFFFF)
    val LightBorderSubtle = Color(0xFFE7EBEF)
    val LightBorderStandard = Color(0xFFDDE3E9)
    val LightBorderStrong = Color(0xFFCBD3DC)
    val LightTextPrimary = Color(0xFF111827)
    val LightTextSecondary = Color(0xFF64748B)
    val LightTextMuted = Color(0xFF6E7A8A)
    val LightSelectedSurface = Color(0xFFDDF4EA)
    val LightAction = Color(0xFF087F5B)

    // Brand Emerald & Functional Accents
    val EmeraldPrimary = Color(0xFF34D399)
    val EmeraldAction = Color(0xFF10B981)
    val EmeraldBright = Color(0xFF00F5A0)
    val EmeraldMint = Color(0xFFA5E8CF)
    val EmeraldDeep = Color(0xFF176B50)
    val OnActionDark = Color(0xFF05130D)
    val CyanInfo = Color(0xFF22D3EE)
    val Warning = Color(0xFFF59E0B)
    val Error = Color(0xFFEF4444)
    val Information = Color(0xFF38BDF8)
    val LightWarningInk = Color(0xFFB45309)
    val LightErrorInk = Color(0xFFDC2626)
    val LightInfoInk = Color(0xFF0369A1)
}

// Preserved legacy symbol for backward compatibility inside Theme/Components
internal object LiquidEmerald {
    val ObsidianBlack = SpatialPalette.DarkCanvas
    val MidnightForest = SpatialPalette.DarkAppBg
    val DeepEmerald = SpatialPalette.DarkSurfacePrimary
    val ForestGlass = SpatialPalette.DarkSurfaceSecondary
    val LiquidForest = SpatialPalette.DarkSurfaceElevated
    val DarkJade = SpatialPalette.EmeraldDeep
    val RoyalJade = Color(0xFF1E623D)
    val MetallicEmerald = SpatialPalette.DarkBorderStrong
    val SilverMint = SpatialPalette.DarkTextSecondary
    val SignatureEmerald = SpatialPalette.EmeraldAction
    val LiquidMint = SpatialPalette.EmeraldPrimary
    val AuroraGreen = SpatialPalette.EmeraldBright
    val ElectricJade = Color(0xFF8CE8A2)
    val AuroraLime = Color(0xFFB8EE98)
    val CrystalMint = SpatialPalette.EmeraldMint
    val LiquidTeal = SpatialPalette.CyanInfo
    val FrostedSilver = SpatialPalette.LightSurfaceSecondary
    val PolarWhite = Color(0xFFFAFAFA)
    val Warning = SpatialPalette.Warning
    val Error = SpatialPalette.Error
    val Information = SpatialPalette.Information
    val DayAction = SpatialPalette.LightAction
    val LiquidEmeraldStops = listOf(DarkJade, SignatureEmerald, LiquidMint)
    val AuroraFlowStops = listOf(SignatureEmerald, LiquidMint, AuroraGreen)
    val MetallicGlassStops = listOf(DeepEmerald, DarkBorderStop, LiquidMint, LiquidForest)
    val MidnightAtmosphereStops = listOf(ObsidianBlack, MidnightForest, LiquidForest)
    val CrystalGlowStops = listOf(LiquidTeal, LiquidMint, CrystalMint)
}

private val DarkBorderStop = SpatialPalette.DarkBorderStandard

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
    val selected: Color,
    val successInk: Color,
    val warningInk: Color,
    val errorInk: Color,
    val infoInk: Color,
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

val DarkStarXColors = with(SpatialPalette) {
    StarXColors(
        isDark = true,
        background = DarkCanvas,
        secondaryBg = DarkAppBg,
        cardSurface = DarkSurfacePrimary,
        elevatedSurface = DarkSurfaceElevated,
        recessedSurface = DarkSurfaceSecondary,
        textPrimary = DarkTextPrimary,
        textSecondary = DarkTextSecondary,
        textMuted = DarkTextMuted,
        freshGreen = EmeraldPrimary,
        selected = EmeraldPrimary,
        successInk = EmeraldPrimary,
        warningInk = Color(0xFFFBBF24),
        errorInk = Color(0xFFF87171),
        infoInk = Information,
        border = DarkBorderSubtle,
        borderEmerald = DarkBorderStandard,
        borderActive = DarkBorderStrong,
        scrim = DarkCanvas.copy(alpha = 0.65f),
        iconButtonFill = DarkSurfaceElevated,
        disabledButtonStart = DarkSurfaceElevated,
        disabledButtonEnd = DarkSurfaceSecondary,
        glassSubtle = listOf(DarkSurfacePrimary.copy(alpha = 0.92f), DarkSurfaceSecondary.copy(alpha = 0.88f)),
        glassPremium = listOf(DarkSurfaceElevated.copy(alpha = 0.94f), DarkSurfacePrimary.copy(alpha = 0.92f)),
        glassFocal = listOf(DarkSurfaceOverlay.copy(alpha = 0.98f), DarkSurfacePrimary.copy(alpha = 0.96f))
    )
}

val LightStarXColors = with(SpatialPalette) {
    StarXColors(
        isDark = false,
        background = LightCanvas,
        secondaryBg = LightSurfaceSecondary,
        cardSurface = LightSurfacePrimary,
        elevatedSurface = LightSurfacePrimary,
        recessedSurface = LightSurfaceSecondary,
        textPrimary = LightTextPrimary,
        textSecondary = LightTextSecondary,
        textMuted = LightTextMuted,
        freshGreen = LightAction,
        selected = LightAction,
        successInk = LightAction,
        warningInk = LightWarningInk,
        errorInk = LightErrorInk,
        infoInk = LightInfoInk,
        border = LightBorderSubtle,
        borderEmerald = LightBorderStandard,
        borderActive = LightBorderStrong,
        scrim = LightTextPrimary.copy(alpha = 0.42f),
        iconButtonFill = LightSurfaceSecondary,
        disabledButtonStart = LightSurfaceSecondary,
        disabledButtonEnd = LightBorderSubtle,
        glassSubtle = listOf(LightSurfacePrimary.copy(alpha = 0.96f), LightSurfaceSecondary.copy(alpha = 0.82f)),
        glassPremium = listOf(LightSurfacePrimary, LightCanvas.copy(alpha = 0.94f)),
        glassFocal = listOf(LightSurfacePrimary, LightSelectedSurface.copy(alpha = 0.48f), LightSurfacePrimary)
    )
}

val LocalStarXColors = staticCompositionLocalOf { DarkStarXColors }

// Brand Constants (Shared Across Themes)
val StarXGreen = SpatialPalette.EmeraldAction
val StarXOnPrimary = SpatialPalette.OnActionDark
val StarXAccentGlow = StarXGreen.copy(alpha = 0.16f)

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
val StarXStatusActive: Color @Composable get() = LocalStarXColors.current.successInk
val StarXStatusWarning: Color @Composable get() = LocalStarXColors.current.warningInk
val StarXStatusError: Color @Composable get() = LocalStarXColors.current.errorInk
val StarXStatusInfo: Color @Composable get() = LocalStarXColors.current.infoInk

// Channel Identity Colors
val StarXChannelWhatsApp = Color(0xFF25D366)
val StarXChannelInstagram = Color(0xFFE1306C)
val StarXChannelMessenger = Color(0xFF0084FF)
val StarXChannelEmail = Color(0xFF3B82F6)
val StarXChannelSMS = Color(0xFF8B5CF6)
val StarXChannelWeb = StarXGreen

// Liquid Glass Tints (Restrained Workspace Depth)
val GlassSubtleTint = SpatialPalette.DarkTextSecondary.copy(alpha = 0.04f)
val GlassPremiumTint = SpatialPalette.DarkSurfaceElevated.copy(alpha = 0.08f)
val GlassFocalTint = SpatialPalette.EmeraldAction.copy(alpha = 0.14f)
