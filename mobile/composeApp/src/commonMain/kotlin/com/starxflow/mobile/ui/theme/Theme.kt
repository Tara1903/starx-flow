package com.starxflow.mobile.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider

private val DarkColorScheme = with(DarkStarXColors) {
    darkColorScheme(
        primary = StarXGreen,
        onPrimary = StarXOnPrimary,
        primaryContainer = LiquidEmerald.DarkJade,
        onPrimaryContainer = LiquidEmerald.CrystalMint,
        secondary = freshGreen,
        onSecondary = StarXOnPrimary,
        secondaryContainer = recessedSurface,
        onSecondaryContainer = LiquidEmerald.CrystalMint,
        tertiary = LiquidEmerald.LiquidTeal,
        onTertiary = StarXOnPrimary,
        tertiaryContainer = elevatedSurface,
        onTertiaryContainer = LiquidEmerald.CrystalMint,
        background = background,
        onBackground = textPrimary,
        surface = cardSurface,
        onSurface = textPrimary,
        surfaceVariant = elevatedSurface,
        onSurfaceVariant = textSecondary,
        surfaceTint = StarXGreen,
        surfaceDim = background,
        surfaceBright = elevatedSurface,
        surfaceContainerLowest = background,
        surfaceContainerLow = secondaryBg,
        surfaceContainer = cardSurface,
        surfaceContainerHigh = recessedSurface,
        surfaceContainerHighest = elevatedSurface,
        outline = borderActive,
        outlineVariant = border,
        inverseSurface = LiquidEmerald.FrostedSilver,
        inverseOnSurface = LiquidEmerald.DeepEmerald,
        inversePrimary = LiquidEmerald.DayAction,
        error = errorInk,
        onError = StarXOnPrimary,
        errorContainer = LiquidEmerald.Error.copy(alpha = 0.16f),
        onErrorContainer = errorInk,
        scrim = LiquidEmerald.ObsidianBlack,
    )
}

private val LightColorScheme = with(LightStarXColors) {
    lightColorScheme(
        primary = LiquidEmerald.DayAction,
        onPrimary = LiquidEmerald.PolarWhite,
        primaryContainer = LiquidEmerald.CrystalMint,
        onPrimaryContainer = LiquidEmerald.DarkJade,
        secondary = LiquidEmerald.RoyalJade,
        onSecondary = LiquidEmerald.PolarWhite,
        secondaryContainer = secondaryBg,
        onSecondaryContainer = LiquidEmerald.DarkJade,
        tertiary = LiquidEmerald.DarkJade,
        onTertiary = LiquidEmerald.PolarWhite,
        tertiaryContainer = LiquidEmerald.FrostedSilver,
        onTertiaryContainer = LiquidEmerald.DarkJade,
        background = background,
        onBackground = textPrimary,
        surface = cardSurface,
        onSurface = textPrimary,
        surfaceVariant = recessedSurface,
        onSurfaceVariant = textSecondary,
        surfaceTint = LiquidEmerald.DayAction,
        surfaceDim = recessedSurface,
        surfaceBright = cardSurface,
        surfaceContainerLowest = cardSurface,
        surfaceContainerLow = background,
        surfaceContainer = elevatedSurface,
        surfaceContainerHigh = secondaryBg,
        surfaceContainerHighest = recessedSurface,
        outline = borderActive,
        outlineVariant = border,
        inverseSurface = LiquidEmerald.DeepEmerald,
        inverseOnSurface = LiquidEmerald.PolarWhite,
        inversePrimary = LiquidEmerald.LiquidMint,
        error = errorInk,
        onError = LiquidEmerald.PolarWhite,
        errorContainer = LiquidEmerald.Error.copy(alpha = 0.12f),
        onErrorContainer = errorInk,
        scrim = LiquidEmerald.ObsidianBlack,
    )
}

@Composable
fun StarXTheme(
    themeMode: StarXThemeMode = StarXThemeMode.SYSTEM,
    content: @Composable () -> Unit
) {
    val systemDark = isSystemInDarkTheme()
    val useDark = when (themeMode) {
        StarXThemeMode.SYSTEM -> systemDark
        StarXThemeMode.DARK -> true
        StarXThemeMode.LIGHT -> false
    }
    val palette = if (useDark) DarkStarXColors else LightStarXColors
    val colorScheme = if (useDark) DarkColorScheme else LightColorScheme

    ApplyPlatformSystemBars(isDark = useDark)

    CompositionLocalProvider(LocalStarXColors provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            content = content
        )
    }
}
