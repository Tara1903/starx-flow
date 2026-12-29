package com.starxflow.designsystem.tokens

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * StarX Liquid V3 — Approved Semantic Design Token Baseline (2026-12-27).
 *
 * Implements owner-approved V3 decisions (`D-V3-01`..`D-V3-12`):
 * - Neutral Obsidian Dark (`#08090C`/`#0F1116`/`#151820`/`#1C202A`, muted `#8490A2`).
 * - Cool neutral Porcelain Light (`#F1F2F5`/`#FFFFFF`/`#F7F8FA`/`#ECEFF4`, muted `#5B6575`) — zero cyan/green wash!
 * - High-contrast destructive action token pair (`statusErrorButton` / `onError`: `#DC2626`/`#B91C1C` on `#FFFFFF`).
 * - `AMBER` personal accent preset added (preserving `VIOLET` for compatibility/tests).
 * - `PRISM` flagship AI core identity added as default.
 * - Owner optical defaults preserved: `Frosted`, `100%` transparency, `57%` thickness, `70%` refraction, `35%` reflection.
 */
object StarXBrandPalette {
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
    val Obsidian = Color(0xFF08090C)
    val Sky = Color(0xFF38BDF8)
    val SkyDeep = Color(0xFF0369A1)
    val Violet = Color(0xFFA78BFA)
    val VioletDeep = Color(0xFF6D28D9)
    val Amber = Color(0xFFF59E0B)
    val AmberDeep = Color(0xFFB45309)
    val SlateAccent = Color(0xFF94A3B8)
    val SlateDeep = Color(0xFF334155)
    val Ocean = Color(0xFF22D3EE)
    val OceanDeep = Color(0xFF0E7490)

    val SpatialCyan = Color(0xFF0EA5E9)
    val SpatialTeal = Color(0xFF14B8A6)
    val SpatialAmber = Color(0xFFF59E0B)
    val SpatialCoral = Color(0xFFEF4444)

    // V3 Neutral Obsidian Dark Base (zero emerald wash)
    val DarkCanvas = Color(0xFF08090C)
    val DarkSurface = Color(0xFF0F1116)
    val DarkSurfaceRaised = Color(0xFF151820)
    val DarkSurfaceHover = Color(0xFF1C202A)
    val DarkSeparator = Color(0xFF272C37)

    // V3 Cool Neutral Porcelain Light Base (zero cyan-green wash!)
    val LightCanvas = Color(0xFFF1F2F5)
    val LightSurface = Color(0xFFFFFFFF)
    val LightSurfaceRaised = Color(0xFFF7F8FA)
    val LightSurfaceHover = Color(0xFFECEFF4)
    val LightSeparator = Color(0xFFD2D7E0)

    // True OLED
    val OledCanvas = Color(0xFF000000)
    val OledSurface = Color(0xFF090A0D)
    val OledSurfaceRaised = Color(0xFF0F1116)

    // Backward-compatible aliases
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
    OCEAN("Ocean", Color(0xFF22D3EE), Color(0xFF04161A), Color(0xFF0E7490), Color(0xFFFFFFFF)),
    SKY("Sky", Color(0xFF38BDF8), Color(0xFF04141F), Color(0xFF0369A1), Color(0xFFFFFFFF)),
    AMBER("Amber", Color(0xFFF59E0B), Color(0xFF180E00), Color(0xFFB45309), Color(0xFFFFFFFF)),
    TITANIUM("Titanium", Color(0xFFCBD5E1), Color(0xFF0A0F17), Color(0xFF334155), Color(0xFFFFFFFF)),
    VIOLET("Violet", Color(0xFFC4B5FD), Color(0xFF140B29), Color(0xFF6D28D9), Color(0xFFFFFFFF))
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
    PRISM("Prism"),
    ORB("Orb"),
    NEURAL("Neural"),
    FIELD("Energy Field"),
    SYMBOL("Symbol"),
    AGENT("Agent Emblem")
}

/**
 * Observable StarX Intelligence states (never invented private chain-of-thought!).
 * `coreV31States` defines the exact 11 canonical V3.1 states with distinct static silhouettes.
 */
enum class StarXIntelligenceState(val label: String) {
    IDLE("Idle"),
    LISTENING("Listening"),
    PROCESSING("Processing"),
    RETRIEVING_KNOWLEDGE("Retrieving knowledge"),
    EXECUTING_TOOL("Executing a tool"),
    EXECUTING("Executing"),
    COLLABORATING("Collaborating"),
    AWAITING_APPROVAL("Waiting for approval"),
    COMPLETED("Completed"),
    PAUSED("Paused"),
    INTERRUPTED("Interrupted"),
    ERROR("Error"),
    OFFLINE("Offline"),
    SPEAKING("Speaking");

    companion object {
        val coreV31States: List<StarXIntelligenceState> = listOf(
            IDLE,
            LISTENING,
            PROCESSING,
            RETRIEVING_KNOWLEDGE,
            EXECUTING_TOOL,
            AWAITING_APPROVAL,
            COLLABORATING,
            COMPLETED,
            PAUSED,
            ERROR,
            OFFLINE
        )
    }
}

enum class StarXWallpaperStyle(val label: String) {
    CALM_NEUTRAL("Calm Neutral"),
    AMBIENT_POOLS("Ambient Studio"),
    AURORA_MIST("Horizon Mist"),
    ARCHITECTURAL_GRID("Fine Grid")
}

/**
 * V3 materials + legacy aliases mapped gracefully in shader & fallback.
 */
enum class StarXLiquidVariant {
    SOLID,
    SOFT,
    FROSTED,
    CLEAR,
    SCULPTED,
    ACCESSIBLE,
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
    ULTRA_COMPACT(0),
    COMPACT(360),
    MEDIUM(600),
    DUAL_PANE(840),
    EXPANDED(1200),
    DESKTOP_PRO(1600);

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
 * Normalized owner V3 optical preferences (`100 / 57 / 70 / 35` + droplet merge/deform).
 */
data class StarXOpticalParams(
    val transmission: Float = 1.00f,
    val thickness: Float = 0.57f,
    val refraction: Float = 0.70f,
    val reflection: Float = 0.35f,
    val mergeProgress: Float = 0.22f,
    val deformStrength: Float = 0.75f,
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
    val dockHeight = 56.dp
    val desktopDockMargin = 14.dp
    val desktopDockClearance = 86.dp
    val compactDockClearance = 92.dp
    val windowRevealArea = 10.dp
    val desktopToolbarHeight = 46.dp
    val commandMaxWidth = 640.dp
    val authMaxWidth = 460.dp
}

object StarXRadii {
    val sm = 10.dp
    val md = 14.dp
    val lg = 18.dp
    val xl = 22.dp
    val glass = 26.dp
    val dock = 28.dp
    val capsule = 999.dp
}

object StarXTypographyTracking {
    const val displayEm = -0.028f
    const val pageEm = -0.022f
    const val kpiEm = -0.025f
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
    val statusErrorButton: Color = statusError,
    val onError: Color = Color(0xFFFFFFFF),
    val onWarning: Color = Color(0xFF1C1300),
    val neutralAvatarFill: Color = if (isDark) Color(0xFF232833) else Color(0xFFE5E8EE),
    val glassFillRegular: Color,
    val glassFillClear: Color,
    val glassRimHighlight: Color,
    val glassRimShadow: Color,
    val glassFocusRing: Color,
    val softSurfaceFill: Color = contentSurface.copy(alpha = if (isDark) 0.84f else 0.88f),
    val accentSecondary: Color = StarXBrandPalette.Sky,
    val accentTertiary: Color = StarXBrandPalette.Violet
) {
    fun withAccent(preset: StarXAccentPreset): StarXSemanticColors {
        if (isHighContrast) return this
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
    textPrimary = Color(0xFFF2F4F8),
    textSecondary = Color(0xFFA6B0BF),
    textMuted = Color(0xFF8490A2),       // >= 5.5:1 on #151820
    accent = Color(0xFF4ADEA5),
    accentOnSurface = Color(0xFF4ADEA5),
    onAccent = Color(0xFF04110B),
    statusSuccess = Color(0xFF4ADEA5),
    statusWarning = Color(0xFFF2C067),
    statusError = Color(0xFFF87171),
    statusInfo = Color(0xFF7CC4FA),
    statusErrorButton = Color(0xFFDC2626), // 4.83:1 with #FFFFFF
    onError = Color(0xFFFFFFFF),
    onWarning = Color(0xFF1C1300),
    glassFillRegular = Color(0x9E101319),
    glassFillClear = Color(0x38151820),
    glassRimHighlight = Color(0x28F2F4F8),
    glassRimShadow = Color(0x36000000),
    glassFocusRing = Color(0xFF72FFD3),
    softSurfaceFill = Color(0xD612151C)
)

val StarXLightColors = StarXSemanticColors(
    isDark = false,
    canvas = StarXBrandPalette.LightCanvas,
    contentSurface = StarXBrandPalette.LightSurface,
    elevatedSurface = StarXBrandPalette.LightSurfaceRaised,
    hoverSurface = StarXBrandPalette.LightSurfaceHover,
    hairline = StarXBrandPalette.LightSeparator,
    textPrimary = Color(0xFF11151C),
    textSecondary = Color(0xFF46505F),
    textMuted = Color(0xFF5B6575),       // >= 5.27:1 on #F1F2F5
    accent = Color(0xFF067659),
    accentOnSurface = Color(0xFF067659),
    onAccent = Color(0xFFFFFFFF),
    statusSuccess = Color(0xFF067659),
    statusWarning = Color(0xFF92400E),   // >= 6.05:1 on #F1F2F5 (stricter AA than #A16207)
    statusError = Color(0xFFB91C1C),
    statusInfo = Color(0xFF0369A1),
    statusErrorButton = Color(0xFFB91C1C), // 6.44:1 with #FFFFFF
    onError = Color(0xFFFFFFFF),
    onWarning = Color(0xFFFFFFFF),
    glassFillRegular = Color(0xB8FFFFFF),
    glassFillClear = Color(0x52FFFFFF),
    glassRimHighlight = Color(0x99FFFFFF),
    glassRimShadow = Color(0x1011151C),
    glassFocusRing = Color(0xFF067659),
    softSurfaceFill = Color(0xE6F7F8FA)
)

val StarXOledColors = StarXDarkColors.copy(
    isOled = true,
    canvas = StarXBrandPalette.OledCanvas,
    contentSurface = StarXBrandPalette.OledSurface,
    elevatedSurface = StarXBrandPalette.OledSurfaceRaised,
    hoverSurface = Color(0xFF171A22),
    textPrimary = Color(0xFFF7F9FC),
    glassFillRegular = Color(0xC8090A0D),
    glassFillClear = Color(0x400F1116),
    softSurfaceFill = Color(0xDE090A0D)
)

val StarXHighContrastDarkColors = StarXSemanticColors(
    isDark = true,
    isOled = true,
    isHighContrast = true,
    canvas = Color(0xFF000000),
    contentSurface = Color(0xFF090909),
    elevatedSurface = Color(0xFF141414),
    hoverSurface = Color(0xFF242424),
    hairline = Color(0xFFFFFFFF),
    textPrimary = Color(0xFFFFFFFF),
    textSecondary = Color(0xFFEBEBEB),
    textMuted = Color(0xFFD0D0D0),
    accent = Color(0xFF72FFD3),
    accentOnSurface = Color(0xFF72FFD3),
    onAccent = Color(0xFF000000),
    statusSuccess = Color(0xFF72FFD3),
    statusWarning = Color(0xFFFFD666),
    statusError = Color(0xFFFF8A8A),
    statusInfo = Color(0xFF8CE0FF),
    statusErrorButton = Color(0xFF991B1B), // >= 8.4:1 with #FFFFFF
    onError = Color(0xFFFFFFFF),
    glassFillRegular = Color(0xFF0C0C0C),
    glassFillClear = Color(0xFF121212),
    glassRimHighlight = Color(0xFFFFFFFF),
    glassRimShadow = Color(0xFF000000),
    glassFocusRing = Color(0xFFFFFFFF),
    softSurfaceFill = Color(0xFF0C0C0C)
)

val StarXHighContrastLightColors = StarXSemanticColors(
    isDark = false,
    isHighContrast = true,
    canvas = Color(0xFFFFFFFF),
    contentSurface = Color(0xFFFFFFFF),
    elevatedSurface = Color(0xFFF3F4F6),
    hoverSurface = Color(0xFFE6E8EC),
    hairline = Color(0xFF000000),
    textPrimary = Color(0xFF000000),
    textSecondary = Color(0xFF111111),
    textMuted = Color(0xFF2D2D2D),
    accent = Color(0xFF00553A),
    accentOnSurface = Color(0xFF00553A),
    onAccent = Color(0xFFFFFFFF),
    statusSuccess = Color(0xFF00553A),
    statusWarning = Color(0xFF7A4300),
    onWarning = Color(0xFFFFFFFF), // >= 8.5:1 on #7A4300 HC Light Review badge
    statusError = Color(0xFF8E0000),
    statusInfo = Color(0xFF003D82),
    statusErrorButton = Color(0xFF8E0000), // >= 9.7:1 with #FFFFFF
    onError = Color(0xFFFFFFFF),
    glassFillRegular = Color(0xFFFFFFFF),
    glassFillClear = Color(0xFFF3F4F6),
    glassRimHighlight = Color(0xFF000000),
    glassRimShadow = Color(0xFF000000),
    glassFocusRing = Color(0xFF000000),
    softSurfaceFill = Color(0xFFFFFFFF)
)

fun Dp.scaled(density: StarXDensity): Dp = (this.value * density.scale).dp
