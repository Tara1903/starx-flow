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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant

actual fun currentOpticalBackendInfo(): OpticalBackendInfo = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> OpticalBackendInfo(
        backendName = "Android AGSL Optical Shader Overlay (API 33+)",
        supportsLiveRefraction = false,
        supportsBackdropBlur = false,
        minApiNote = "API ${Build.VERSION.SDK_INT} (>= 33)"
    )
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> OpticalBackendInfo(
        backendName = "Android RenderEffect Blur + Fresnel",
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
 * Android StarX Liquid surface with STRICT optical layer separation:
 * the RenderEffect / AGSL RuntimeShader sits solely on the `matchParentSize()` background Box,
 * guaranteeing that foreground text, icons, and badges remain 100% razor-sharp!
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

    if (env.reducedTransparency || env.highContrast || variant == StarXLiquidVariant.SOLID || !env.qualityTier.supportsBlur) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
        return
    }

    val density = LocalDensity.current
    val radiusPx = with(density) { cornerRadiusDp.toPx() }
    var boxSize by remember { mutableStateOf(IntSize.Zero) }
    val supportsAgsl = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && env.qualityTier.supportsRefraction
    val supportsBlur = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && env.qualityTier.supportsBlur

    val fill = when (variant) {
        StarXLiquidVariant.CLEAR -> colors.glassFillClear
        StarXLiquidVariant.TINTED -> colors.accent.copy(alpha = if (colors.isDark) 0.24f else 0.14f)
        StarXLiquidVariant.SPATIAL -> colors.glassFillRegular.copy(alpha = if (colors.isDark) 0.80f else 0.82f)
        else -> colors.glassFillRegular
    }

    val rim = Brush.linearGradient(
        colors = listOf(colors.glassRimHighlight, colors.accent.copy(alpha = 0.22f), colors.glassRimShadow)
    )

    val opticalBgModifier = when {
        supportsAgsl && boxSize.width > 0 && boxSize.height > 0 -> {
            val shader = remember { RuntimeShader(StarXLiquidShaderSource.ANDROID_AGSL_BACKDROP_SHADER) }
            Modifier.graphicsLayer {
                shader.setFloatUniform("resolution", boxSize.width.toFloat(), boxSize.height.toFloat())
                shader.setFloatUniform("lightPos", lightAngle.x, lightAngle.y)
                shader.setFloatUniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
                shader.setFloatUniform("cornerRadius", radiusPx + morphProgress * 6f)
                shader.setFloatUniform("isDark", if (colors.isDark) 1f else 0f)
                renderEffect = RenderEffect.createRuntimeShaderEffect(shader, "content").asComposeRenderEffect()
            }
        }
        supportsBlur -> Modifier.graphicsLayer {
            val r = if (variant == StarXLiquidVariant.CLEAR) 12f else 22f
            renderEffect = RenderEffect.createBlurEffect(r, r, Shader.TileMode.CLAMP).asComposeRenderEffect()
        }
        else -> Modifier
    }

    Box(
        modifier = modifier
            .onSizeChanged { boxSize = it }
            .clip(shape)
            .border(borderWidth, rim, shape)
    ) {
        // Separated optical layer (NEVER touches foreground children)
        Box(
            modifier = Modifier
                .matchParentSize()
                .then(opticalBgModifier)
                .background(fill)
        )
        content()
    }
}
