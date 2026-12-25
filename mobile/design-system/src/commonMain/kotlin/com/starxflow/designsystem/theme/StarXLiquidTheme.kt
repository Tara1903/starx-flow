package com.starxflow.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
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

private val StarXTypography = Typography(
    headlineSmall = TextStyle(fontFamily = FontFamily.SansSerif, fontSize = 24.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.3).sp),
    titleMedium = TextStyle(fontFamily = FontFamily.SansSerif, fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
    bodyMedium = TextStyle(fontFamily = FontFamily.SansSerif, fontSize = 13.sp, fontWeight = FontWeight.Normal),
    labelMedium = TextStyle(fontFamily = FontFamily.SansSerif, fontSize = 12.sp, fontWeight = FontWeight.Medium),
    labelSmall = TextStyle(fontFamily = FontFamily.SansSerif, fontSize = 11.sp, fontWeight = FontWeight.Medium)
)

/**
 * Overrides ALL Material 3 surface container slots (including `surfaceContainerHighest`,
 * which powers unchecked Switch tracks!) so ZERO Material lavender/purple ever leaks anywhere.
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
            primaryContainer = colors.accent.copy(alpha = 0.22f),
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
            surfaceContainerLowest = colors.canvas,
            surfaceContainerLow = colors.contentSurface,
            surfaceContainer = colors.elevatedSurface,
            surfaceContainerHigh = colors.elevatedSurface,
            surfaceContainerHighest = colors.hairline,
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
            surfaceContainerLowest = colors.contentSurface,
            surfaceContainerLow = colors.canvas,
            surfaceContainer = colors.elevatedSurface,
            surfaceContainerHigh = colors.elevatedSurface,
            surfaceContainerHighest = colors.hairline,
            outline = colors.hairline,
            outlineVariant = colors.hairline,
            error = colors.statusError
        )
    }

    MaterialTheme(colorScheme = m3Scheme, typography = StarXTypography) {
        CompositionLocalProvider(
            LocalStarXLiquidColors provides colors,
            LocalStarXLiquidEnvironment provides environment,
            content = content
        )
    }
}
