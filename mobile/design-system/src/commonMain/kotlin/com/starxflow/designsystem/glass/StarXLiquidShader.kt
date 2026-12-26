package com.starxflow.designsystem.glass

import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import com.starxflow.designsystem.tokens.StarXQualityTier

/**
 * Shared single-source-of-truth SKSL/AGSL volumetric optical shader math.
 * Produces rounded-rectangle SDF lens displacement (`sdRoundBox`, eliminating square-corner creases),
 * edge-localized RGB chromatic dispersion, Fresnel rim glow, directional pointer-reactive specular sheen,
 * and frosted interior scrim that guarantees readable text contrast over busy high-contrast backdrops.
 *
 * Notice: strictly applied to the BACKDROP layer behind functional chrome — foreground text/icons
 * inside `StarXGlassSurface` are NEVER warped, refracted, or blurred.
 */
object StarXLiquidShaderSource {
    const val DESKTOP_BACKDROP_REFRACTION_SKSL = """
        uniform shader backdrop;
        uniform shader backdropSoft;
        uniform float2 surfaceOrigin;
        uniform float2 surfaceSize;
        uniform float cornerRadius;
        uniform float2 lightPos;
        uniform float refractionStrength;
        uniform float morphProgress;
        uniform float isDark;
        uniform float variantMode; // 0 = frosted, 1 = clear, 2 = tinted, 3 = spatial

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(surfaceSize, float2(2.0)) * 0.5;
            float2 center = halfSize;
            float2 p = fragCoord - center;
            float effRadius = clamp(cornerRadius + morphProgress * 6.0, 2.0, min(halfSize.x, halfSize.y));
            float d = sdRoundBox(p, halfSize, effRadius);
            float bezelWidth = clamp(min(halfSize.x, halfSize.y) * 0.34, 12.0, 24.0);
            float bezel = smoothstep(-bezelWidth, 0.0, d);
            float2 grad = normalize(p + float2(0.0001));

            // Edge-localized RGB chromatic refraction sampled at true window backdrop coordinates.
            // Fast interior path skips 5 extra texture lookups where bezel == 0 (identical visuals, lower GPU BW).
            float2 winCoord = surfaceOrigin + fragCoord;
            half3 refracted;
            if (bezel <= 0.002) {
                refracted = backdropSoft.eval(winCoord).rgb;
            } else {
                float shift = pow(bezel, 1.45) * 10.5 * refractionStrength;
                half4 coreR = backdropSoft.eval(winCoord + grad * shift * 1.14);
                half4 coreG = backdropSoft.eval(winCoord + grad * shift * 0.94);
                half4 coreB = backdropSoft.eval(winCoord + grad * shift * 0.74);
                half4 edgeR = backdrop.eval(winCoord + grad * shift * 1.24);
                half4 edgeG = backdrop.eval(winCoord + grad * shift * 0.98);
                half4 edgeB = backdrop.eval(winCoord + grad * shift * 0.70);
                half3 softSample = half3(coreR.r, coreG.g, coreB.b);
                half3 crispRim = half3(edgeR.r, edgeG.g, edgeB.b);
                refracted = mix(softSample, crispRim, pow(bezel, 1.25) * 0.72);
            }

            float2 uv = fragCoord / max(surfaceSize, float2(1.0));
            float dLight = length(uv - lightPos);
            float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.3);
            float fresnel = pow(bezel, 2.2);

            half3 baseTint = mix(half3(0.925, 0.948, 0.938), half3(0.052, 0.082, 0.068), isDark);
            half3 emeraldTint = mix(half3(0.66, 0.88, 0.78), half3(0.03, 0.28, 0.19), isDark);
            half3 tint = mix(baseTint, emeraldTint, variantMode == 2.0 ? 0.68 : 0.0);

            // Preserve readability & material separation in both Light and Dark modes
            float coreMix = variantMode == 1.0 ? 0.24 : (variantMode == 3.0 ? 0.50 : 0.66);
            float rimMix = variantMode == 1.0 ? 0.12 : 0.28;
            half3 result = mix(refracted, tint, mix(coreMix, rimMix, bezel));

            // Subtle emerald-cyan caustic rim band
            float causticPhase = sin((uv.x * 5.0 + uv.y * 4.0) + morphProgress * 3.14159) * 0.5 + 0.5;
            half3 caustic = mix(half3(0.06, 0.72, 0.50), half3(0.05, 0.65, 0.91), causticPhase);
            result = mix(result, caustic, fresnel * 0.14 * refractionStrength);

            float specWeight = isDark > 0.5 ? 0.12 : 0.14;
            float rimWeight = isDark > 0.5 ? 0.16 : 0.16;
            result += half3(0.90, 1.0, 0.95) * (spec * specWeight + fresnel * rimWeight);

            return half4(clamp(result, 0.0, 1.0), 1.0);
        }
    """

    const val ANDROID_AGSL_BACKDROP_SHADER = """
        uniform shader content;
        uniform float2 resolution;
        uniform float2 lightPos;
        uniform float refractionStrength;
        uniform float cornerRadius;
        uniform float isDark;

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(resolution, float2(2.0)) * 0.5;
            float2 p = fragCoord - halfSize;
            float r = min(cornerRadius, min(halfSize.x, halfSize.y));
            float d = sdRoundBox(p, halfSize, r);
            float bezel = smoothstep(-40.0, 0.0, d);
            float2 normal = normalize(p + float2(0.0001));

            float disp = pow(bezel, 1.45) * refractionStrength * 6.0;
            half4 refracted = half4(
                content.eval(clamp(fragCoord + normal * disp * 1.16, float2(0.0), resolution)).r,
                content.eval(clamp(fragCoord + normal * disp * 0.94, float2(0.0), resolution)).g,
                content.eval(clamp(fragCoord + normal * disp * 0.72, float2(0.0), resolution)).b,
                content.eval(clamp(fragCoord + normal * disp * 0.94, float2(0.0), resolution)).a
            );

            float2 uv = fragCoord / max(resolution, float2(1.0));
            float dLight = length(uv - lightPos);
            float spec = pow(max(0.0, 1.0 - dLight * 1.5), 3.2);
            float fresnel = pow(bezel, 2.2);

            half3 tint = mix(half3(0.97, 0.99, 0.98), half3(0.055, 0.09, 0.075), isDark);
            half3 result = mix(refracted.rgb, tint, mix(0.62, 0.22, bezel));
            result += half3(0.86, 1.0, 0.94) * (spec * (isDark > 0.5 ? 0.16 : 0.30) + fresnel * 0.20);
            return half4(clamp(result, 0.0, 1.0), 1.0);
        }
    """
}

/**
 * Adaptive quality controller (M03/M26) that monitors measured frame render durations
 * and automatically steps down optical quality under sustained frame pressure so Business OS
 * stays responsive on low/mid-tier hardware without background idle render loops.
 */
@Stable
class StarXAdaptiveQualityController(
    initialCap: StarXQualityTier = StarXQualityTier.HIGH,
    private val targetFrameBudgetMs: Float = 16.67f
) {
    private val samples = FloatArray(30)
    private var sampleCount = 0
    private var cursor = 0

    var userCapTier by mutableStateOf(initialCap)
        private set
    var effectiveTier by mutableStateOf(initialCap)
        private set
    var avgFrameMs by mutableFloatStateOf(0f)
        private set
    var p95FrameMs by mutableFloatStateOf(0f)
        private set
    var stepDownCount by mutableIntStateOf(0)
        private set
    var idleSuspended by mutableStateOf(true)
        private set

    fun setUserCap(tier: StarXQualityTier) {
        userCapTier = tier
        if (effectiveTier.ordinal < tier.ordinal) {
            effectiveTier = tier
        } else {
            effectiveTier = tier
            resetSamples()
        }
    }

    fun setIdle(idle: Boolean) {
        idleSuspended = idle
    }

    fun recordFrameMs(frameMs: Float) {
        if (frameMs <= 0f || frameMs.isNaN()) return
        samples[cursor] = frameMs
        cursor = (cursor + 1) % samples.size
        if (sampleCount < samples.size) sampleCount++

        val active = samples.copyOf(sampleCount)
        active.sort()
        avgFrameMs = active.average().toFloat()
        p95FrameMs = active[((active.size * 0.95f).toInt()).coerceIn(0, active.lastIndex)]

        if (sampleCount >= 18) {
            when {
                p95FrameMs > targetFrameBudgetMs * 1.45f && effectiveTier != StarXQualityTier.EFFICIENCY -> {
                    effectiveTier = StarXQualityTier.entries[(effectiveTier.ordinal + 1).coerceAtMost(StarXQualityTier.entries.lastIndex)]
                    stepDownCount++
                    resetSamples()
                }
                p95FrameMs < targetFrameBudgetMs * 0.72f && effectiveTier.ordinal > userCapTier.ordinal -> {
                    effectiveTier = StarXQualityTier.entries[(effectiveTier.ordinal - 1).coerceAtLeast(userCapTier.ordinal)]
                    resetSamples()
                }
            }
        }
    }

    val estimatedFps: Int
        get() = if (avgFrameMs <= 0.1f) 0 else (1000f / avgFrameMs).toInt().coerceAtMost(240)

    private fun resetSamples() {
        sampleCount = 0
        cursor = 0
    }
}

/**
 * Mutable draw-phase pointer-light holder. Writing [value] during pointer moves ONLY invalidates
 * draw blocks that read it — ZERO full-shell or glass-card recompositions!
 */
@Stable
class StarXPointerLightState(initial: Offset = Offset(0.24f, 0.16f)) {
    var value by mutableStateOf(initial)
}

/**
 * Pointer-light composition local allowing a floating functional layer to share
 * subtle directional specular sheen without triggering full-tree recompositions.
 */
val LocalStarXPointerLight = compositionLocalOf { Offset(0.25f, 0.18f) }
val LocalStarXPointerLightState = compositionLocalOf<StarXPointerLightState?> { null }
val LocalStarXQualityController = compositionLocalOf<StarXAdaptiveQualityController?> { null }
