package com.starxflow.designsystem.glass

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import com.starxflow.designsystem.tokens.StarXLiquidVariant

/**
 * Apple iOS/iPadOS source-ready optical surface adapter.
 * Native compilation and Metal/SKSL shader profiling remain deferred pending macOS/Xcode access.
 */
actual fun currentOpticalBackendInfo(): OpticalBackendInfo = OpticalBackendInfo(
    backendName = "iOS Source-Ready Canvas/SKSL Adapter",
    supportsLiveRefraction = false,
    supportsBackdropBlur = false,
    minApiNote = "Deferred (no macOS host locally)"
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
