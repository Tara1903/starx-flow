package com.starxflow.designsystem.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.shape.RoundedCornerShape
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii

/**
 * Metadata describing the actual optical backend active on the current device/runtime.
 * Never mislabel a blur or solid fallback as volumetric refraction.
 */
data class OpticalBackendInfo(
    val backendName: String,
    val supportsLiveRefraction: Boolean,
    val supportsBackdropBlur: Boolean,
    val minApiNote: String
)

expect fun currentOpticalBackendInfo(): OpticalBackendInfo

/**
 * Shared StarX Liquid optical surface reserved strictly for the FUNCTIONAL layer:
 * floating nav bars, rails, sidebars, command palette, toolbars, context menus, active pills.
 * Dense content tables, inbox transcripts, CRM forms, and invoices MUST use opaque contentSurface.
 *
 * Strictly separates the optical backdrop layer from foreground content so text/icons remain razor-sharp!
 */
@Composable
expect fun StarXGlassSurface(
    modifier: Modifier = Modifier,
    variant: StarXLiquidVariant = StarXLiquidVariant.FROSTED,
    shape: Shape = RoundedCornerShape(StarXRadii.xl),
    cornerRadiusDp: Dp = StarXRadii.xl,
    borderWidth: Dp = 0.5.dp,
    lightAngle: Offset = Offset(0.25f, 0.15f),
    refractionStrength: Float = 1.0f,
    morphProgress: Float = 0f,
    content: @Composable BoxScope.() -> Unit
)

/**
 * StarX Liquid V3 — Interactive 5-Way Optical Compare Viewport (`uMode`:
 * 0=Solid, 1=Blur-Only, 2=V2 Approx, 3=V3 Volumetric Crystal, 4=V3 Volumetric Frost)
 * running directly against an animated high-contrast scene (stripes, checkerboard, text, KPI card).
 */
@Composable
expect fun StarXOpticalLabPanel(
    mode: Int,
    modifier: Modifier = Modifier,
    label: String = "",
    subtitle: String = "",
    timeSec: Float = 0f,
    pointer: Offset = Offset(0.42f, 0.38f),
    thickness: Float = 0.57f,
    refraction: Float = 0.70f,
    reflection: Float = 0.35f,
    transparency: Float = 1.00f,
    mergeProgress: Float = 0.22f,
    deformStrength: Float = 0.75f
)

/**
 * Common accessible fallback renderer used for Efficiency tier, reduced transparency,
 * and older GPUs/APIs lacking runtime shaders.
 */
@Composable
internal fun StarXFallbackGlassSurface(
    modifier: Modifier,
    variant: StarXLiquidVariant,
    shape: Shape,
    borderWidth: Dp,
    lightAngle: Offset,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val solidFill = env.reducedTransparency || env.highContrast || variant == StarXLiquidVariant.SOLID || variant == StarXLiquidVariant.ACCESSIBLE || env.qualityTier == StarXQualityTier.EFFICIENCY

    val fillColor = when {
        solidFill -> colors.elevatedSurface
        variant == StarXLiquidVariant.SOFT -> colors.softSurfaceFill
        variant == StarXLiquidVariant.CLEAR -> colors.glassFillClear
        variant == StarXLiquidVariant.TINTED -> colors.accent.copy(alpha = if (colors.isDark) 0.20f else 0.12f)
        variant == StarXLiquidVariant.SPATIAL -> colors.glassFillRegular.copy(alpha = if (colors.isDark) 0.86f else 0.88f)
        else -> colors.glassFillRegular
    }

    val rimBrush = Brush.verticalGradient(
        colors = listOf(
            if (env.highContrast) colors.textPrimary else colors.glassRimHighlight,
            if (env.highContrast) colors.hairline else colors.hairline.copy(alpha = if (colors.isDark) 0.42f else 0.56f),
            if (env.highContrast) colors.textPrimary else colors.glassRimShadow
        )
    )

    Box(
        modifier = modifier
            .clip(shape)
            .background(fillColor)
            .border(width = borderWidth, brush = rimBrush, shape = shape)
    ) {
        if (!solidFill) {
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .drawWithContent {
                        val specCenter = Offset(
                            size.width * lightAngle.x.coerceIn(0f, 1f),
                            size.height * lightAngle.y.coerceIn(0f, 1f)
                        )
                        drawRect(
                            brush = Brush.radialGradient(
                                colors = listOf(
                                    Color.White.copy(alpha = if (colors.isDark) 0.12f else 0.22f),
                                    Color.Transparent
                                ),
                                center = specCenter,
                                radius = size.maxDimension * 0.74f
                            )
                        )
                    }
            )
        }
        content()
    }
}
