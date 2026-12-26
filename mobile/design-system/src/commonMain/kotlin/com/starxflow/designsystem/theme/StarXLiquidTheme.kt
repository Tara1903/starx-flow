package com.starxflow.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.resources.Res
import com.starxflow.designsystem.resources.geist_mono
import com.starxflow.designsystem.resources.geist_sans
import com.starxflow.designsystem.resources.space_grotesk
import com.starxflow.designsystem.tokens.StarXAccentPreset
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.designsystem.tokens.StarXDensity
import com.starxflow.designsystem.tokens.StarXDockEdge
import com.starxflow.designsystem.tokens.StarXHighContrastDarkColors
import com.starxflow.designsystem.tokens.StarXHighContrastLightColors
import com.starxflow.designsystem.tokens.StarXLightColors
import com.starxflow.designsystem.tokens.StarXMotionParams
import com.starxflow.designsystem.tokens.StarXOledColors
import com.starxflow.designsystem.tokens.StarXOpticalParams
import com.starxflow.designsystem.tokens.StarXOrbIdentity
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXSemanticColors
import com.starxflow.designsystem.tokens.StarXTypographyTracking
import com.starxflow.designsystem.tokens.StarXWallpaperStyle
import org.jetbrains.compose.resources.Font

/**
 * All 8 approved StarX Liquid vNext appearance modes.
 * Precedence: Accessibility (`highContrast`, `reducedTransparency`, `reducedMotion`)
 * -> Per-workspace override -> Global selection -> Scheduled / System resolution.
 */
enum class StarXLiquidThemeMode(val label: String) {
    LIGHT("Light"),
    DARK("Dark"),
    SYSTEM("System"),
    OLED("True OLED"),
    CUSTOM("Custom"),
    SCHEDULED("Scheduled"),
    PER_WORKSPACE("Workspace"),
    HIGH_CONTRAST("High Contrast")
}

@Immutable
data class StarXLiquidEnvironment(
    val qualityTier: StarXQualityTier = StarXQualityTier.HIGH,
    val reducedTransparency: Boolean = false,
    val reducedMotion: Boolean = false,
    val highContrast: Boolean = false,
    val accentPreset: StarXAccentPreset = StarXAccentPreset.EMERALD,
    val density: StarXDensity = StarXDensity.COMFORTABLE,
    val dockEdge: StarXDockEdge = StarXDockEdge.BOTTOM,
    val orbIdentity: StarXOrbIdentity = StarXOrbIdentity.ORB,
    val wallpaperStyle: StarXWallpaperStyle = StarXWallpaperStyle.AMBIENT_POOLS,
    val opticalParams: StarXOpticalParams = StarXOpticalParams(),
    val motionParams: StarXMotionParams = StarXMotionParams()
)

@Immutable
data class StarXFontFamilies(
    val ui: FontFamily = FontFamily.SansSerif,
    val display: FontFamily = FontFamily.SansSerif,
    val mono: FontFamily = FontFamily.Monospace
)

val LocalStarXLiquidColors = staticCompositionLocalOf<StarXSemanticColors> { StarXDarkColors }
val LocalStarXLiquidEnvironment = staticCompositionLocalOf { StarXLiquidEnvironment() }
val LocalStarXFonts = staticCompositionLocalOf { StarXFontFamilies() }

@Composable
private fun rememberStarXFontFamilies(): StarXFontFamilies {
    val geistRegular = Font(Res.font.geist_sans, FontWeight.Normal)
    val geistMedium = Font(Res.font.geist_sans, FontWeight.Medium)
    val geistSemi = Font(Res.font.geist_sans, FontWeight.SemiBold)
    val geistBold = Font(Res.font.geist_sans, FontWeight.Bold)

    val spaceMedium = Font(Res.font.space_grotesk, FontWeight.Medium)
    val spaceSemi = Font(Res.font.space_grotesk, FontWeight.SemiBold)
    val spaceBold = Font(Res.font.space_grotesk, FontWeight.Bold)

    val monoRegular = Font(Res.font.geist_mono, FontWeight.Normal)
    val monoMedium = Font(Res.font.geist_mono, FontWeight.Medium)

    return remember(geistRegular, spaceMedium, monoRegular) {
        StarXFontFamilies(
            ui = FontFamily(geistRegular, geistMedium, geistSemi, geistBold),
            display = FontFamily(spaceMedium, spaceSemi, spaceBold),
            mono = FontFamily(monoRegular, monoMedium)
        )
    }
}

private fun buildTypography(fonts: StarXFontFamilies): Typography = Typography(
    displayLarge = TextStyle(
        fontFamily = fonts.display,
        fontSize = 42.sp,
        lineHeight = 46.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = (42f * StarXTypographyTracking.displayEm).sp
    ),
    displaySmall = TextStyle(
        fontFamily = fonts.display,
        fontSize = 30.sp,
        lineHeight = 34.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = (30f * StarXTypographyTracking.displayEm).sp
    ),
    headlineLarge = TextStyle(
        fontFamily = fonts.display,
        fontSize = 34.sp,
        lineHeight = 39.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (34f * StarXTypographyTracking.pageEm).sp
    ),
    headlineSmall = TextStyle(
        fontFamily = fonts.display,
        fontSize = 24.sp,
        lineHeight = 29.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (24f * StarXTypographyTracking.pageEm).sp
    ),
    titleLarge = TextStyle(
        fontFamily = fonts.ui,
        fontSize = 20.sp,
        lineHeight = 25.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = 0.sp
    ),
    titleMedium = TextStyle(
        fontFamily = fonts.ui,
        fontSize = 15.sp,
        lineHeight = 21.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = 0.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = fonts.ui,
        fontSize = 15.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.Normal,
        letterSpacing = 0.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = fonts.ui,
        fontSize = 13.5.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.Normal,
        letterSpacing = 0.sp
    ),
    labelLarge = TextStyle(
        fontFamily = fonts.ui,
        fontSize = 14.sp,
        lineHeight = 18.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.sp
    ),
    labelMedium = TextStyle(
        fontFamily = fonts.ui,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.sp
    ),
    labelSmall = TextStyle(
        fontFamily = fonts.ui,
        fontSize = 11.sp,
        lineHeight = 15.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.sp
    )
)

/**
 * Deterministic StarX Liquid vNext Theme provider.
 * Overrides ALL Material 3 `surfaceContainer*` slots so ZERO default Material lavender leaks into chrome.
 */
@Composable
fun StarXLiquidTheme(
    themeMode: StarXLiquidThemeMode = StarXLiquidThemeMode.SYSTEM,
    environment: StarXLiquidEnvironment = StarXLiquidEnvironment(),
    isNightSchedule: Boolean = true,
    workspaceOverrideDark: Boolean? = null,
    content: @Composable () -> Unit
) {
    val systemDark = isSystemInDarkTheme()
    val forceHC = environment.highContrast || themeMode == StarXLiquidThemeMode.HIGH_CONTRAST
    val baseColors = when {
        forceHC -> if (systemDark || themeMode == StarXLiquidThemeMode.DARK || themeMode == StarXLiquidThemeMode.OLED) StarXHighContrastDarkColors else StarXHighContrastLightColors
        themeMode == StarXLiquidThemeMode.OLED -> StarXOledColors
        themeMode == StarXLiquidThemeMode.LIGHT -> StarXLightColors
        themeMode == StarXLiquidThemeMode.DARK -> StarXDarkColors
        themeMode == StarXLiquidThemeMode.SCHEDULED -> if (isNightSchedule) StarXDarkColors else StarXLightColors
        themeMode == StarXLiquidThemeMode.PER_WORKSPACE -> if (workspaceOverrideDark ?: systemDark) StarXDarkColors else StarXLightColors
        themeMode == StarXLiquidThemeMode.CUSTOM -> StarXDarkColors
        else -> if (systemDark) StarXDarkColors else StarXLightColors
    }
    val colors = if (forceHC) baseColors else baseColors.withAccent(environment.accentPreset)
    val effectiveEnv = if (forceHC) environment.copy(highContrast = true, reducedTransparency = true) else environment
    val fonts = rememberStarXFontFamilies()
    val typography = remember(fonts) { buildTypography(fonts) }

    val m3Scheme = if (colors.isDark) {
        darkColorScheme(
            primary = colors.accent,
            onPrimary = colors.onAccent,
            primaryContainer = colors.accent.copy(alpha = 0.20f),
            onPrimaryContainer = colors.accentOnSurface,
            secondary = colors.textSecondary,
            onSecondary = colors.canvas,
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
            surfaceContainerHigh = colors.hoverSurface,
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
            secondary = colors.textSecondary,
            onSecondary = colors.contentSurface,
            secondaryContainer = colors.elevatedSurface,
            onSecondaryContainer = colors.textPrimary,
            background = colors.canvas,
            onBackground = colors.textPrimary,
            surface = colors.contentSurface,
            onSurface = colors.textPrimary,
            surfaceVariant = colors.elevatedSurface,
            onSurfaceVariant = colors.textSecondary,
            surfaceContainerLowest = colors.elevatedSurface,
            surfaceContainerLow = colors.contentSurface,
            surfaceContainer = colors.elevatedSurface,
            surfaceContainerHigh = colors.hoverSurface,
            surfaceContainerHighest = colors.hairline,
            outline = colors.hairline,
            outlineVariant = colors.hairline,
            error = colors.statusError
        )
    }

    MaterialTheme(colorScheme = m3Scheme, typography = typography) {
        CompositionLocalProvider(
            LocalStarXLiquidColors provides colors,
            LocalStarXLiquidEnvironment provides effectiveEnv,
            LocalStarXFonts provides fonts,
            content = content
        )
    }
}
