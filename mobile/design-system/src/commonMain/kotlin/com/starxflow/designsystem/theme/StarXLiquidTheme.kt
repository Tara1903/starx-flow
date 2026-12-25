package com.starxflow.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.designsystem.tokens.StarXLightColors
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXSemanticColors

enum class StarXLiquidThemeMode {
    LIGHT,
    DARK,
    SYSTEM
}

@Immutable
data class StarXLiquidEnvironment(
    val qualityTier: StarXQualityTier = StarXQualityTier.HIGH,
    val reducedTransparency: Boolean = false,
    val reducedMotion: Boolean = false,
    val highContrast: Boolean = false
)

val LocalStarXLiquidColors = staticCompositionLocalOf<StarXSemanticColors> { StarXDarkColors }
val LocalStarXLiquidEnvironment = staticCompositionLocalOf { StarXLiquidEnvironment() }

/**
 * Wraps both StarX Liquid semantic locals AND Material3 colorScheme so zero default
 * Material violet/purple ever leaks into Switches, Sliders, OutlinedButtons, or TextFields.
 */
@Composable
fun StarXLiquidTheme(
    themeMode: StarXLiquidThemeMode = StarXLiquidThemeMode.SYSTEM,
    environment: StarXLiquidEnvironment = StarXLiquidEnvironment(),
    content: @Composable () -> Unit
) {
    val isDark = when (themeMode) {
        StarXLiquidThemeMode.DARK -> true
        StarXLiquidThemeMode.LIGHT -> false
        StarXLiquidThemeMode.SYSTEM -> isSystemInDarkTheme()
    }
    val colors = if (isDark) StarXDarkColors else StarXLightColors
    val m3Scheme = if (isDark) {
        darkColorScheme(
            primary = colors.accent,
            onPrimary = colors.onAccent,
            primaryContainer = colors.accent.copy(alpha = 0.20f),
            onPrimaryContainer = colors.accentOnSurface,
            secondary = colors.accentOnSurface,
            onSecondary = colors.onAccent,
            secondaryContainer = colors.elevatedSurface,
            onSecondaryContainer = colors.textPrimary,
            background = colors.canvas,
            onBackground = colors.textPrimary,
            surface = colors.contentSurface,
            onSurface = colors.textPrimary,
            surfaceVariant = colors.elevatedSurface,
            onSurfaceVariant = colors.textSecondary,
            outline = colors.hairline,
            outlineVariant = colors.hairline,
            error = colors.statusError
        )
    } else {
        lightColorScheme(
            primary = colors.accent,
            onPrimary = colors.onAccent,
            primaryContainer = colors.accent.copy(alpha = 0.14f),
            onPrimaryContainer = colors.accentOnSurface,
            secondary = colors.accentOnSurface,
            onSecondary = colors.onAccent,
            secondaryContainer = colors.elevatedSurface,
            onSecondaryContainer = colors.textPrimary,
            background = colors.canvas,
            onBackground = colors.textPrimary,
            surface = colors.contentSurface,
            onSurface = colors.textPrimary,
            surfaceVariant = colors.elevatedSurface,
            onSurfaceVariant = colors.textSecondary,
            outline = colors.hairline,
            outlineVariant = colors.hairline,
            error = colors.statusError
        )
    }

    MaterialTheme(colorScheme = m3Scheme) {
        CompositionLocalProvider(
            LocalStarXLiquidColors provides colors,
            LocalStarXLiquidEnvironment provides environment,
            content = content
        )
    }
}
