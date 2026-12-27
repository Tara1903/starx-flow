package com.starxflow.designsystem.tokens

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * StarX Liquid vNext — Semantic Design Token Baseline (2026-12-26).
 *
 * Implements owner-approved Stage E decisions:
 * - D-L05: High-energy adaptive CTA tokens (`#4ADEA5` / `#04110B` dark & OLED; `#067659` / `#FFFFFF` light).
 * - D-L07: Calm neutral graphite/obsidian/frost surfaces (no green wash, no unmotivated default violet);
 *   Violet (`#A78BFA`) and Sky (`#38BDF8`) remain available as opt-in personalization accents.
 * - D-L08: Relaxed editorial display tracking (`-0.025em..-0.032em` display; `-0.02em` `tnum` KPI; `0em` body).
 *
 * Zero hardcoded hex literals should live in feature screens (`app-ui`, `wearApp`, `tvApp`).
 */
object StarXBrandPalette {
    // Primary Brand & Adaptive Personalization Seeds
    val Emerald = Color(0xFF10B981)
    val EmeraldBright = Color(0xFF4ADEA5)
    val EmeraldDeep = Color(0xFF067659)
    val EmeraldDarkInk = Color(0xFF04110B)
    val Emerald50 = Color(0xFFECFDF5)
    val Emerald100 = Color(0xFFD1FAE5)
    val Emerald300 = Color(0xFF6EE7B7)
    val Emerald400 = Color(0xFF34D399)
    val Emerald500 = Color(0xFF10B981)
    val Emerald600 = Color(0xFF059669)
    val Emerald700 = Color(0xFF047857)
    val Emerald800 = Color(0xFF06634A)

    val Frost = Color(0xFFF7F8FA)
    val Obsidian = Color(0xFF09090B)
    val Sky = Color(0xFF38BDF8)
    val SkyDeep = Color(0xFF0369A1)
    val Violet = Color(0xFFA78BFA)      // Retained for opt-in custom themes / contextual accents (D-L07)
    val VioletDeep = Color(0xFF6D28D9)
    val SlateAccent = Color(0xFF94A3B8)
    val SlateDeep = Color(0xFF334155)
    val Ocean = Color(0xFF2DD4BF)
    val OceanDeep = Color(0xFF0F766E)

    val SpatialCyan = Color(0xFF0EA5E9)
    val SpatialTeal = Color(0xFF14B8A6)
    val SpatialAmber = Color(0xFFF59E0B)
    val SpatialCoral = Color(0xFFEF4444)

    // Neutral Obsidian / Graphite Dark Base (zero emerald cast)
    val DarkCanvas = Color(0xFF0A0D12)
    val DarkSurface = Color(0xFF131821)
    val DarkSurfaceRaised = Color(0xFF1B212C)
    val DarkSurfaceHover = Color(0xFF232A37)
    val DarkSeparator = Color(0xFF2E3746)

    // Cool Glacial Porcelain Frost Light Base (spatial atmospheric depth, NOT flat white!)
    val LightCanvas = Color(0xFFE4ECF4)
    val LightSurface = Color(0xFFF6F9FC)
    val LightSurfaceRaised = Color(0xFFFFFFFF)
    val LightSurfaceHover = Color(0xFFDCE6F0)
    val LightSeparator = Color(0xFFC2CEDC)

    // True OLED
    val OledCanvas = Color(0xFF000000)
    val OledSurface = Color(0xFF0D1016)
    val OledSurfaceRaised = Color(0xFF141922)

    // Backward-compatible aliases kept for legacy references
    val ObsidianCanvas = DarkCanvas
    val ObsidianSurface = DarkSurface
    val ObsidianElevated = DarkSurfaceRaised
    val ObsidianHairline = DarkSeparator
    val PorcelainCanvas = LightCanvas
    val PorcelainSurface = LightSurface
    val PorcelainElevated = LightSurfaceRaised
    val PorcelainHairline = LightSeparator
}

enum class StarXAccentPreset(val label: String, val darkAccent: Color, val darkOnAccent: Color, val lightAccent: Color, val lightOnAccent: Color) {
    EMERALD("Emerald", Color(0xFF4ADEA5), Color(0xFF04110B), Color(0xFF067659), Color(0xFFFFFFFF)),
    OCEAN("Ocean", Color(0xFF5EEAD4), Color(0xFF041614), Color(0xFF0F766E), Color(0xFFFFFFFF)),
    SKY("Sky", Color(0xFF7DD3FC), Color(0xFF04141F), Color(0xFF0369A1), Color(0xFFFFFFFF)),
    VIOLET("Violet", Color(0xFFC4B5FD), Color(0xFF140B29), Color(0xFF6D28D9), Color(0xFFFFFFFF)),
    TITANIUM("Titanium", Color(0xFFCBD5E1), Color(0xFF0A0F17), Color(0xFF334155), Color(0xFFFFFFFF))
}

enum class StarXDensity(val label: String, val scale: Float) {
    COMPACT("Compact", 0.88f),
    COMFORTABLE("Comfortable", 1.0f),
    SPACIOUS("Spacious", 1.14f)
}

enum class StarXDockEdge(val label: String) {
    BOTTOM("Bottom"),
    LEFT("Left"),
    RIGHT("Right"),
    AUTO_HIDE("Auto-hide")
}

enum class StarXOrbIdentity(val label: String) {
    ORB("Orb"),
    NEURAL("Neural"),
    FIELD("Energy Field"),
    SYMBOL("Symbol"),
    AGENT("Agent Emblem")
}

/**
 * 10 strictly observable StarX Intelligence states (never invented private chain-of-thought!).
 */
enum class StarXIntelligenceState(val label: String) {
    IDLE("Idle"),
    LISTENING("Listening"),
    PROCESSING("Processing"),
    EXECUTING("Executing"),
    COLLABORATING("Collaborating"),
    AWAITING_APPROVAL("Awaiting approval"),
    COMPLETED("Completed"),
    INTERRUPTED("Interrupted"),
    ERROR("Error"),
    SPEAKING("Speaking")
}

enum class StarXWallpaperStyle(val label: String) {
    CALM_NEUTRAL("Calm Neutral"),
    AMBIENT_POOLS("Ambient Pools"),
    AURORA_MIST("Glacial Horizon"),
    ARCHITECTURAL_GRID("Fine Grid")
}

/**
 * Six vNext materials (preserves legacy `TINTED` and `SPATIAL` entries cleanly for Design Lab compatibility).
 */
enum class StarXLiquidVariant {
    SOLID,
    SOFT,
    FROSTED,
    CLEAR,
    SCULPTED,
    ACCESSIBLE,
    // Legacy aliases mapped gracefully in shader & fallback
    TINTED,
    SPATIAL
}

enum class StarXQualityTier(val label: String, val supportsRefraction: Boolean, val supportsBlur: Boolean) {
    ULTRA("Ultra", supportsRefraction = true, supportsBlur = true),
    HIGH("High", supportsRefraction = true, supportsBlur = true),
    BALANCED("Balanced", supportsRefraction = false, supportsBlur = true),
    EFFICIENCY("Economy", supportsRefraction = false, supportsBlur = false),
    CUSTOM("Custom", supportsRefraction = true, supportsBlur = true)
}

enum class StarXWidthClass(val minDp: Int) {
    ULTRA_COMPACT(0),   // < 360 dp (Watch / ultra-narrow)
    COMPACT(360),       // 360–599 dp (phones)
    MEDIUM(600),        // 600–839 dp (foldables / small tablets)
    DUAL_PANE(840),     // 840–1199 dp (tablets / unfolded foldables)
    EXPANDED(1200),     // 1200–1599 dp (laptops / Chromebooks)
    DESKTOP_PRO(1600);  // >= 1600 dp (large monitors)

    companion object {
        fun fromWidthDp(widthDp: Int): StarXWidthClass = when {
            widthDp >= 1600 -> DESKTOP_PRO
            widthDp >= 1200 -> EXPANDED
            widthDp >= 840 -> DUAL_PANE
            widthDp >= 600 -> MEDIUM
            widthDp >= 360 -> COMPACT
            else -> ULTRA_COMPACT
        }
    }
}

/**
 * Normalized owner optical preferences (`100 / 57 / 70 / 35`).
 * Perceptual tuning targets — NOT literal Snell's-law physics coefficients.
 */
data class StarXOpticalParams(
    val transmission: Float = 1.00f,
    val thickness: Float = 0.57f,
    val refraction: Float = 0.70f,
    val reflection: Float = 0.35f,
    val intensity: Float = 1.00f,
    val parallaxEnabled: Boolean = true,
    val maxConcurrentFocalLayers: Int = 2
)

/**
 * Normalized owner motion preferences (`65 / 25 / 75 / 85`).
 */
data class StarXMotionParams(
    val speed: Float = 0.65f,
    val elasticity: Float = 0.25f,
    val spatialDepth: Float = 0.75f,
    val liquidMorph: Float = 0.85f,
    val intensity: Float = 1.00f
)

object StarXSpacing {
    val xs = 4.dp
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 24.dp
    val xxl = 32.dp
    val xxxl = 48.dp
    val compactGutter = 16.dp
    val largeGutter = 32.dp
    val tvGutter = 56.dp
    val watchGutter = 8.dp
    val minTouchTarget = 48.dp
    val minDesktopTarget = 34.dp
    val dockHeight = 60.dp
    val desktopDockMargin = 16.dp
    val desktopDockClearance = 96.dp
    val compactDockClearance = 92.dp
    val windowRevealArea = 10.dp
    val desktopToolbarHeight = 48.dp
    val commandMaxWidth = 640.dp
    val authMaxWidth = 460.dp
}

object StarXRadii {
    val sm = 10.dp
    val md = 14.dp
    val lg = 18.dp
    val xl = 24.dp
    val glass = 26.dp
    val dock = 30.dp
    val capsule = 999.dp
}

object StarXTypographyTracking {
    // Relaxed editorial tracking per D-L08 (no crushed -0.065em!)
    const val displayEm = -0.028f
    const val pageEm = -0.024f
    const val kpiEm = -0.020f
    const val bodyEm = 0.0f
}

data class StarXSemanticColors(
    val isDark: Boolean,
    val isOled: Boolean = false,
    val isHighContrast: Boolean = false,
    val canvas: Color,
    val contentSurface: Color,
    val elevatedSurface: Color,
    val hoverSurface: Color = elevatedSurface,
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
    val onWarning: Color = Color(0xFF1F1300),
    val neutralAvatarFill: Color = if (isDark) Color(0xFF28313E) else Color(0xFFE2E8F0),
    val glassFillRegular: Color,
    val glassFillClear: Color,
    val glassRimHighlight: Color,
    val glassRimShadow: Color,
    val glassFocusRing: Color,
    val softSurfaceFill: Color = contentSurface.copy(alpha = if (isDark) 0.78f else 0.84f),
    val accentSecondary: Color = StarXBrandPalette.Sky,
    val accentTertiary: Color = StarXBrandPalette.Violet
) {
    fun withAccent(preset: StarXAccentPreset): StarXSemanticColors {
        if (isHighContrast) return this // Preserve strict HC contrast pairs!
        return if (isDark) {
            copy(
                accent = preset.darkAccent,
                accentOnSurface = preset.darkAccent,
                onAccent = preset.darkOnAccent,
                glassFocusRing = preset.darkAccent
            )
        } else {
            copy(
                accent = preset.lightAccent,
                accentOnSurface = preset.lightAccent,
                onAccent = preset.lightOnAccent,
                glassFocusRing = preset.lightAccent
            )
        }
    }
}

val StarXDarkColors = StarXSemanticColors(
    isDark = true,
    canvas = StarXBrandPalette.DarkCanvas,
    contentSurface = StarXBrandPalette.DarkSurface,
    elevatedSurface = StarXBrandPalette.DarkSurfaceRaised,
    hoverSurface = StarXBrandPalette.DarkSurfaceHover,
    hairline = StarXBrandPalette.DarkSeparator,
    textPrimary = Color(0xFFF4F7FA),
    textSecondary = Color(0xFFB4BECC),
    textMuted = Color(0xFF95A1B2),       // 6.53:1 on #171C24
    accent = Color(0xFF4ADEA5),          // D-L05 high-energy dark CTA fill
    accentOnSurface = Color(0xFF4ADEA5), // 10.0:1 on #171C24
    onAccent = Color(0xFF04110B),        // >9:1 on #4ADEA5
    statusSuccess = Color(0xFF4ADEA5),
    statusWarning = Color(0xFFF4C064),
    statusError = Color(0xFFFF8792),
    statusInfo = Color(0xFF8BC9F7),
    glassFillRegular = Color(0xB8141922),
    glassFillClear = Color(0x47171C24),
    glassRimHighlight = Color(0x42F4F7FA), // Neutral soft quartz highlight (no neon green!)
    glassRimShadow = Color(0x66000000),
    glassFocusRing = Color(0xFF75F1CB),
    softSurfaceFill = Color(0xCC171C24)
)

val StarXLightColors = StarXSemanticColors(
    isDark = false,
    canvas = StarXBrandPalette.LightCanvas,
    contentSurface = StarXBrandPalette.LightSurface,
    elevatedSurface = StarXBrandPalette.LightSurfaceRaised,
    hoverSurface = StarXBrandPalette.LightSurfaceHover,
    hairline = StarXBrandPalette.LightSeparator,
    textPrimary = Color(0xFF14212D),
    textSecondary = Color(0xFF3A4B5A),
    textMuted = Color(0xFF516474),       // 5.86:1 on #F8FAFC
    accent = Color(0xFF067659),          // D-L05 crisp light CTA fill
    accentOnSurface = Color(0xFF067659), // 5.38:1 on #F8FAFC
    onAccent = Color(0xFFFFFFFF),        // 5.61:1 on #067659
    statusSuccess = Color(0xFF096B4E),
    statusWarning = Color(0xFF92400E),
    statusError = Color(0xFFAB273D),
    statusInfo = Color(0xFF155B91),
    onWarning = Color(0xFFFFFFFF),
    glassFillRegular = Color(0xCCF8FAFC),
    glassFillClear = Color(0x66FFFFFF),
    glassRimHighlight = Color(0xCCFFFFFF),
    glassRimShadow = Color(0x1614212D),
    glassFocusRing = Color(0xFF056646),
    softSurfaceFill = Color(0xDCF8FAFC)
)

val StarXOledColors = StarXDarkColors.copy(
    isOled = true,
    canvas = StarXBrandPalette.OledCanvas,
    contentSurface = StarXBrandPalette.OledSurface,
    elevatedSurface = StarXBrandPalette.OledSurfaceRaised,
    hoverSurface = Color(0xFF202630),
    textPrimary = Color(0xFFF7F9FA),
    glassFillRegular = Color(0xC2090C12),
    glassFillClear = Color(0x400D1016),
    softSurfaceFill = Color(0xD60D1016)
)

val StarXHighContrastDarkColors = StarXSemanticColors(
    isDark = true,
    isOled = true,
    isHighContrast = true,
    canvas = Color(0xFF000000),
    contentSurface = Color(0xFF090909),
    elevatedSurface = Color(0xFF171717),
    hoverSurface = Color(0xFF262626),
    hairline = Color(0xFFB0B0B0),
    textPrimary = Color(0xFFFFFFFF),
    textSecondary = Color(0xFFE7E7E7),
    textMuted = Color(0xFFCACACA),
    accent = Color(0xFF72FFD3),
    accentOnSurface = Color(0xFF72FFD3),
    onAccent = Color(0xFF000000),
    statusSuccess = Color(0xFF72FFD3),
    statusWarning = Color(0xFFFFE28B),
    statusError = Color(0xFFFF9DA8),
    statusInfo = Color(0xFFA4D8FF),
    glassFillRegular = Color(0xFF0E0E0E),
    glassFillClear = Color(0xFF141414),
    glassRimHighlight = Color(0xFFFFFFFF),
    glassRimShadow = Color(0xFF000000),
    glassFocusRing = Color(0xFFFFFFFF),
    softSurfaceFill = Color(0xFF0E0E0E)
)

val StarXHighContrastLightColors = StarXSemanticColors(
    isDark = false,
    isHighContrast = true,
    canvas = Color(0xFFFFFFFF),
    contentSurface = Color(0xFFFFFFFF),
    elevatedSurface = Color(0xFFF4F4F4),
    hoverSurface = Color(0xFFE9E9E9),
    hairline = Color(0xFF585858),
    textPrimary = Color(0xFF000000),
    textSecondary = Color(0xFF111111),
    textMuted = Color(0xFF333333),
    accent = Color(0xFF00553A),
    accentOnSurface = Color(0xFF00553A),
    onAccent = Color(0xFFFFFFFF),
    statusSuccess = Color(0xFF00553A),
    statusWarning = Color(0xFF713600),
    statusError = Color(0xFF8B0027),
    statusInfo = Color(0xFF003B7C),
    glassFillRegular = Color(0xFFFFFFFF),
    glassFillClear = Color(0xFFF4F4F4),
    glassRimHighlight = Color(0xFF000000),
    glassRimShadow = Color(0xFF000000),
    glassFocusRing = Color(0xFF000000),
    softSurfaceFill = Color(0xFFFFFFFF)
)

fun Dp.scaled(density: StarXDensity): Dp = (this.value * density.scale).dp
