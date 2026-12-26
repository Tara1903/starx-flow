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
 * Shared single-source-of-truth SKSL / AGSL volumetric optical shader math (StarX Liquid vNext).
 *
 * Calibrated to owner normalized preferences (`100% transmission / 57% thickness / 70% refraction / 35% reflection`):
 * - Neutral obsidian/quartz tinting (NO mint/cyan wash across chrome!).
 * - Rounded-rectangle SDF (`sdRoundBox`) with smooth-union morph capability (`smin`).
 * - Subtle outer-bevel RGB dispersion clamped conservatively (never rainbow fringe).
 * - Soft grazing Fresnel specular rim (`alpha 0.22–0.32` dark, `0.36–0.48` light).
 * - Stylized caustic luminance arc on `SCULPTED` orbs/focal pills (`variantMode == 4.0`).
 * - Foreground glyphs ALWAYS composite AFTER optical displacement — 100% razor sharp!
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
        uniform float variantMode; // 0=frosted, 1=clear, 2=tinted, 3=spatial, 4=sculpted

        float sdRoundBox(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
        }

        float smin(float a, float b, float k) {
            float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
            return mix(b, a, h) - k * h * (1.0 - h);
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(surfaceSize, float2(2.0)) * 0.5;
            float2 p = fragCoord - halfSize;
            float effRadius = clamp(cornerRadius + morphProgress * 5.0, 2.0, min(halfSize.x, halfSize.y));
            float d = sdRoundBox(p, halfSize, effRadius);
            if (morphProgress > 0.01) {
                float dBlob = length(p) - min(halfSize.x, halfSize.y) * 0.92;
                d = smin(d, dBlob, 10.0 * morphProgress);
            }

            float bezelWidth = clamp(min(halfSize.x, halfSize.y) * 0.34, 11.0, 22.0);
            float bezel = smoothstep(-bezelWidth, 0.0, d);
            float2 grad = normalize(p + float2(0.0001));

            float2 winCoord = surfaceOrigin + fragCoord;
            half3 refracted;
            if (bezel <= 0.002) {
                refracted = backdropSoft.eval(winCoord).rgb;
            } else {
                float shift = pow(bezel, 1.45) * 9.5 * refractionStrength;
                half4 coreR = backdropSoft.eval(winCoord + grad * shift * 1.10);
                half4 coreG = backdropSoft.eval(winCoord + grad * shift * 0.98);
                half4 coreB = backdropSoft.eval(winCoord + grad * shift * 0.86);
                half4 edgeR = backdrop.eval(winCoord + grad * shift * 1.16);
                half4 edgeG = backdrop.eval(winCoord + grad * shift * 1.00);
                half4 edgeB = backdrop.eval(winCoord + grad * shift * 0.84);
                half3 softSample = half3(coreR.r, coreG.g, coreB.b);
                half3 crispRim = half3(edgeR.r, edgeG.g, edgeB.b);
                refracted = mix(softSample, crispRim, half(pow(bezel, 1.3) * 0.72));
            }

            float2 uv = fragCoord / max(surfaceSize, float2(1.0));
            float dLight = length(uv - lightPos);
            float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.4);
            float fresnel = pow(bezel, 2.3);

            // Calm neutral obsidian / cool porcelain quartz tints (NO green wash!)
            half3 neutralTint = mix(half3(0.965, 0.976, 0.988), half3(0.086, 0.105, 0.136), half(isDark));
            half3 accentTint = mix(half3(0.88, 0.94, 0.92), half3(0.05, 0.17, 0.14), half(isDark));
            half accentMix = variantMode == 2.0 ? half(0.45) : half(0.0);
            half3 tint = mix(neutralTint, accentTint, accentMix);

            float coreMix = variantMode == 1.0 ? 0.24 : (variantMode == 4.0 ? 0.36 : (variantMode == 3.0 ? 0.56 : 0.74));
            float rimMix = variantMode == 1.0 ? 0.12 : 0.30;
            half3 result = mix(refracted, tint, half(mix(coreMix, rimMix, bezel)));

            // Subtle directional caustic arc reserved for Sculpted / edge highlight
            float causticWeight = variantMode == 4.0 ? 0.18 : 0.05;
            float causticPhase = sin((uv.x * 4.5 + uv.y * 3.8) + morphProgress * 3.14159) * 0.5 + 0.5;
            half3 caustic = mix(half3(0.42, 0.80, 0.78), half3(0.56, 0.78, 0.98), half(causticPhase));
            result = mix(result, caustic, half(fresnel * causticWeight * clamp(refractionStrength, 0.0, 1.5)));

            float specWeight = isDark > 0.5 ? 0.12 : 0.18;
            float rimWeight = isDark > 0.5 ? 0.16 : 0.22;
            result += half3(0.96, 0.98, 1.0) * half(spec * specWeight + fresnel * rimWeight);

            return half4(clamp(result, half3(0.0), half3(1.0)), half(1.0));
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
            float bezel = smoothstep(-32.0, 0.0, d);
            float2 normal = normalize(p + float2(0.0001));

            float disp = pow(bezel, 1.45) * refractionStrength * 5.6;
            half4 refracted = half4(
                content.eval(clamp(fragCoord + normal * disp * 1.12, float2(0.0), resolution)).r,
                content.eval(clamp(fragCoord + normal * disp * 1.00, float2(0.0), resolution)).g,
                content.eval(clamp(fragCoord + normal * disp * 0.88, float2(0.0), resolution)).b,
                content.eval(clamp(fragCoord + normal * disp * 1.00, float2(0.0), resolution)).a
            );

            float2 uv = fragCoord / max(resolution, float2(1.0));
            float dLight = length(uv - lightPos);
            float spec = pow(max(0.0, 1.0 - dLight * 1.5), 3.3);
            float fresnel = pow(bezel, 2.3);

            half3 tint = mix(half3(0.965, 0.976, 0.988), half3(0.082, 0.102, 0.132), isDark);
            half3 result = mix(refracted.rgb, tint, mix(0.64, 0.24, bezel));
            result += half3(0.95, 0.97, 1.0) * (spec * (isDark > 0.5 ? 0.13 : 0.24) + fresnel * 0.16);
            return half4(clamp(result, 0.0, 1.0), 1.0);
        }
    """
}

/**
 * Tracks active concurrent focal optical surfaces (target cap: 2 per frame).
 */
object StarXOpticalBudgetTracker {
    @Volatile var activeFocalLayers: Int = 0
}

/**
 * Adaptive quality controller monitoring measured frame render durations.
 * Automatically steps down under sustained frame pressure; pauses decorative rendering when idle.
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
        effectiveTier = tier
        resetSamples()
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
                    effectiveTier = when (effectiveTier) {
                        StarXQualityTier.ULTRA -> StarXQualityTier.HIGH
                        StarXQualityTier.HIGH, StarXQualityTier.CUSTOM -> StarXQualityTier.BALANCED
                        StarXQualityTier.BALANCED -> StarXQualityTier.EFFICIENCY
                        StarXQualityTier.EFFICIENCY -> StarXQualityTier.EFFICIENCY
                    }
                    stepDownCount++
                    resetSamples()
                }
                p95FrameMs < targetFrameBudgetMs * 0.72f && effectiveTier.ordinal > userCapTier.ordinal -> {
                    val next = (effectiveTier.ordinal - 1).coerceAtLeast(userCapTier.ordinal)
                    effectiveTier = StarXQualityTier.entries[next]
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

@Stable
class StarXPointerLightState(initial: Offset = Offset(0.24f, 0.16f)) {
    var value by mutableStateOf(initial)
}

val LocalStarXPointerLight = compositionLocalOf { Offset(0.25f, 0.18f) }
val LocalStarXPointerLightState = compositionLocalOf<StarXPointerLightState?> { null }
val LocalStarXQualityController = compositionLocalOf<StarXAdaptiveQualityController?> { null }
