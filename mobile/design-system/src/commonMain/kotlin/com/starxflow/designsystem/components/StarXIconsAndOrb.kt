package com.starxflow.designsystem.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXOrbIdentity
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Original StarX layered rounded-square module icon tiles (D-L07 compliant!).
 * Uses cool graphite, titanium, slate, teal, ocean, and selective emerald — ZERO unexplained violet/plum defaults!
 */
enum class StarXModuleIconPalette(
    val topDark: Color,
    val bottomDark: Color,
    val glyphDark: Color,
    val topLight: Color,
    val bottomLight: Color,
    val glyphLight: Color
) {
    EMERALD(Color(0xFF1A5A46), Color(0xFF0C2B22), Color(0xFF7AF0C5), Color(0xFF129A73), Color(0xFF08644B), Color(0xFFFFFFFF)),
    OCEAN(Color(0xFF164E5C), Color(0xFF0B2730), Color(0xFF7DE2F0), Color(0xFF0E7490), Color(0xFF0A4E62), Color(0xFFFFFFFF)),
    SLATE_TEAL(Color(0xFF1F424A), Color(0xFF102229), Color(0xFF8CD5DC), Color(0xFF1D6270), Color(0xFF113F4A), Color(0xFFFFFFFF)),
    COBALT(Color(0xFF1E3A5F), Color(0xFF0F1E33), Color(0xFF93C5FD), Color(0xFF1D4ED8), Color(0xFF1E3A8A), Color(0xFFFFFFFF)),
    TITANIUM(Color(0xFF39424F), Color(0xFF1B2029), Color(0xFFD5DCE6), Color(0xFF475569), Color(0xFF1E293B), Color(0xFFFFFFFF)),
    AMBER(Color(0xFF5A421A), Color(0xFF2B1F0C), Color(0xFFFAD384), Color(0xFFB45309), Color(0xFF78350F), Color(0xFFFFFFFF)),
    GRAPHITE(Color(0xFF2B323D), Color(0xFF14181F), Color(0xFFE2E8F0), Color(0xFF334155), Color(0xFF0F172A), Color(0xFFFFFFFF))
}

@Composable
fun StarXModuleIconTile(
    icon: ImageVector,
    palette: StarXModuleIconPalette,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    size: Dp = 40.dp,
    cornerRadius: Dp = (size.value * 0.28f).dp,
    selected: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    val top = if (colors.isDark) palette.topDark else palette.topLight
    val bottom = if (colors.isDark) palette.bottomDark else palette.bottomLight
    val glyph = if (colors.isDark) palette.glyphDark else palette.glyphLight
    val shape = RoundedCornerShape(cornerRadius)

    Box(
        modifier = modifier
            .size(size)
            .clip(shape)
            .background(Brush.linearGradient(listOf(top, bottom), Offset(0f, 0f), Offset(0f, 120f)))
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                brush = Brush.verticalGradient(
                    listOf(
                        Color.White.copy(alpha = if (colors.isDark) 0.24f else 0.44f),
                        Color.Black.copy(alpha = 0.22f)
                    )
                ),
                shape = shape
            )
            .semantics { if (contentDescription != null) this.contentDescription = contentDescription },
        contentAlignment = Alignment.Center
    ) {
        // Subtle top-half optical sheen mimicking layered physical glass tile
        Canvas(Modifier.fillMaxSize()) {
            drawRoundRect(
                brush = Brush.verticalGradient(
                    colors = listOf(Color.White.copy(alpha = if (colors.isDark) 0.14f else 0.22f), Color.Transparent),
                    startY = 0f,
                    endY = this.size.height * 0.55f
                ),
                topLeft = Offset(1f, 1f),
                size = Size(this.size.width - 2f, this.size.height * 0.52f),
                cornerRadius = CornerRadius(cornerRadius.toPx(), cornerRadius.toPx())
            )
        }
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = glyph,
            modifier = Modifier.size((size.value * 0.50f).dp)
        )
    }
}

/**
 * Clean circular avatar fixing HTML concept's misaligned square `.iconbox` border clipping bug!
 */
@Composable
fun StarXCircularAvatar(
    initials: String,
    modifier: Modifier = Modifier,
    size: Dp = 36.dp,
    presenceColor: Color? = null,
    backgroundColor: Color? = null
) {
    val colors = LocalStarXLiquidColors.current
    val fill = backgroundColor ?: if (colors.isDark) Color(0xFF283240) else Color(0xFFDCE5EE)
    Box(modifier = modifier.size(size)) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clip(CircleShape)
                .background(fill)
                .border(1.dp, colors.hairline.copy(alpha = 0.85f), CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = initials.take(2).uppercase(),
                color = colors.textPrimary,
                fontSize = (size.value * 0.36f).sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.sp
            )
        }
        if (presenceColor != null) {
            Box(
                modifier = Modifier
                    .size((size.value * 0.28f).dp)
                    .align(Alignment.BottomEnd)
                    .clip(CircleShape)
                    .background(presenceColor)
                    .border(1.5.dp, colors.contentSurface, CircleShape)
            )
        }
    }
}

/**
 * Sculpted StarX Intelligence Identity supporting 4 adaptive styles (`Orb`, `Neural`, `Energy Field`, `Symbol`).
 * Driven by a lightweight `phase` float (0..1) — caller pauses animation when idle or reducedMotion is enabled!
 */
@Composable
fun StarXOrb(
    modifier: Modifier = Modifier,
    size: Dp = 38.dp,
    identity: StarXOrbIdentity = StarXOrbIdentity.ORB,
    phase: Float = 0f,
    active: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    val accent = colors.accent
    val info = colors.statusInfo
    val dark = colors.isDark

    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .semantics { contentDescription = "Ask StarX Intelligence" },
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val w = this.size.width
            val h = this.size.height
            val cx = w * 0.5f
            val cy = h * 0.5f
            val r = minOf(w, h) * 0.48f
            val angle = phase * 2f * PI.toFloat()

            when (identity) {
                StarXOrbIdentity.ORB -> {
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(
                                if (active) Color(0xFFFFFFFF).copy(alpha = 0.92f) else accent.copy(alpha = 0.85f),
                                accent.copy(alpha = if (dark) 0.52f else 0.72f),
                                info.copy(alpha = if (dark) 0.40f else 0.50f),
                                if (dark) Color(0xFF0B1419) else Color(0xFF0F2D3A)
                            ),
                            center = Offset(cx + cos(angle) * r * 0.24f, cy + sin(angle) * r * 0.20f),
                            radius = r * 1.15f
                        ),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                    // Specular quartz rim
                    drawCircle(
                        color = Color.White.copy(alpha = if (dark) 0.42f else 0.60f),
                        radius = r - 0.75f,
                        center = Offset(cx, cy),
                        style = Stroke(width = 1.25f)
                    )
                    // Inner crescent specular dot
                    drawCircle(
                        color = Color.White.copy(alpha = 0.55f),
                        radius = r * 0.22f,
                        center = Offset(cx - r * 0.28f, cy - r * 0.28f)
                    )
                }
                StarXOrbIdentity.NEURAL -> {
                    drawCircle(if (dark) Color(0xFF141C24) else Color(0xFF0F2530), r, Offset(cx, cy))
                    val pts = (0 until 5).map { i ->
                        val a = angle * 0.35f + i * (2f * PI.toFloat() / 5f)
                        Offset(cx + cos(a) * r * 0.56f, cy + sin(a) * r * 0.56f)
                    }
                    pts.forEachIndexed { i, p ->
                        val next = pts[(i + 2) % pts.size]
                        drawLine(accent.copy(alpha = 0.55f), p, next, strokeWidth = 1.3f)
                        drawLine(info.copy(alpha = 0.42f), p, Offset(cx, cy), strokeWidth = 1.1f)
                    }
                    pts.forEach { drawCircle(Color.White.copy(alpha = 0.85f), r * 0.09f, it) }
                    drawCircle(accent, r * 0.14f, Offset(cx, cy))
                    drawCircle(Color.White.copy(alpha = 0.30f), r - 0.7f, Offset(cx, cy), style = Stroke(1.2f))
                }
                StarXOrbIdentity.FIELD -> {
                    drawCircle(if (dark) Color(0xFF0F1820) else Color(0xFF102A36), r, Offset(cx, cy))
                    for (ring in 1..3) {
                        val rr = r * (0.34f + ring * 0.20f)
                        drawCircle(
                            color = (if (ring % 2 == 0) info else accent).copy(alpha = 0.65f - ring * 0.14f),
                            radius = rr,
                            center = Offset(cx + cos(angle + ring) * 1.6f, cy + sin(angle + ring) * 1.6f),
                            style = Stroke(width = 1.4f)
                        )
                    }
                    drawCircle(Color.White.copy(alpha = 0.90f), r * 0.14f, Offset(cx, cy))
                }
                StarXOrbIdentity.SYMBOL -> {
                    drawCircle(
                        brush = Brush.linearGradient(listOf(if (dark) Color(0xFF1C3A32) else Color(0xFF0E6850), if (dark) Color(0xFF0E212B) else Color(0xFF0E4559))),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                    drawFourPointStar(cx, cy, r * 0.56f, Color.White)
                    drawCircle(Color.White.copy(alpha = 0.36f), r - 0.7f, Offset(cx, cy), style = Stroke(1.2f))
                }
            }
        }
    }
}

private fun DrawScope.drawFourPointStar(cx: Float, cy: Float, outer: Float, color: Color) {
    val inner = outer * 0.26f
    val path = Path().apply {
        moveTo(cx, cy - outer)
        quadraticTo(cx + inner * 0.35f, cy - inner * 0.35f, cx + outer, cy)
        quadraticTo(cx + inner * 0.35f, cy + inner * 0.35f, cx, cy + outer)
        quadraticTo(cx - inner * 0.35f, cy + inner * 0.35f, cx - outer, cy)
        quadraticTo(cx - inner * 0.35f, cy - inner * 0.35f, cx, cy - outer)
        close()
    }
    drawPath(path, color = color)
}
