package com.starxflow.mobile.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider

private val DarkColorScheme = darkColorScheme(
    primary = StarXGreen,
    onPrimary = StarXOnPrimary,
    secondary = ColorTokens.darkFreshGreen,
    onSecondary = StarXOnPrimary,
    background = DarkStarXColors.background,
    onBackground = DarkStarXColors.textPrimary,
    surface = DarkStarXColors.cardSurface,
    onSurface = DarkStarXColors.textPrimary,
    surfaceVariant = DarkStarXColors.elevatedSurface,
    onSurfaceVariant = DarkStarXColors.textSecondary,
    outline = DarkStarXColors.border,
    error = StarXStatusError
)

private val LightColorScheme = lightColorScheme(
    primary = StarXGreen,
    onPrimary = StarXOnPrimary,
    secondary = StarXDarkGreen,
    onSecondary = StarXOnPrimary,
    background = LightStarXColors.background,
    onBackground = LightStarXColors.textPrimary,
    surface = LightStarXColors.cardSurface,
    onSurface = LightStarXColors.textPrimary,
    surfaceVariant = LightStarXColors.elevatedSurface,
    onSurfaceVariant = LightStarXColors.textSecondary,
    outline = LightStarXColors.border,
    error = StarXStatusError
)

private object ColorTokens {
    val darkFreshGreen = DarkStarXColors.freshGreen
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
