package com.starxflow.designsystem.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXRadii

/**
 * Apple iOS/iPadOS source-ready optical surface adapter.
 * Native compilation and Metal/SKSL shader profiling remain deferred pending macOS/Xcode access.
 */
actual fun currentOpticalBackendInfo(): OpticalBackendInfo = OpticalBackendInfo(
    backendName = "iOS Source-Ready V3 Canvas/SKSL Adapter",
    supportsLiveRefraction = false,
    supportsBackdropBlur = false,
    minApiNote = "Source-ready only (no macOS host locally)"
)

@Composable
actual fun StarXGlassSurface(
    modifier: Modifier,
    variant: StarXLiquidVariant,
    shape: Shape,
    cornerRadiusDp: Dp,
    borderWidth: Dp,
    lightAngle: Offset,
    refractionStrength: Float,
    morphProgress: Float,
    content: @Composable BoxScope.() -> Unit
) {
    StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
}

@Composable
actual fun StarXOpticalLabPanel(
    mode: Int,
    modifier: Modifier,
    label: String,
    subtitle: String,
    timeSec: Float,
    pointer: Offset,
    thickness: Float,
    refraction: Float,
    reflection: Float,
    transparency: Float,
    mergeProgress: Float,
    deformStrength: Float
) {
    val colors = LocalStarXLiquidColors.current
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.elevatedSurface)
            .border(0.75.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
            .padding(12.dp)
    ) {
        Column(Modifier.align(Alignment.BottomStart)) {
            Text(label, color = colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            Text("Source-ready only (no macOS host)", color = colors.textMuted, fontSize = 10.sp)
        }
    }
}
