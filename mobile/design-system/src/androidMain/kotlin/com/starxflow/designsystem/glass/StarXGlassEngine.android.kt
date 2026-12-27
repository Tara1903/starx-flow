package com.starxflow.designsystem.glass

import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant

/**
 * Pure tier-selection helper testable on JVM unit tests without Android framework mocks.
 */
object AndroidOpticalTierPolicy {
    enum class Tier { AGSL_LIVE_REFRACTION, RENDER_EFFECT_BLUR, LAYERED_CANVAS_FALLBACK }

    fun selectTier(
        sdkInt: Int,
        supportsRefraction: Boolean,
        supportsBlur: Boolean,
        reducedTransparency: Boolean,
        highContrast: Boolean,
        variant: StarXLiquidVariant
    ): Tier = when {
        reducedTransparency || highContrast || variant == StarXLiquidVariant.SOLID || variant == StarXLiquidVariant.SOFT || variant == StarXLiquidVariant.ACCESSIBLE -> Tier.LAYERED_CANVAS_FALLBACK
        sdkInt >= 33 && supportsRefraction -> Tier.AGSL_LIVE_REFRACTION
        sdkInt >= 31 && supportsBlur -> Tier.RENDER_EFFECT_BLUR
        else -> Tier.LAYERED_CANVAS_FALLBACK
    }
}

actual fun currentOpticalBackendInfo(): OpticalBackendInfo = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> OpticalBackendInfo(
        backendName = "Android AGSL Live GraphicsLayer Backdrop Refraction (API 33+)",
        supportsLiveRefraction = true,
        supportsBackdropBlur = true,
        minApiNote = "API ${Build.VERSION.SDK_INT} (>= 33)"
    )
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> OpticalBackendInfo(
        backendName = "Android RenderEffect Live Backdrop Blur + Fresnel",
        supportsLiveRefraction = false,
        supportsBackdropBlur = true,
        minApiNote = "API ${Build.VERSION.SDK_INT} (31-32)"
    )
    else -> OpticalBackendInfo(
        backendName = "Compose Layered Canvas Fallback",
        supportsLiveRefraction = false,
        supportsBackdropBlur = false,
        minApiNote = "API ${Build.VERSION.SDK_INT} (29-30)"
    )
}

/**
 * Android StarX Liquid surface with REAL live backdrop capture (`GraphicsLayer` from
 * [StarXBackdropContainer]) and STRICT optical layer separation:
 * - Translates the live `backdropLayer` slice into the background Box by `-localOffset`.
 * - Applies AGSL `RuntimeShader` (API 33+) for curved `sdRoundBox` refraction, Fresnel,
 *   dispersion & pointer-reactive highlights, OR `RenderEffect` blur (API 31–32).
 * - Foreground text, icons, and badges remain strictly outside `graphicsLayer` (100% crisp!).
 */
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
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val backdropState = LocalAndroidBackdropLayer.current
    val pointerLightState = LocalStarXPointerLightState.current

    val tier = AndroidOpticalTierPolicy.selectTier(
        sdkInt = Build.VERSION.SDK_INT,
        supportsRefraction = env.qualityTier.supportsRefraction,
        supportsBlur = env.qualityTier.supportsBlur,
        reducedTransparency = env.reducedTransparency,
        highContrast = env.highContrast,
        variant = variant
    )

    if (tier == AndroidOpticalTierPolicy.Tier.LAYERED_CANVAS_FALLBACK) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
        return
    }

    val density = LocalDensity.current
    val radiusPx = with(density) { cornerRadiusDp.toPx() }
    var boxSize by remember { mutableStateOf(IntSize.Zero) }
    val originInRootRef = remember { arrayOf(Offset.Zero) }

    val scrimFill = when (variant) {
        StarXLiquidVariant.CLEAR -> colors.glassFillClear.copy(alpha = if (colors.isDark) 0.16f else 0.14f)
        StarXLiquidVariant.TINTED -> colors.accent.copy(alpha = if (colors.isDark) 0.22f else 0.14f)
        StarXLiquidVariant.SPATIAL -> colors.glassFillRegular.copy(alpha = if (colors.isDark) 0.42f else 0.44f)
        else -> colors.glassFillRegular.copy(alpha = if (colors.isDark) 0.34f else 0.38f)
    }

    val rim = remember(colors.glassRimHighlight, colors.hairline, colors.glassRimShadow, colors.isDark) {
        Brush.verticalGradient(
            colors = listOf(
                colors.glassRimHighlight,
                colors.hairline.copy(alpha = if (colors.isDark) 0.34f else 0.45f),
                colors.glassRimShadow.copy(alpha = if (colors.isDark) 0.28f else 0.14f)
            )
        )
    }

    val effectiveRefraction = (refractionStrength * env.opticalParams.refraction / 0.70f * env.opticalParams.intensity).coerceIn(0f, 1.8f)

    val opticalBgModifier = when (tier) {
        AndroidOpticalTierPolicy.Tier.AGSL_LIVE_REFRACTION -> {
            val shader = remember { RuntimeShader(StarXLiquidShaderSource.ANDROID_AGSL_BACKDROP_SHADER) }
            Modifier.graphicsLayer {
                if (boxSize.width > 0 && boxSize.height > 0) {
                    val activeLight = pointerLightState?.value ?: lightAngle
                    shader.setFloatUniform("resolution", boxSize.width.toFloat(), boxSize.height.toFloat())
                    shader.setFloatUniform("lightPos", activeLight.x, activeLight.y)
                    shader.setFloatUniform("refractionStrength", effectiveRefraction)
                    shader.setFloatUniform("cornerRadius", (radiusPx + morphProgress * 5f).coerceAtLeast(2f))
                    shader.setFloatUniform("isDark", if (colors.isDark) 1f else 0f)
                    renderEffect = RenderEffect.createRuntimeShaderEffect(shader, "content").asComposeRenderEffect()
                }
            }
        }
        AndroidOpticalTierPolicy.Tier.RENDER_EFFECT_BLUR -> Modifier.graphicsLayer {
            val r = if (variant == StarXLiquidVariant.CLEAR) 10f else 18f
            renderEffect = RenderEffect.createBlurEffect(r, r, Shader.TileMode.CLAMP).asComposeRenderEffect()
        }
        else -> Modifier
    }

    Box(
        modifier = modifier
            .onSizeChanged { if (boxSize != it) boxSize = it }
            .onGloballyPositioned { originInRootRef[0] = it.positionInRoot() }
            .clip(shape)
            .border(borderWidth.coerceAtMost(0.5.dp), rim, shape)
    ) {
        // Separated optical layer sampling LIVE backdrop pixels (NEVER touches foreground children)
        Box(
            modifier = Modifier
                .matchParentSize()
                .clipToBounds()
                .then(opticalBgModifier)
                .drawBehind {
                    val state = backdropState
                    if (state != null) {
                        val rel = originInRootRef[0] - state.originInRoot()
                        translate(left = -rel.x, top = -rel.y) {
                            drawLayer(state.layer)
                        }
                    }
                }
                .background(
                    if (tier == AndroidOpticalTierPolicy.Tier.AGSL_LIVE_REFRACTION) androidx.compose.ui.graphics.Color.Transparent
                    else scrimFill
                )
        )
        content()
    }
}
