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
 * Shared single-source-of-truth SKSL / AGSL volumetric optical shader math — StarX Liquid V5.
 *
 * Key physics upgrades over V4:
 * - **Exact analytical `sdRoundBox` normal** (replaces radial `normalize(p)` so wide docks and
 *   tall panels refract perpendicularly across curved edges instead of pulling sideways!).
 * - **Proportional Snell-inspired curved bevel** (`6–14px` scaled to surface radius — kills thick
 *   cloudy metallic soap-dish rim!).
 * - **Single-pass 3-tap dispersion + `1.22x` saturation boost** (50% fewer GPU fetches than V4's
 *   6-tap shader, alive glass transmission without rainbow fringing or muddy grey cast!).
 * - **High transmission balance** matching owner prefs (`100 / 57 / 70 / 35`): `CLEAR` lets 91%
 *   of the refracted scene through; `FROSTED` lets 54–64% through with crisp foreground typography!
 * - **Sub-pixel directional specular catch-light + subtle opposite bounce** (zero heavy white border!).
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

        float2 sdRoundBoxNormal(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            float2 outer = max(q, float2(0.0));
            float outerLen = length(outer);
            float2 s = float2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
            if (outerLen > 0.001) {
                return s * (outer / outerLen);
            }
            return q.x > q.y ? float2(s.x, 0.0) : float2(0.0, s.y);
        }

        float smin(float a, float b, float k) {
            float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
            return mix(b, a, h) - k * h * (1.0 - h);
        }

        half3 boostSaturation(half3 c, half amount) {
            half luma = dot(c, half3(0.2126, 0.7152, 0.0722));
            return clamp(mix(half3(luma), c, amount), half3(0.0), half3(1.0));
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(surfaceSize, float2(2.0)) * 0.5;
            float2 p = fragCoord - halfSize;
            float minHalf = min(halfSize.x, halfSize.y);
            float effRadius = clamp(cornerRadius + morphProgress * 4.0, 2.0, minHalf);
            float d = sdRoundBox(p, halfSize, effRadius);
            if (morphProgress > 0.01) {
                float dBlob = length(p) - minHalf * 0.94;
                d = smin(d, dBlob, 8.0 * morphProgress);
            }

            // Proportional Snell lens bezel (razor clean on 60px docks, sculpted on larger glass cards)
            float bezelWidth = clamp(minHalf * 0.24, 6.0, 14.0);
            float t = clamp(-d / max(bezelWidth, 1.0), 0.0, 1.0); // 0 at outer edge, 1 flat interior
            float edge = 1.0 - t;
            float lensCurve = sqrt(max(0.0, 1.0 - t * t)); // spherical lip slope
            float2 n = sdRoundBoxNormal(p, halfSize, effRadius);

            float2 winCoord = surfaceOrigin + fragCoord;
            float strength = clamp(refractionStrength, 0.0, 1.8);
            half3 refracted;

            if (edge <= 0.01) {
                // Interior flat glass: single fast soft sample + vibrancy boost (no muddy grey!)
                half3 flatCol = backdropSoft.eval(winCoord).rgb;
                refracted = boostSaturation(flatCol, half(variantMode == 1.0 ? 1.26 : 1.18));
            } else {
                // Curved lip refraction: 3-tap analytical-normal chromatic bend (50% fewer fetches!)
                float bendPx = lensCurve * 11.5 * strength;
                float disp = (variantMode == 1.0 ? 0.09 : 0.065) * strength;
                float2 offsetR = -n * bendPx * (1.0 + disp);
                float2 offsetG = -n * bendPx;
                float2 offsetB = -n * bendPx * (1.0 - disp);
                half3 sharpSample = half3(
                    backdrop.eval(winCoord + offsetR).r,
                    backdrop.eval(winCoord + offsetG).g,
                    backdrop.eval(winCoord + offsetB).b
                );
                // Smoothly blend crisp edge lens refraction into soft interior blur
                half3 softCenter = backdropSoft.eval(winCoord - n * (bendPx * 0.35)).rgb;
                half crispBlend = half(smoothstep(0.05, 0.85, edge) * (variantMode == 1.0 ? 0.92 : 0.68));
                refracted = boostSaturation(mix(softCenter, sharpSample, crispBlend), half(1.24));
            }

            float2 uv = fragCoord / max(surfaceSize, float2(1.0));
            float2 lightDir = normalize(lightPos - float2(0.5) + float2(0.0001));
            float alignKey = max(0.0, dot(n, lightDir));
            float alignBounce = max(0.0, dot(n, -lightDir));

            // Razor-thin outer optical edge catch-light (1px..2px optical line, NOT thick milky bevel!)
            float hairline = smoothstep(-1.9, -0.2, d);
            float softGlow = pow(edge, 3.2);
            float dLight = length(uv - lightPos);
            float surfaceSheen = pow(max(0.0, 1.0 - dLight * 1.45), 3.6);

            // Clean neutral obsidian / cool glacial porcelain tinting (zero neon green wash!)
            half3 neutralTint = mix(half3(0.955, 0.972, 0.990), half3(0.068, 0.088, 0.122), half(isDark));
            half3 accentTint = mix(half3(0.86, 0.95, 0.92), half3(0.04, 0.16, 0.13), half(isDark));
            half3 tint = mix(neutralTint, accentTint, variantMode == 2.0 ? half(0.40) : half(0.0));

            // Approved high-transmission opacity balance (100% transparency preference!)
            float coreMix;
            if (variantMode == 1.0) {
                coreMix = isDark > 0.5 ? 0.09 : 0.13;       // CLEAR: ultra-high transmission lens
            } else if (variantMode == 4.0) {
                coreMix = isDark > 0.5 ? 0.16 : 0.22;       // SCULPTED: clear volumetric orb/prism glass
            } else if (variantMode == 3.0) {
                coreMix = isDark > 0.5 ? 0.28 : 0.34;       // SPATIAL: mid-depth architectural pane
            } else {
                coreMix = isDark > 0.5 ? 0.36 : 0.44;       // FROSTED: dock/overlays crisp yet alive!
            }
            float rimTintMix = coreMix * 0.42;
            half3 result = mix(refracted, tint, half(mix(coreMix, rimTintMix, edge * 0.85)));

            // Restrained caustic luminance arc reserved ONLY for SCULPTED Focal Surfaces
            if (variantMode == 4.0) {
                float causticArc = pow(edge, 2.1) * (0.45 + 0.55 * alignBounce);
                float causticWave = sin((uv.x * 5.2 - uv.y * 4.1) + morphProgress * 3.14159) * 0.5 + 0.5;
                half3 causticCol = mix(half3(0.32, 0.84, 0.72), half3(0.48, 0.76, 0.98), half(causticWave));
                result = mix(result, causticCol, half(causticArc * 0.22 * strength));
            }

            // Directional optical rim light: whisper-thin bright top-left key + subtle cool bounce opposite!
            half rimKeyAmt = half(hairline * (0.14 + 0.26 * alignKey) * (isDark > 0.5 ? 0.85 : 1.0));
            half rimBounceAmt = half(hairline * (0.04 + 0.10 * alignBounce));
            half sheenAmt = half(surfaceSheen * (isDark > 0.5 ? 0.055 : 0.11));
            half bevelDepthAmt = half(softGlow * (isDark > 0.5 ? 0.045 : 0.06));
            half3 keyCol = isDark > 0.5 ? half3(0.92, 0.96, 1.0) : half3(1.0, 1.0, 1.0);
            half3 bounceCol = isDark > 0.5 ? half3(0.54, 0.76, 0.86) : half3(0.68, 0.78, 0.88);
            result += keyCol * (rimKeyAmt + sheenAmt + bevelDepthAmt) + bounceCol * rimBounceAmt;

            // Gentle micro dark inner crease along bottom shadow edge gives real physical thickness
            float shadowCrease = hairline * alignBounce * (1.0 - alignKey) * (isDark > 0.5 ? 0.20 : 0.07);
            result *= half(1.0 - shadowCrease);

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

        float2 sdRoundBoxNormal(float2 p, float2 b, float r) {
            float2 q = abs(p) - b + float2(r);
            float2 outer = max(q, float2(0.0));
            float outerLen = length(outer);
            float2 s = float2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
            if (outerLen > 0.001) {
                return s * (outer / outerLen);
            }
            return q.x > q.y ? float2(s.x, 0.0) : float2(0.0, s.y);
        }

        half4 main(float2 fragCoord) {
            float2 halfSize = max(resolution, float2(2.0)) * 0.5;
            float2 p = fragCoord - halfSize;
            float minHalf = min(halfSize.x, halfSize.y);
            float r = clamp(cornerRadius, 2.0, minHalf);
            float d = sdRoundBox(p, halfSize, r);
            float bezelW = clamp(minHalf * 0.24, 6.0, 18.0);
            float t = clamp(-d / max(bezelW, 1.0), 0.0, 1.0);
            float edge = 1.0 - t;
            float lensCurve = sqrt(max(0.0, 1.0 - t * t));
            float2 n = sdRoundBoxNormal(p, halfSize, r);

            float bend = lensCurve * refractionStrength * 8.0;
            float disp = 0.065 * refractionStrength;
            half4 refracted = half4(
                content.eval(clamp(fragCoord - n * bend * (1.0 + disp), float2(0.0), resolution)).r,
                content.eval(clamp(fragCoord - n * bend, float2(0.0), resolution)).g,
                content.eval(clamp(fragCoord - n * bend * (1.0 - disp), float2(0.0), resolution)).b,
                1.0
            );
            half luma = dot(refracted.rgb, half3(0.2126, 0.7152, 0.0722));
            half3 satRgb = clamp(mix(half3(luma), refracted.rgb, half(1.20)), half3(0.0), half3(1.0));

            float2 uv = fragCoord / max(resolution, float2(1.0));
            float2 lightDir = normalize(lightPos - float2(0.5) + float2(0.0001));
            float alignKey = max(0.0, dot(n, lightDir));
            float hairline = smoothstep(-2.0, -0.2, d);
            float sheen = pow(max(0.0, 1.0 - length(uv - lightPos) * 1.45), 3.6);

            half3 tint = mix(half3(0.955, 0.972, 0.990), half3(0.068, 0.088, 0.122), half(isDark));
            half coreMix = half(isDark > 0.5 ? 0.36 : 0.44);
            half3 result = mix(satRgb, tint, coreMix * half(mix(1.0, 0.42, edge)));
            result += half3(0.96, 0.98, 1.0) * half(hairline * (0.14 + 0.24 * alignKey) + sheen * (isDark > 0.5 ? 0.06 : 0.12));
            return half4(clamp(result, half3(0.0), half3(1.0)), half(1.0));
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
