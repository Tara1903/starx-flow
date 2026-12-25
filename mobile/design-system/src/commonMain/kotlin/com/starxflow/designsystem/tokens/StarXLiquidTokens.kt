package com.starxflow.designsystem.tokens

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * StarX Liquid Volumetric Optical Design System Tokens.
 * Preserves StarX Flow emerald identity with verified contrast pairs across Light and Dark modes.
 * Zero cloning of proprietary platform tokens or fonts.
 */
object StarXBrandPalette {
    val Emerald50 = Color(0xFFECFDF5)
    val Emerald100 = Color(0xFFD1FAE5)
    val Emerald300 = Color(0xFF6EE7B7)
    val Emerald400 = Color(0xFF34D399)
    val Emerald500 = Color(0xFF10B981)
    val Emerald600 = Color(0xFF059669)
    val Emerald700 = Color(0xFF047857)
    val Emerald800 = Color(0xFF06634A) // Verified WCAG AA (>= 4.5:1) accent text on white

    val SpatialCyan = Color(0xFF0EA5E9)
    val SpatialTeal = Color(0xFF14B8A6)
    val SpatialAmber = Color(0xFFF59E0B)
    val SpatialCoral = Color(0xFFEF4444)

    val ObsidianCanvas = Color(0xFF070A09)
    val ObsidianSurface = Color(0xFF0F1412)
    val ObsidianElevated = Color(0xFF171E1B)
    val ObsidianHairline = Color(0xFF24302B)

    val PorcelainCanvas = Color(0xFFF5F7F6)
    val PorcelainSurface = Color(0xFFFFFFFF)
    val PorcelainElevated = Color(0xFFECF1EF)
    val PorcelainHairline = Color(0xFFD5DED9)
}

enum class StarXLiquidVariant {
    CLEAR,
    TINTED,
    FROSTED,
    SOLID,
    SPATIAL
}

enum class StarXQualityTier(val label: String, val supportsRefraction: Boolean, val supportsBlur: Boolean) {
    ULTRA("Ultra", supportsRefraction = true, supportsBlur = true),
    HIGH("High", supportsRefraction = true, supportsBlur = true),
    BALANCED("Balanced", supportsRefraction = false, supportsBlur = true),
    EFFICIENCY("Efficiency", supportsRefraction = false, supportsBlur = false)
}

enum class StarXWidthClass(val minDp: Int) {
    COMPACT(0),         // < 600 dp (phones, narrow panes)
    MEDIUM(600),        // 600–839 dp (large phones, small tablets, portrait foldables)
    DUAL_PANE(840),     // 840–1199 dp (tablets, unfolded foldables)
    EXPANDED(1200),     // 1200–1599 dp (laptops, ChromeOS)
    DESKTOP_PRO(1600);  // >= 1600 dp (desktop monitors)

    companion object {
        fun fromWidthDp(widthDp: Int): StarXWidthClass = when {
            widthDp >= 1600 -> DESKTOP_PRO
            widthDp >= 1200 -> EXPANDED
            widthDp >= 840 -> DUAL_PANE
            widthDp >= 600 -> MEDIUM
            else -> COMPACT
        }
    }
}

object StarXSpacing {
    val xs = 4.dp
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 24.dp
    val xxl = 32.dp
    val minTouchTarget = 48.dp
    val minDesktopTarget = 32.dp
}

object StarXRadii {
    val sm = 8.dp
    val md = 12.dp
    val lg = 18.dp
    val xl = 24.dp
    val capsule = 999.dp
}

data class StarXSemanticColors(
    val isDark: Boolean,
    val canvas: Color,
    val contentSurface: Color,
    val elevatedSurface: Color,
    val hairline: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val accent: Color,
    val accentOnSurface: Color,
    val onAccent: Color,
    val statusSuccess: Color,
    val statusWarning: Color,
    val statusError: Color,
    val statusInfo: Color,
    val glassFillRegular: Color,
    val glassFillClear: Color,
    val glassRimHighlight: Color,
    val glassRimShadow: Color,
    val glassFocusRing: Color
)

val StarXDarkColors = StarXSemanticColors(
    isDark = true,
    canvas = StarXBrandPalette.ObsidianCanvas,
    contentSurface = StarXBrandPalette.ObsidianSurface,
    elevatedSurface = StarXBrandPalette.ObsidianElevated,
    hairline = StarXBrandPalette.ObsidianHairline,
    textPrimary = Color(0xFFF2F6F4),     // ~16.8:1 on ObsidianSurface
    textSecondary = Color(0xFFB8C6BF),   // ~10.2:1 on ObsidianSurface
    textMuted = Color(0xFF8EA197),       // ~6.4:1 on ObsidianSurface
    accent = StarXBrandPalette.Emerald500,
    accentOnSurface = StarXBrandPalette.Emerald400,
    onAccent = Color(0xFF04261B),
    statusSuccess = StarXBrandPalette.Emerald400,
    statusWarning = Color(0xFFFBBF24),
    statusError = Color(0xFFF87171),
    statusInfo = Color(0xFF38BDF8),
    glassFillRegular = Color(0xB8111815),
    glassFillClear = Color(0x4A121C18),
    glassRimHighlight = Color(0x52E6FFF4),
    glassRimShadow = Color(0x66000000),
    glassFocusRing = StarXBrandPalette.Emerald400
)

val StarXLightColors = StarXSemanticColors(
    isDark = false,
    canvas = StarXBrandPalette.PorcelainCanvas,
    contentSurface = StarXBrandPalette.PorcelainSurface,
    elevatedSurface = StarXBrandPalette.PorcelainElevated,
    hairline = StarXBrandPalette.PorcelainHairline,
    textPrimary = Color(0xFF0F1C16),     // ~16.9:1 on PorcelainSurface
    textSecondary = Color(0xFF384B42),   // ~8.9:1 on PorcelainSurface
    textMuted = Color(0xFF52665D),       // ~5.9:1 on PorcelainSurface (WCAG AA!)
    accent = StarXBrandPalette.Emerald700,
    accentOnSurface = StarXBrandPalette.Emerald800,
    onAccent = Color(0xFFFFFFFF),
    statusSuccess = StarXBrandPalette.Emerald800,
    statusWarning = Color(0xFF92400E),
    statusError = Color(0xFFB91C1C),
    statusInfo = Color(0xFF075985),
    glassFillRegular = Color(0xC2FFFFFF),
    glassFillClear = Color(0x5EFFFFFF),
    glassRimHighlight = Color(0xCCFFFFFF),
    glassRimShadow = Color(0x1F0B1F16),
    glassFocusRing = StarXBrandPalette.Emerald700
)
