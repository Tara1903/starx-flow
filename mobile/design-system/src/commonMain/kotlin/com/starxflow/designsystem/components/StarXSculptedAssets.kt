package com.starxflow.designsystem.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXIntelligenceState
import com.starxflow.designsystem.tokens.StarXOrbIdentity
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Original StarX Liquid V5 Sculpted Visual Asset System.
 *
 * Replaces flat Material glyphs inside identical colored rounded boxes with
 * **custom multi-layer procedural vector geometry**: overlapping translucent optical planes,
 * directional specular sheen, precision strokes, and unified light/dark craft.
 *
 * Strictly reserves the 4-point StarX star exclusively for the StarX Flow brand mark
 * (`Autopilot` uses an orbital compass aperture — zero brand-icon collision!).
 */
enum class StarXSculptedIconId {
    HOME,
    INBOX,
    CRM,
    CALENDAR,
    ORDERS,
    TASKS,
    WORKFORCE,
    AUTOPILOT,
    SXIE,
    KNOWLEDGE,
    INTELLIGENCE,
    AUTOMATION,
    CONNECT,
    ANALYTICS,
    ALERTS,
    SETTINGS,
    DESIGN_LAB
}

@Composable
fun StarXSculptedModuleIcon(
    id: StarXSculptedIconId,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    size: Dp = 36.dp,
    active: Boolean = false,
    monochromeInDock: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    val isDark = colors.isDark
    val accent = if (active) colors.accent else colors.statusInfo
    val primaryTint = when {
        monochromeInDock && active -> colors.accentOnSurface
        monochromeInDock -> if (isDark) Color(0xFFDDE6F0) else Color(0xFF233243)
        active -> colors.accent
        else -> when (id) {
            StarXSculptedIconId.HOME, StarXSculptedIconId.AUTOPILOT -> if (isDark) Color(0xFF4ADEA5) else Color(0xFF067659)
            StarXSculptedIconId.INBOX, StarXSculptedIconId.SXIE, StarXSculptedIconId.ANALYTICS -> if (isDark) Color(0xFF56CCF2) else Color(0xFF0284C7)
            StarXSculptedIconId.CRM, StarXSculptedIconId.KNOWLEDGE -> if (isDark) Color(0xFF5EEAD4) else Color(0xFF0F766E)
            StarXSculptedIconId.CALENDAR, StarXSculptedIconId.CONNECT -> if (isDark) Color(0xFF7CB4FF) else Color(0xFF1D4ED8)
            StarXSculptedIconId.AUTOMATION, StarXSculptedIconId.ALERTS -> if (isDark) Color(0xFFF6C453) else Color(0xFFB45309)
            else -> if (isDark) Color(0xFFB8C7D9) else Color(0xFF334155)
        }
    }
    val secondaryTint = if (monochromeInDock) {
        primaryTint.copy(alpha = if (isDark) 0.44f else 0.34f)
    } else {
        primaryTint.copy(alpha = if (isDark) 0.34f else 0.24f)
    }
    val glassPlate = if (isDark) {
        Color.White.copy(alpha = if (active) 0.14f else 0.07f)
    } else {
        Color(0xFF0F1E2E).copy(alpha = if (active) 0.10f else 0.055f)
    }
    val plateBorder = if (isDark) {
        if (active) primaryTint.copy(alpha = 0.50f) else Color.White.copy(alpha = 0.14f)
    } else {
        if (active) primaryTint.copy(alpha = 0.42f) else Color(0xFF0F1E2E).copy(alpha = 0.11f)
    }

    Box(
        modifier = modifier
            .size(size)
            .semantics { if (contentDescription != null) this.contentDescription = contentDescription },
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val w = this.size.width
            val h = this.size.height
            val cx = w * 0.5f
            val cy = h * 0.5f
            val r = minOf(w, h) * 0.46f
            val sw = (minOf(w, h) * 0.055f).coerceAtLeast(1.2f)

            // Subtle translucent layered optical plinth (NO heavy solid macOS square!)
            val cr = CornerRadius(w * 0.29f, h * 0.29f)
            drawRoundRect(
                brush = Brush.verticalGradient(
                    listOf(
                        if (active) primaryTint.copy(alpha = if (isDark) 0.22f else 0.14f) else glassPlate,
                        if (isDark) Color.White.copy(alpha = 0.02f) else Color.White.copy(alpha = 0.36f)
                    )
                ),
                topLeft = Offset(w * 0.04f, h * 0.04f),
                size = Size(w * 0.92f, h * 0.92f),
                cornerRadius = cr
            )
            drawRoundRect(
                color = plateBorder,
                topLeft = Offset(w * 0.04f, h * 0.04f),
                size = Size(w * 0.92f, h * 0.92f),
                cornerRadius = cr,
                style = Stroke(width = if (active) 1.15f else 0.75f)
            )
            // Micro directional catch-light along top edge
            drawLine(
                color = Color.White.copy(alpha = if (isDark) 0.26f else 0.68f),
                start = Offset(w * 0.26f, h * 0.055f),
                end = Offset(w * 0.74f, h * 0.055f),
                strokeWidth = 0.85f,
                cap = StrokeCap.Round
            )

            // Custom multi-layer optical glyph per module
            when (id) {
                StarXSculptedIconId.HOME -> {
                    // Asymmetric dual-plane bento prism
                    drawRoundRect(secondaryTint, Offset(cx - r * 0.62f, cy - r * 0.56f), Size(r * 0.64f, r * 1.12f), CornerRadius(r * 0.18f))
                    drawRoundRect(primaryTint, Offset(cx + r * 0.10f, cy - r * 0.56f), Size(r * 0.52f, r * 0.54f), CornerRadius(r * 0.16f))
                    drawRoundRect(primaryTint.copy(alpha = 0.70f), Offset(cx + r * 0.10f, cy + r * 0.08f), Size(r * 0.52f, r * 0.48f), CornerRadius(r * 0.16f))
                }
                StarXSculptedIconId.INBOX -> {
                    // Overlapping frosted speech cards
                    drawRoundRect(secondaryTint, Offset(cx - r * 0.42f, cy - r * 0.56f), Size(r * 0.96f, r * 0.66f), CornerRadius(r * 0.20f))
                    val bubble = Path().apply {
                        addRoundRect(androidx.compose.ui.geometry.RoundRect(cx - r * 0.58f, cy - r * 0.26f, cx + r * 0.36f, cy + r * 0.38f, CornerRadius(r * 0.20f)))
                    }
                    drawPath(bubble, primaryTint)
                    drawLine(if (isDark) Color(0xFF0A141E) else Color.White, Offset(cx - r * 0.36f, cy + r * 0.04f), Offset(cx + r * 0.14f, cy + r * 0.04f), sw, StrokeCap.Round)
                    drawLine(if (isDark) Color(0xFF0A141E) else Color.White, Offset(cx - r * 0.36f, cy + r * 0.22f), Offset(cx - r * 0.02f, cy + r * 0.22f), sw, StrokeCap.Round)
                }
                StarXSculptedIconId.CRM -> {
                    // Orbiting relationship constellation
                    drawLine(secondaryTint, Offset(cx - r * 0.44f, cy + r * 0.26f), Offset(cx, cy - r * 0.38f), sw)
                    drawLine(secondaryTint, Offset(cx + r * 0.44f, cy + r * 0.26f), Offset(cx, cy - r * 0.38f), sw)
                    drawLine(secondaryTint, Offset(cx - r * 0.44f, cy + r * 0.26f), Offset(cx + r * 0.44f, cy + r * 0.26f), sw)
                    drawCircle(primaryTint, r * 0.24f, Offset(cx, cy - r * 0.36f))
                    drawCircle(primaryTint.copy(alpha = 0.78f), r * 0.19f, Offset(cx - r * 0.44f, cy + r * 0.28f))
                    drawCircle(primaryTint.copy(alpha = 0.62f), r * 0.19f, Offset(cx + r * 0.44f, cy + r * 0.28f))
                }
                StarXSculptedIconId.CALENDAR -> {
                    // Layered date sheet with header bar & dot marker
                    drawRoundRect(secondaryTint, Offset(cx - r * 0.56f, cy - r * 0.42f), Size(r * 1.12f, r * 1.00f), CornerRadius(r * 0.22f))
                    drawRoundRect(primaryTint, Offset(cx - r * 0.56f, cy - r * 0.42f), Size(r * 1.12f, r * 0.32f), CornerRadius(r * 0.18f))
                    drawCircle(primaryTint, r * 0.12f, Offset(cx - r * 0.22f, cy + r * 0.16f))
                    drawCircle(primaryTint.copy(alpha = 0.65f), r * 0.10f, Offset(cx + r * 0.20f, cy + r * 0.16f))
                    drawCircle(primaryTint.copy(alpha = 0.45f), r * 0.10f, Offset(cx - r * 0.22f, cy + r * 0.42f))
                }
                StarXSculptedIconId.ORDERS -> {
                    // Sculpted isometric parcel ribbon
                    val topFace = Path().apply {
                        moveTo(cx, cy - r * 0.58f); lineTo(cx + r * 0.54f, cy - r * 0.26f)
                        lineTo(cx, cy + r * 0.06f); lineTo(cx - r * 0.54f, cy - r * 0.26f); close()
                    }
                    val leftFace = Path().apply {
                        moveTo(cx - r * 0.54f, cy - r * 0.26f); lineTo(cx, cy + r * 0.06f)
                        lineTo(cx, cy + r * 0.60f); lineTo(cx - r * 0.54f, cy + r * 0.28f); close()
                    }
                    val rightFace = Path().apply {
                        moveTo(cx + r * 0.54f, cy - r * 0.26f); lineTo(cx, cy + r * 0.06f)
                        lineTo(cx, cy + r * 0.60f); lineTo(cx + r * 0.54f, cy + r * 0.28f); close()
                    }
                    drawPath(topFace, primaryTint)
                    drawPath(leftFace, primaryTint.copy(alpha = 0.62f))
                    drawPath(rightFace, secondaryTint)
                }
                StarXSculptedIconId.TASKS -> {
                    // Layered check plane
                    drawCircle(secondaryTint, r * 0.56f, Offset(cx, cy))
                    drawCircle(primaryTint, r * 0.56f, Offset(cx, cy), style = Stroke(sw))
                    val check = Path().apply {
                        moveTo(cx - r * 0.24f, cy + r * 0.02f)
                        lineTo(cx - r * 0.05f, cy + r * 0.22f)
                        lineTo(cx + r * 0.28f, cy - r * 0.18f)
                    }
                    drawPath(check, primaryTint, style = Stroke(sw * 1.15f, cap = StrokeCap.Round, join = StrokeJoin.Round))
                }
                StarXSculptedIconId.WORKFORCE -> {
                    // Dual governed orbital agent cores
                    drawCircle(secondaryTint, r * 0.34f, Offset(cx - r * 0.28f, cy + r * 0.10f))
                    drawCircle(primaryTint, r * 0.34f, Offset(cx + r * 0.22f, cy - r * 0.14f))
                    drawCircle(Color.White.copy(alpha = 0.8f), r * 0.09f, Offset(cx + r * 0.22f, cy - r * 0.14f))
                    drawCircle(primaryTint, r * 0.18f, Offset(cx - r * 0.28f, cy + r * 0.10f), style = Stroke(sw))
                }
                StarXSculptedIconId.AUTOPILOT -> {
                    // Precision orbital compass (DISTINCT from StarX 4-point brand mark!)
                    drawCircle(secondaryTint, r * 0.56f, Offset(cx, cy), style = Stroke(sw))
                    drawArc(primaryTint, startAngle = -65f, sweepAngle = 210f, useCenter = false, topLeft = Offset(cx - r * 0.56f, cy - r * 0.56f), size = Size(r * 1.12f, r * 1.12f), style = Stroke(sw * 1.1f, cap = StrokeCap.Round))
                    rotate(degrees = 35f, pivot = Offset(cx, cy)) {
                        val needle = Path().apply {
                            moveTo(cx, cy - r * 0.38f); lineTo(cx + r * 0.14f, cy); lineTo(cx, cy + r * 0.32f); lineTo(cx - r * 0.14f, cy); close()
                        }
                        drawPath(needle, primaryTint)
                    }
                }
                StarXSculptedIconId.SXIE -> {
                    // Faceted intelligence hex-prism
                    val hex = Path().apply {
                        for (i in 0 until 6) {
                            val a = (i * 60f - 30f) * PI.toFloat() / 180f
                            val px = cx + cos(a) * r * 0.56f; val py = cy + sin(a) * r * 0.56f
                            if (i == 0) moveTo(px, py) else lineTo(px, py)
                        }
                        close()
                    }
                    drawPath(hex, secondaryTint)
                    drawPath(hex, primaryTint, style = Stroke(sw, join = StrokeJoin.Round))
                    drawCircle(primaryTint, r * 0.19f, Offset(cx, cy))
                }
                StarXSculptedIconId.KNOWLEDGE -> {
                    // Stacked glass folios
                    drawRoundRect(secondaryTint, Offset(cx - r * 0.36f, cy - r * 0.54f), Size(r * 0.86f, r * 0.96f), CornerRadius(r * 0.14f))
                    drawRoundRect(primaryTint, Offset(cx - r * 0.52f, cy - r * 0.38f), Size(r * 0.86f, r * 0.96f), CornerRadius(r * 0.14f))
                    drawLine(if (isDark) Color(0xFF0A141E) else Color.White, Offset(cx - r * 0.32f, cy - r * 0.08f), Offset(cx + r * 0.16f, cy - r * 0.08f), sw, StrokeCap.Round)
                    drawLine(if (isDark) Color(0xFF0A141E) else Color.White, Offset(cx - r * 0.32f, cy + r * 0.14f), Offset(cx + r * 0.06f, cy + r * 0.14f), sw, StrokeCap.Round)
                }
                StarXSculptedIconId.INTELLIGENCE -> {
                    // Volumetric orbiting core
                    drawCircle(secondaryTint, r * 0.54f, Offset(cx, cy))
                    drawCircle(primaryTint, r * 0.30f, Offset(cx, cy))
                    drawCircle(Color.White.copy(alpha = 0.85f), r * 0.09f, Offset(cx - r * 0.09f, cy - r * 0.09f))
                    drawOval(primaryTint.copy(alpha = 0.65f), Offset(cx - r * 0.62f, cy - r * 0.22f), Size(r * 1.24f, r * 0.44f), style = Stroke(sw * 0.85f))
                }
                StarXSculptedIconId.AUTOMATION -> {
                    // Connected signal pathway
                    drawCircle(primaryTint, r * 0.18f, Offset(cx - r * 0.40f, cy - r * 0.32f))
                    drawCircle(primaryTint, r * 0.18f, Offset(cx + r * 0.40f, cy + r * 0.32f))
                    val wire = Path().apply {
                        moveTo(cx - r * 0.24f, cy - r * 0.32f)
                        cubicTo(cx + r * 0.26f, cy - r * 0.32f, cx - r * 0.26f, cy + r * 0.32f, cx + r * 0.24f, cy + r * 0.32f)
                    }
                    drawPath(wire, primaryTint, style = Stroke(sw * 1.15f, cap = StrokeCap.Round))
                    drawCircle(secondaryTint, r * 0.16f, Offset(cx, cy))
                }
                StarXSculptedIconId.CONNECT -> {
                    // Interlocking bridge rings
                    drawCircle(primaryTint, r * 0.34f, Offset(cx - r * 0.22f, cy), style = Stroke(sw * 1.15f))
                    drawCircle(secondaryTint.copy(alpha = 0.85f), r * 0.34f, Offset(cx + r * 0.22f, cy), style = Stroke(sw * 1.15f))
                }
                StarXSculptedIconId.ANALYTICS -> {
                    // Stepped rising optical depth bars
                    drawRoundRect(secondaryTint, Offset(cx - r * 0.50f, cy + r * 0.06f), Size(r * 0.26f, r * 0.48f), CornerRadius(r * 0.08f))
                    drawRoundRect(primaryTint.copy(alpha = 0.78f), Offset(cx - r * 0.13f, cy - r * 0.22f), Size(r * 0.26f, r * 0.76f), CornerRadius(r * 0.08f))
                    drawRoundRect(primaryTint, Offset(cx + r * 0.24f, cy - r * 0.52f), Size(r * 0.26f, r * 1.06f), CornerRadius(r * 0.08f))
                }
                StarXSculptedIconId.ALERTS -> {
                    // Sculpted bell dome + indicator dot
                    val bell = Path().apply {
                        moveTo(cx - r * 0.46f, cy + r * 0.28f)
                        lineTo(cx + r * 0.46f, cy + r * 0.28f)
                        cubicTo(cx + r * 0.36f, cy + r * 0.10f, cx + r * 0.38f, cy - r * 0.44f, cx, cy - r * 0.44f)
                        cubicTo(cx - r * 0.38f, cy - r * 0.44f, cx - r * 0.36f, cy + r * 0.10f, cx - r * 0.46f, cy + r * 0.28f)
                        close()
                    }
                    drawPath(bell, primaryTint)
                    drawCircle(secondaryTint, r * 0.13f, Offset(cx, cy + r * 0.46f))
                }
                StarXSculptedIconId.SETTINGS -> {
                    // Precision aperture dial
                    drawCircle(secondaryTint, r * 0.52f, Offset(cx, cy), style = Stroke(sw * 1.25f))
                    drawCircle(primaryTint, r * 0.22f, Offset(cx, cy))
                    for (i in 0 until 4) {
                        val a = i * (PI.toFloat() / 2f)
                        drawLine(primaryTint, Offset(cx + cos(a) * r * 0.36f, cy + sin(a) * r * 0.36f), Offset(cx + cos(a) * r * 0.62f, cy + sin(a) * r * 0.62f), sw, StrokeCap.Round)
                    }
                }
                StarXSculptedIconId.DESIGN_LAB -> {
                    // Optical prism splitting beam
                    val tri = Path().apply {
                        moveTo(cx, cy - r * 0.52f); lineTo(cx + r * 0.52f, cy + r * 0.42f); lineTo(cx - r * 0.52f, cy + r * 0.42f); close()
                    }
                    drawPath(tri, secondaryTint)
                    drawPath(tri, primaryTint, style = Stroke(sw, join = StrokeJoin.Round))
                    drawLine(accent, Offset(cx - r * 0.56f, cy + r * 0.02f), Offset(cx + r * 0.58f, cy - r * 0.18f), sw * 0.8f, StrokeCap.Round)
                }
            }
        }
    }
}

/**
 * StarX Intelligence Core V3 — Living multi-form AI representation.
 * Supports **6 contextual forms** (`PRISM` flagship default + `ORB`, `NEURAL`, `FIELD`, `SYMBOL`, `AGENT`)
 * × **10 strictly observable execution states**, with Light-mode contrast-safe `STATE_COLORS_LIGHT`
 * and static-readable state cues (amber dashed gate ring, ice-violet speaking ring, diagonal slash interrupted).
 */
@Composable
fun StarXIntelligenceCore(
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
    form: StarXOrbIdentity = StarXOrbIdentity.PRISM,
    state: StarXIntelligenceState = StarXIntelligenceState.IDLE,
    phase: Float = 0f,
    label: String = "StarX Intelligence — ${state.label}"
) {
    val colors = LocalStarXLiquidColors.current
    val dark = colors.isDark
    val stateColor = if (dark) {
        when (state) {
            StarXIntelligenceState.IDLE -> Color(0xFF4ADEA5)
            StarXIntelligenceState.LISTENING -> Color(0xFF38BDF8)
            StarXIntelligenceState.PROCESSING -> Color(0xFF7CC4FA)
            StarXIntelligenceState.EXECUTING -> Color(0xFF4ADEA5)
            StarXIntelligenceState.COLLABORATING -> Color(0xFF22D3EE)
            StarXIntelligenceState.AWAITING_APPROVAL -> Color(0xFFF2C067)
            StarXIntelligenceState.COMPLETED -> Color(0xFF34D399)
            StarXIntelligenceState.INTERRUPTED -> Color(0xFF94A3B8)
            StarXIntelligenceState.ERROR -> Color(0xFFF87171)
            StarXIntelligenceState.SPEAKING -> Color(0xFFA78BFA)
        }
    } else {
        // High-contrast V3 STATE_COLORS_LIGHT so cores never wash out on Porcelain Light!
        when (state) {
            StarXIntelligenceState.IDLE -> Color(0xFF067659)
            StarXIntelligenceState.LISTENING -> Color(0xFF0369A1)
            StarXIntelligenceState.PROCESSING -> Color(0xFF0284C7)
            StarXIntelligenceState.EXECUTING -> Color(0xFF067659)
            StarXIntelligenceState.COLLABORATING -> Color(0xFF0E7490)
            StarXIntelligenceState.AWAITING_APPROVAL -> Color(0xFF92400E)
            StarXIntelligenceState.COMPLETED -> Color(0xFF047857)
            StarXIntelligenceState.INTERRUPTED -> Color(0xFF475569)
            StarXIntelligenceState.ERROR -> Color(0xFFB91C1C)
            StarXIntelligenceState.SPEAKING -> Color(0xFF6D28D9)
        }
    }
    val secondaryColor = when (state) {
        StarXIntelligenceState.AWAITING_APPROVAL -> if (dark) Color(0xFFF59E0B) else Color(0xFFB45309)
        StarXIntelligenceState.ERROR -> if (dark) Color(0xFFEF4444) else Color(0xFFDC2626)
        StarXIntelligenceState.SPEAKING -> if (dark) Color(0xFF818CF8) else Color(0xFF4F46E5)
        StarXIntelligenceState.COLLABORATING -> if (dark) Color(0xFF7CC4FA) else Color(0xFF0369A1)
        else -> if (dark) Color(0xFF7CC4FA) else Color(0xFF0369A1)
    }
    val energy = when (state) {
        StarXIntelligenceState.IDLE -> 0.70f
        StarXIntelligenceState.INTERRUPTED -> 0.44f
        StarXIntelligenceState.EXECUTING, StarXIntelligenceState.PROCESSING -> 1.0f
        else -> 0.88f
    }

    Box(
        modifier = modifier
            .size(size)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val w = this.size.width
            val h = this.size.height
            val cx = w * 0.5f
            val cy = h * 0.5f
            val r = minOf(w, h) * 0.43f
            val angle = phase * 2f * PI.toFloat()

            // Subtle ambient optical halo proportional to observable state energy
            if (size >= 34.dp) {
                drawCircle(
                    brush = Brush.radialGradient(
                        listOf(stateColor.copy(alpha = (if (dark) 0.24f else 0.14f) * energy), Color.Transparent),
                        center = Offset(cx, cy),
                        radius = r * 1.24f
                    ),
                    radius = r * 1.24f,
                    center = Offset(cx, cy)
                )
            }

            when (form) {
                StarXOrbIdentity.PRISM -> {
                    // Flagship V3 faceted diamond-crystal core inside an optical glass housing!
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = if (dark) listOf(
                                Color(0xFF1A202D),
                                Color(0xFF0E1118),
                                Color(0xFF07090D)
                            ) else listOf(
                                Color(0xFFFFFFFF),
                                Color(0xFFE9EEF4),
                                Color(0xFFD9E1EB)
                            ),
                            center = Offset(cx - r * 0.24f, cy - r * 0.26f),
                            radius = r * 1.2f
                        ),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                    // Outer refractive crystal housing rim
                    drawCircle(
                        brush = Brush.linearGradient(
                            listOf(
                                Color.White.copy(alpha = if (dark) 0.42f else 0.90f),
                                stateColor.copy(alpha = if (dark) 0.36f else 0.42f),
                                secondaryColor.copy(alpha = if (dark) 0.22f else 0.24f)
                            )
                        ),
                        radius = r - 0.5f,
                        center = Offset(cx, cy),
                        style = Stroke(width = (r * 0.055f).coerceAtLeast(1f))
                    )
                    // Faceted diamond-crystal octahedron
                    val top = Offset(cx, cy - r * 0.64f)
                    val bottom = Offset(cx, cy + r * 0.64f)
                    val left = Offset(cx - r * 0.52f, cy + r * 0.02f)
                    val right = Offset(cx + r * 0.52f, cy + r * 0.02f)
                    val midL = Offset(cx - r * 0.16f, cy - r * 0.02f)
                    val midR = Offset(cx + r * 0.16f, cy - r * 0.02f)

                    val fTopL = Path().apply { moveTo(top.x, top.y); lineTo(midL.x, midL.y); lineTo(left.x, left.y); close() }
                    val fTopC = Path().apply { moveTo(top.x, top.y); lineTo(midR.x, midR.y); lineTo(midL.x, midL.y); close() }
                    val fTopR = Path().apply { moveTo(top.x, top.y); lineTo(right.x, right.y); lineTo(midR.x, midR.y); close() }
                    val fBotL = Path().apply { moveTo(bottom.x, bottom.y); lineTo(left.x, left.y); lineTo(midL.x, midL.y); close() }
                    val fBotC = Path().apply { moveTo(bottom.x, bottom.y); lineTo(midL.x, midL.y); lineTo(midR.x, midR.y); close() }
                    val fBotR = Path().apply { moveTo(bottom.x, bottom.y); lineTo(midR.x, midR.y); lineTo(right.x, right.y); close() }

                    drawPath(fTopL, stateColor.copy(alpha = if (dark) 0.72f else 0.78f))
                    drawPath(fTopC, Color.White.copy(alpha = if (dark) 0.90f else 0.94f))
                    drawPath(fTopR, secondaryColor.copy(alpha = if (dark) 0.76f else 0.80f))
                    drawPath(fBotL, secondaryColor.copy(alpha = if (dark) 0.42f else 0.54f))
                    drawPath(fBotC, stateColor.copy(alpha = if (dark) 0.88f else 0.86f))
                    drawPath(fBotR, (if (dark) Color(0xFF0E1C26) else Color(0xFF1F2937)).copy(alpha = 0.55f))

                    // Razor crystal facet edges + inner specular spark
                    val rim = Path().apply { moveTo(top.x, top.y); lineTo(right.x, right.y); lineTo(bottom.x, bottom.y); lineTo(left.x, left.y); close() }
                    drawPath(rim, Color.White.copy(alpha = if (dark) 0.62f else 0.75f), style = Stroke((r * 0.045f).coerceAtLeast(0.8f), join = StrokeJoin.Round))
                    drawCircle(Color.White.copy(alpha = 0.85f), r * 0.11f, Offset(cx - r * 0.10f, cy - r * 0.18f))
                    // Subtle tilted orbital caustic hairline
                    rotate(degrees = (phase * 36f) - 24f, pivot = Offset(cx, cy)) {
                        drawOval(
                            color = stateColor.copy(alpha = if (dark) 0.44f else 0.50f),
                            topLeft = Offset(cx - r * 0.86f, cy - r * 0.24f),
                            size = Size(r * 1.72f, r * 0.48f),
                            style = Stroke(width = (r * 0.042f).coerceAtLeast(0.85f))
                        )
                    }
                }
                StarXOrbIdentity.ORB -> {
                    // Multi-layer refracting volumetric sphere + orbital caustic filament
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(
                                Color.White.copy(alpha = 0.90f * energy),
                                stateColor.copy(alpha = if (dark) 0.72f else 0.86f),
                                secondaryColor.copy(alpha = if (dark) 0.46f else 0.60f),
                                if (dark) Color(0xFF071018) else Color(0xFF0E2936)
                            ),
                            center = Offset(cx + cos(angle) * r * 0.22f, cy + sin(angle) * r * 0.18f),
                            radius = r * 1.18f
                        ),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                    rotate(degrees = (phase * 48f) - 20f, pivot = Offset(cx, cy)) {
                        drawOval(
                            color = Color.White.copy(alpha = if (dark) 0.34f else 0.52f),
                            topLeft = Offset(cx - r * 0.88f, cy - r * 0.28f),
                            size = Size(r * 1.76f, r * 0.56f),
                            style = Stroke(width = (r * 0.055f).coerceAtLeast(1f))
                        )
                    }
                    // Precision inner crescent catch-light
                    drawCircle(Color.White.copy(alpha = 0.62f), r * 0.19f, Offset(cx - r * 0.28f, cy - r * 0.28f))
                    // Razor grazing rim
                    drawCircle(Color.White.copy(alpha = if (dark) 0.30f else 0.58f), r - 0.5f, Offset(cx, cy), style = Stroke(0.85f))
                }
                StarXOrbIdentity.NEURAL -> {
                    drawCircle(if (dark) Color(0xFF0F1620) else Color(0xFF102533), r, Offset(cx, cy))
                    val outerPts = (0 until 6).map { i ->
                        val a = angle * 0.25f + i * (PI.toFloat() / 3f)
                        Offset(cx + cos(a) * r * 0.62f, cy + sin(a) * r * 0.62f)
                    }
                    outerPts.forEachIndexed { i, p ->
                        drawLine(secondaryColor.copy(alpha = 0.45f * energy), p, outerPts[(i + 1) % 6], 1.1f)
                        drawLine(stateColor.copy(alpha = 0.62f * energy), p, Offset(cx, cy), 1.15f)
                    }
                    outerPts.forEachIndexed { i, p ->
                        drawCircle(if (i % 2 == 0) Color.White else stateColor, r * 0.085f, p)
                    }
                    drawCircle(stateColor, r * 0.18f, Offset(cx, cy))
                    drawCircle(Color.White.copy(alpha = 0.85f), r * 0.08f, Offset(cx, cy))
                    drawCircle(Color.White.copy(alpha = 0.28f), r - 0.5f, Offset(cx, cy), style = Stroke(0.85f))
                }
                StarXOrbIdentity.FIELD -> {
                    drawCircle(if (dark) Color(0xFF0B131C) else Color(0xFF0F2836), r, Offset(cx, cy))
                    for (ring in 1..4) {
                        val rr = r * (0.20f + ring * 0.18f)
                        val ox = cos(angle + ring * 0.9f) * r * 0.04f
                        val oy = sin(angle + ring * 0.7f) * r * 0.04f
                        drawCircle(
                            color = (if (ring % 2 == 0) secondaryColor else stateColor).copy(alpha = (0.78f - ring * 0.14f) * energy),
                            radius = rr,
                            center = Offset(cx + ox, cy + oy),
                            style = Stroke(width = (r * 0.07f).coerceAtLeast(1.1f))
                        )
                    }
                    drawCircle(Color.White.copy(alpha = 0.92f), r * 0.13f, Offset(cx, cy))
                }
                StarXOrbIdentity.SYMBOL -> {
                    drawCircle(
                        brush = Brush.linearGradient(listOf(if (dark) Color(0xFF132E2A) else Color(0xFF0C5F4B), if (dark) Color(0xFF0B1924) else Color(0xFF0B3C50))),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                    val inner = r * 0.14f
                    val outer = r * 0.56f
                    val star = Path().apply {
                        moveTo(cx, cy - outer)
                        quadraticTo(cx + inner * 0.35f, cy - inner * 0.35f, cx + outer, cy)
                        quadraticTo(cx + inner * 0.35f, cy + inner * 0.35f, cx, cy + outer)
                        quadraticTo(cx - inner * 0.35f, cy + inner * 0.35f, cx - outer, cy)
                        quadraticTo(cx - inner * 0.35f, cy - inner * 0.35f, cx, cy - outer)
                        close()
                    }
                    drawPath(star, Color.White)
                    drawCircle(stateColor.copy(alpha = 0.65f), r - 0.8f, Offset(cx, cy), style = Stroke(1.0f))
                }
                StarXOrbIdentity.AGENT -> {
                    val hex = Path().apply {
                        for (i in 0 until 6) {
                            val a = (i * 60f - 90f) * PI.toFloat() / 180f
                            val px = cx + cos(a) * r * 0.92f; val py = cy + sin(a) * r * 0.92f
                            if (i == 0) moveTo(px, py) else lineTo(px, py)
                        }
                        close()
                    }
                    drawPath(hex, Brush.linearGradient(listOf(stateColor.copy(alpha = 0.28f), if (dark) Color(0xFF101822) else Color(0xFF163042))))
                    drawPath(hex, stateColor.copy(alpha = 0.78f), style = Stroke(1.5f, join = StrokeJoin.Round))
                    drawCircle(Color.White.copy(alpha = 0.90f), r * 0.20f, Offset(cx, cy))
                }
            }

            // Static-readable observable state cue rings (legible even under Reduced Motion!)
            when (state) {
                StarXIntelligenceState.IDLE -> Unit
                StarXIntelligenceState.INTERRUPTED -> {
                    drawCircle(
                        color = stateColor.copy(alpha = 0.72f),
                        radius = r * 1.12f,
                        center = Offset(cx, cy),
                        style = Stroke((r * 0.075f).coerceAtLeast(1.2f))
                    )
                    drawLine(
                        color = stateColor,
                        start = Offset(cx - r * 0.78f, cy + r * 0.78f),
                        end = Offset(cx + r * 0.78f, cy - r * 0.78f),
                        strokeWidth = (r * 0.09f).coerceAtLeast(1.6f),
                        cap = StrokeCap.Round
                    )
                }
                StarXIntelligenceState.AWAITING_APPROVAL -> {
                    drawCircle(
                        color = stateColor,
                        radius = r * 1.13f,
                        center = Offset(cx, cy),
                        style = Stroke(
                            width = (r * 0.085f).coerceAtLeast(1.5f),
                            cap = StrokeCap.Round,
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 5f))
                        )
                    )
                }
                StarXIntelligenceState.SPEAKING -> {
                    drawCircle(stateColor.copy(alpha = 0.85f), r * 1.12f, Offset(cx, cy), style = Stroke((r * 0.08f).coerceAtLeast(1.4f)))
                    drawCircle(secondaryColor.copy(alpha = 0.42f), r * 1.24f, Offset(cx, cy), style = Stroke((r * 0.05f).coerceAtLeast(1.0f)))
                }
                StarXIntelligenceState.COMPLETED -> {
                    drawCircle(stateColor, r * 1.12f, Offset(cx, cy), style = Stroke((r * 0.08f).coerceAtLeast(1.4f)))
                }
                else -> {
                    val sweep = when (state) {
                        StarXIntelligenceState.ERROR -> 260f
                        StarXIntelligenceState.LISTENING -> 140f
                        else -> 190f
                    }
                    drawArc(
                        color = stateColor,
                        startAngle = (phase * 180f) - 90f,
                        sweepAngle = sweep,
                        useCenter = false,
                        topLeft = Offset(cx - r * 1.12f, cy - r * 1.12f),
                        size = Size(r * 2.24f, r * 2.24f),
                        style = Stroke(
                            width = (r * 0.08f).coerceAtLeast(1.4f),
                            cap = StrokeCap.Round,
                            pathEffect = if (state == StarXIntelligenceState.LISTENING) PathEffect.dashPathEffect(floatArrayOf(4f, 4f)) else null
                        )
                    )
                }
            }
        }
    }
}

/**
 * Custom geometric optical illustrations for Empty, Error, Offline, Gated & Loading states
 * (replaces blank dead-space voids!).
 */
enum class StarXIllustrationKind { EMPTY, ERROR, OFFLINE, GATED, MAINTENANCE }

@Composable
fun StarXStateIllustration(kind: StarXIllustrationKind, modifier: Modifier = Modifier.size(88.dp)) {
    val colors = LocalStarXLiquidColors.current
    val tint = when (kind) {
        StarXIllustrationKind.EMPTY -> colors.statusInfo
        StarXIllustrationKind.ERROR -> colors.statusError
        StarXIllustrationKind.OFFLINE -> colors.statusWarning
        StarXIllustrationKind.GATED -> colors.accent
        StarXIllustrationKind.MAINTENANCE -> colors.textSecondary
    }
    Canvas(modifier = modifier.semantics { contentDescription = kind.name.lowercase() }) {
        val cx = size.width * 0.5f
        val cy = size.height * 0.5f
        val r = minOf(size.width, size.height) * 0.42f
        drawCircle(
            brush = Brush.radialGradient(listOf(tint.copy(alpha = if (colors.isDark) 0.18f else 0.14f), Color.Transparent), Offset(cx, cy), r * 1.2f),
            radius = r * 1.2f,
            center = Offset(cx, cy)
        )
        // Outer translucent glass plane
        drawRoundRect(
            color = colors.contentSurface.copy(alpha = 0.85f),
            topLeft = Offset(cx - r * 0.82f, cy - r * 0.58f),
            size = Size(r * 1.64f, r * 1.16f),
            cornerRadius = CornerRadius(r * 0.24f)
        )
        drawRoundRect(
            color = tint.copy(alpha = 0.42f),
            topLeft = Offset(cx - r * 0.82f, cy - r * 0.58f),
            size = Size(r * 1.64f, r * 1.16f),
            cornerRadius = CornerRadius(r * 0.24f),
            style = Stroke(1.4f)
        )
        when (kind) {
            StarXIllustrationKind.EMPTY -> {
                drawLine(tint.copy(alpha = 0.55f), Offset(cx - r * 0.45f, cy - r * 0.14f), Offset(cx + r * 0.45f, cy - r * 0.14f), 2.5f, StrokeCap.Round)
                drawLine(colors.hairline, Offset(cx - r * 0.45f, cy + r * 0.16f), Offset(cx + r * 0.16f, cy + r * 0.16f), 2.5f, StrokeCap.Round)
                drawCircle(tint, r * 0.15f, Offset(cx + r * 0.52f, cy - r * 0.46f))
            }
            StarXIllustrationKind.ERROR -> {
                drawLine(tint, Offset(cx, cy - r * 0.28f), Offset(cx, cy + r * 0.08f), 3.2f, StrokeCap.Round)
                drawCircle(tint, r * 0.08f, Offset(cx, cy + r * 0.28f))
            }
            StarXIllustrationKind.OFFLINE -> {
                drawArc(tint, 210f, 120f, false, Offset(cx - r * 0.44f, cy - r * 0.12f), Size(r * 0.88f, r * 0.88f), style = Stroke(2.5f, cap = StrokeCap.Round))
                drawLine(tint, Offset(cx - r * 0.36f, cy + r * 0.36f), Offset(cx + r * 0.36f, cy - r * 0.36f), 2.4f, StrokeCap.Round)
            }
            StarXIllustrationKind.GATED -> {
                drawRoundRect(tint, Offset(cx - r * 0.26f, cy - r * 0.04f), Size(r * 0.52f, r * 0.40f), CornerRadius(r * 0.10f))
                drawArc(tint, 180f, 180f, false, Offset(cx - r * 0.18f, cy - r * 0.34f), Size(r * 0.36f, r * 0.38f), style = Stroke(2.4f, cap = StrokeCap.Round))
            }
            StarXIllustrationKind.MAINTENANCE -> {
                drawCircle(tint, r * 0.24f, Offset(cx, cy), style = Stroke(2.4f))
                drawLine(tint, Offset(cx - r * 0.42f, cy), Offset(cx + r * 0.42f, cy), 1.8f, StrokeCap.Round)
            }
        }
    }
}
