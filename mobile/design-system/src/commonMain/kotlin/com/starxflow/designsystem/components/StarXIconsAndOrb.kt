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
    StarXIntelligenceCore(
        modifier = modifier,
        size = size,
        form = identity,
        state = if (active) com.starxflow.designsystem.tokens.StarXIntelligenceState.PROCESSING else com.starxflow.designsystem.tokens.StarXIntelligenceState.IDLE,
        phase = phase,
        label = "Ask StarX Intelligence"
    )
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
