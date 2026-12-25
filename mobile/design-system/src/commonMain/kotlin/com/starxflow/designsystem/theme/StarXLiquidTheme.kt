package com.starxflow.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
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
    CompositionLocalProvider(
        LocalStarXLiquidColors provides colors,
        LocalStarXLiquidEnvironment provides environment,
        content = content
    )
}
