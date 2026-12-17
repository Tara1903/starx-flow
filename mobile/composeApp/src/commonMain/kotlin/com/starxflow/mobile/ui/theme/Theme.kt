package com.starxflow.mobile.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color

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
        primary = SpatialPalette.LightAction,
        onPrimary = Color.White,
        primaryContainer = SpatialPalette.LightSelectedSurface,
        onPrimaryContainer = SpatialPalette.EmeraldDeep,
        secondary = SpatialPalette.LightAction,
        onSecondary = Color.White,
        secondaryContainer = secondaryBg,
        onSecondaryContainer = SpatialPalette.LightTextPrimary,
        tertiary = SpatialPalette.EmeraldDeep,
        onTertiary = Color.White,
        tertiaryContainer = SpatialPalette.LightSurfaceSecondary,
        onTertiaryContainer = SpatialPalette.LightTextPrimary,
        background = background,
        onBackground = textPrimary,
        surface = cardSurface,
        onSurface = textPrimary,
        surfaceVariant = recessedSurface,
        onSurfaceVariant = textSecondary,
        surfaceTint = SpatialPalette.LightAction,
        surfaceDim = recessedSurface,
        surfaceBright = cardSurface,
        surfaceContainerLowest = cardSurface,
        surfaceContainerLow = background,
        surfaceContainer = elevatedSurface,
        surfaceContainerHigh = secondaryBg,
        surfaceContainerHighest = recessedSurface,
        outline = borderActive,
        outlineVariant = border,
        inverseSurface = SpatialPalette.DarkSurfacePrimary,
        inverseOnSurface = SpatialPalette.DarkTextPrimary,
        inversePrimary = SpatialPalette.EmeraldPrimary,
        error = errorInk,
        onError = Color.White,
        errorContainer = SpatialPalette.Error.copy(alpha = 0.12f),
        onErrorContainer = errorInk,
        scrim = scrim,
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
