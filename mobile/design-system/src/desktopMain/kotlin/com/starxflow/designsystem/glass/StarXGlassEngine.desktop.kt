package com.starxflow.designsystem.glass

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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import org.jetbrains.skia.RuntimeEffect
import org.jetbrains.skia.RuntimeShaderBuilder

/**
 * Skia SKSL volumetric optical surface shader for Desktop Compose (Windows / Linux / macOS).
 * Produces optical thickness falloff, Fresnel rim glow, directional specular sheen, and
 * subtle emerald-cyan chromatic edge caustic modulation.
 */
const val STARX_LIQUID_SKSL_SURFACE = """
    uniform float2 resolution;
    uniform float2 lightPos;
    uniform float refractionStrength;
    uniform float isDark;

    half4 main(float2 fragCoord) {
        float2 uv = fragCoord / max(resolution, float2(1.0));
        float2 centered = uv - float2(0.5);
        float edgeDist = length(centered * float2(1.0, 1.0)) * 2.0;
        float rim = smoothstep(0.45, 1.02, edgeDist);
        float fresnel = pow(rim, 2.1);

        float dLight = length(uv - lightPos);
        float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.4);

        // Subtle chromatic caustic rim band (emerald / cyan dispersion)
        float chroma = sin((uv.x + uv.y) * 9.0 + refractionStrength * 1.8) * 0.5 + 0.5;
        half3 caustic = mix(half3(0.06, 0.72, 0.50), half3(0.05, 0.65, 0.91), chroma);

        half3 base = mix(half3(0.98, 0.99, 0.99), half3(0.07, 0.11, 0.09), isDark);
        half3 rgb = mix(base, caustic, fresnel * 0.28 * refractionStrength);
        rgb += half3(1.0, 1.0, 1.0) * (spec * (isDark > 0.5 ? 0.24 : 0.42) + fresnel * 0.14);
        float alpha = mix(isDark > 0.5 ? 0.68 : 0.72, isDark > 0.5 ? 0.88 : 0.90, fresnel);
        return half4(clamp(rgb, 0.0, 1.0) * alpha, alpha);
    }
"""

private val surfaceEffect: RuntimeEffect? by lazy {
    runCatching { RuntimeEffect.makeForShader(STARX_LIQUID_SKSL_SURFACE) }.getOrNull()
}

actual fun currentOpticalBackendInfo(): OpticalBackendInfo =
    if (surfaceEffect != null) {
        OpticalBackendInfo(
            backendName = "Skia SKSL RuntimeEffect",
            supportsLiveRefraction = true,
            supportsBackdropBlur = true,
            minApiNote = "JVM Skiko (Windows/Linux/macOS)"
        )
    } else {
        OpticalBackendInfo(
            backendName = "Compose Layered Canvas Fallback",
            supportsLiveRefraction = false,
            supportsBackdropBlur = false,
            minApiNote = "SKSL unavailable"
        )
    }

@Composable
actual fun StarXGlassSurface(
    modifier: Modifier,
    variant: StarXLiquidVariant,
    shape: Shape,
    borderWidth: Dp,
    lightAngle: Offset,
    refractionStrength: Float,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val effect = surfaceEffect

    if (effect == null || env.reducedTransparency || variant == StarXLiquidVariant.SOLID || !env.qualityTier.supportsRefraction) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
        return
    }

    var size by remember { mutableStateOf(IntSize.Zero) }
    val rim = Brush.linearGradient(
        colors = listOf(colors.glassRimHighlight, colors.accent.copy(alpha = 0.26f), colors.glassRimShadow)
    )

    Box(
        modifier = modifier
            .onSizeChanged { size = it }
            .clip(shape)
            .drawWithContent {
                if (size.width > 0 && size.height > 0) {
                    val builder = RuntimeShaderBuilder(effect).apply {
                        uniform("resolution", size.width.toFloat(), size.height.toFloat())
                        uniform("lightPos", lightAngle.x, lightAngle.y)
                        uniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
                        uniform("isDark", if (colors.isDark) 1f else 0f)
                    }
                    drawRect(brush = ShaderBrush(builder.makeShader()))
                }
                drawContent()
            }
            .background(
                if (variant == StarXLiquidVariant.TINTED) colors.accent.copy(alpha = 0.14f)
                else androidx.compose.ui.graphics.Color.Transparent
            )
            .border(borderWidth, rim, shape),
        content = content
    )
}
