package com.starxflow.mobile.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp

// Keep these primitives in sync with src/styles/liquid-emerald.css.
internal object LiquidEmerald {
    val ObsidianBlack = Color(0xFF010B06)
    val MidnightForest = Color(0xFF02110A)
    val DeepEmerald = Color(0xFF071D13)
    val ForestGlass = Color(0xFF042515)
    val LiquidForest = Color(0xFF0C3A22)
    val DarkJade = Color(0xFF0D4729)
    val RoyalJade = Color(0xFF1E623D)
    val MetallicEmerald = Color(0xFF4E9D77)
    val SilverMint = Color(0xFFA4C7B5)
    val SignatureEmerald = Color(0xFF10B981)
    val LiquidMint = Color(0xFF34D399)
    val AuroraGreen = Color(0xFF63DFA0)
    val ElectricJade = Color(0xFF8CE8A2)
    val AuroraLime = Color(0xFFB8EE98)
    val CrystalMint = Color(0xFFD6F7E8)
    val LiquidTeal = Color(0xFF14B8A6)
    val FrostedSilver = Color(0xFFE3F3E8)
    val PolarWhite = Color(0xFFFAFAFA)
    val Warning = Color(0xFFF59E0B)
    val Error = Color(0xFFEF4444)
    val Information = Color(0xFF3B82F6)
    val DayAction = lerp(DarkJade, SignatureEmerald, 0.30f)
    val LiquidEmeraldStops = listOf(DarkJade, SignatureEmerald, AuroraGreen)
    val AuroraFlowStops = listOf(SignatureEmerald, AuroraGreen, AuroraLime)
    val MetallicGlassStops = listOf(DeepEmerald, MetallicEmerald, CrystalMint, LiquidForest)
    val MidnightAtmosphereStops = listOf(ObsidianBlack, DeepEmerald, DarkJade)
    val CrystalGlowStops = listOf(LiquidTeal, LiquidMint, CrystalMint)
}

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

val DarkStarXColors = with(LiquidEmerald) {
    StarXColors(
        isDark = true,
        background = ObsidianBlack,
        secondaryBg = MidnightForest,
        cardSurface = DeepEmerald,
        elevatedSurface = LiquidForest,
        recessedSurface = ForestGlass,
        textPrimary = PolarWhite,
        textSecondary = SilverMint,
        textMuted = lerp(SilverMint, DeepEmerald, 0.14f),
        freshGreen = LiquidMint,
        selected = AuroraGreen,
        successInk = AuroraGreen,
        warningInk = lerp(Warning, PolarWhite, 0.25f),
        errorInk = lerp(Error, PolarWhite, 0.35f),
        infoInk = lerp(Information, PolarWhite, 0.35f),
        border = DarkJade,
        borderEmerald = RoyalJade,
        borderActive = MetallicEmerald,
        scrim = ObsidianBlack.copy(alpha = 0.56f),
        iconButtonFill = SilverMint.copy(alpha = 0.12f),
        disabledButtonStart = LiquidForest,
        disabledButtonEnd = ForestGlass,
        glassSubtle = listOf(SilverMint.copy(alpha = 0.08f), ForestGlass.copy(alpha = 0.52f), DeepEmerald.copy(alpha = 0.76f)),
        glassPremium = listOf(MetallicEmerald.copy(alpha = 0.20f), LiquidForest.copy(alpha = 0.68f), DeepEmerald.copy(alpha = 0.92f)),
        glassFocal = listOf(LiquidForest.copy(alpha = 0.96f), ForestGlass.copy(alpha = 0.92f), MidnightForest.copy(alpha = 0.96f))
    )
}

val LightStarXColors = with(LiquidEmerald) {
    StarXColors(
        isDark = false,
        background = lerp(PolarWhite, FrostedSilver, 0.30f),
        secondaryBg = FrostedSilver,
        cardSurface = PolarWhite,
        elevatedSurface = lerp(PolarWhite, FrostedSilver, 0.50f),
        recessedSurface = lerp(FrostedSilver, SilverMint, 0.18f),
        textPrimary = DeepEmerald,
        textSecondary = lerp(DeepEmerald, RoyalJade, 0.55f),
        textMuted = lerp(DeepEmerald, MetallicEmerald, 0.42f),
        freshGreen = DayAction,
        selected = DayAction,
        successInk = DayAction,
        warningInk = lerp(ObsidianBlack, Warning, 0.48f),
        errorInk = lerp(ObsidianBlack, Error, 0.74f),
        infoInk = lerp(ObsidianBlack, Information, 0.75f),
        border = lerp(FrostedSilver, MetallicEmerald, 0.46f),
        borderEmerald = MetallicEmerald,
        borderActive = RoyalJade,
        scrim = DeepEmerald.copy(alpha = 0.54f),
        iconButtonFill = RoyalJade.copy(alpha = 0.09f),
        disabledButtonStart = FrostedSilver,
        disabledButtonEnd = lerp(FrostedSilver, SilverMint, 0.50f),
        glassSubtle = listOf(PolarWhite.copy(alpha = 0.88f), CrystalMint.copy(alpha = 0.32f), FrostedSilver.copy(alpha = 0.52f)),
        glassPremium = listOf(PolarWhite.copy(alpha = 0.92f), SilverMint.copy(alpha = 0.24f), FrostedSilver.copy(alpha = 0.76f)),
        glassFocal = listOf(PolarWhite, FrostedSilver.copy(alpha = 0.94f), CrystalMint.copy(alpha = 0.86f))
    )
}

val LocalStarXColors = staticCompositionLocalOf { DarkStarXColors }

// Brand Constants (Shared Across Themes)
val StarXGreen = LiquidEmerald.SignatureEmerald
val StarXOnPrimary = LiquidEmerald.ObsidianBlack
val StarXAccentGlow = StarXGreen.copy(alpha = 0.20f)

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

// Liquid Glass Tints (3 Tiers)
val GlassSubtleTint = LiquidEmerald.SilverMint.copy(alpha = 0.04f)
val GlassPremiumTint = LiquidEmerald.LiquidForest.copy(alpha = 0.09f)
val GlassFocalTint = LiquidEmerald.SignatureEmerald.copy(alpha = 0.19f)
