package com.starxflow.designsystem.glass

import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant

/**
 * AGSL RuntimeShader (Android 13+ / API 33+) implementing optical lens thickness,
 * radial refraction UV offset, subtle chromatic RGB dispersion, Fresnel rim & directional specular highlight.
 */
const val STARX_LIQUID_AGSL_SHADER = """
    uniform shader content;
    uniform float2 resolution;
    uniform float2 lightPos;
    uniform float refractionStrength;
    uniform float isDark;

    float sdRoundBox(float2 p, float2 b, float r) {
        float2 q = abs(p) - b + float2(r);
        return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
    }

    half4 main(float2 fragCoord) {
        float2 halfSize = max(resolution, float2(2.0)) * 0.5;
        float2 p = fragCoord - halfSize;
        float radius = min(24.0, min(halfSize.x, halfSize.y));
        float d = sdRoundBox(p, halfSize, radius);
        float bezel = smoothstep(-38.0, 0.0, d);
        float2 normal = normalize(p + float2(0.0001));

        // Chromatic lens dispersion smoothly following rounded-rect SDF bezel
        float disp = pow(bezel, 1.45) * refractionStrength * 6.0;
        float2 rCoord = clamp(fragCoord + normal * disp * 1.15, float2(0.0), resolution);
        float2 gCoord = clamp(fragCoord + normal * disp * 0.92, float2(0.0), resolution);
        float2 bCoord = clamp(fragCoord + normal * disp * 0.68, float2(0.0), resolution);

        half4 refracted = half4(
            content.eval(rCoord).r,
            content.eval(gCoord).g,
            content.eval(bCoord).b,
            content.eval(gCoord).a
        );

        float2 uv = fragCoord / max(resolution, float2(1.0));
        float dLight = length(uv - lightPos);
        float spec = pow(max(0.0, 1.0 - dLight * 1.5), 3.2);
        float fresnel = pow(bezel, 2.2);

        half3 tint = mix(half3(0.96, 0.99, 0.98), half3(0.055, 0.095, 0.08), isDark);
        half3 result = mix(refracted.rgb, tint, mix(0.46, 0.16, bezel));
        result += half3(0.86, 1.0, 0.94) * (spec * 0.16 + fresnel * 0.18);
        return half4(clamp(result, 0.0, 1.0), max(refracted.a, 0.88));
    }
"""

actual fun currentOpticalBackendInfo(): OpticalBackendInfo = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> OpticalBackendInfo(
        backendName = "Android AGSL RuntimeShader",
        supportsLiveRefraction = true,
        supportsBackdropBlur = true,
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

    if (env.reducedTransparency || variant == StarXLiquidVariant.SOLID || !env.qualityTier.supportsBlur) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
        return
    }

    var boxSize by remember { mutableStateOf(IntSize.Zero) }
    val supportsAgsl = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && env.qualityTier.supportsRefraction

    val effectModifier = if (supportsAgsl && boxSize.width > 0 && boxSize.height > 0) {
        val shader = remember { RuntimeShader(STARX_LIQUID_AGSL_SHADER) }
        Modifier.graphicsLayer {
            shader.setFloatUniform("resolution", boxSize.width.toFloat(), boxSize.height.toFloat())
            shader.setFloatUniform("lightPos", lightAngle.x, lightAngle.y)
            shader.setFloatUniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
            shader.setFloatUniform("isDark", if (colors.isDark) 1f else 0f)
            renderEffect = RenderEffect.createRuntimeShaderEffect(shader, "content").asComposeRenderEffect()
        }
    } else {
        Modifier
    }

    val fill = when (variant) {
        StarXLiquidVariant.CLEAR -> colors.glassFillClear
        StarXLiquidVariant.TINTED -> colors.accent.copy(alpha = if (colors.isDark) 0.24f else 0.14f)
        StarXLiquidVariant.SPATIAL -> colors.glassFillRegular.copy(alpha = if (colors.isDark) 0.80f else 0.82f)
        else -> colors.glassFillRegular
    }

    val rim = Brush.linearGradient(
        colors = listOf(colors.glassRimHighlight, colors.accent.copy(alpha = 0.22f), colors.glassRimShadow)
    )

    Box(
        modifier = modifier
            .onSizeChanged { boxSize = it }
            .clip(shape)
            .then(effectModifier)
            .background(fill)
            .border(borderWidth, rim, shape),
        content = content
    )
}
