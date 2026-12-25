package com.starxflow.designsystem.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import org.jetbrains.skia.FilterTileMode
import org.jetbrains.skia.Image as SkImage
import org.jetbrains.skia.ImageFilter
import org.jetbrains.skia.Paint
import org.jetbrains.skia.RuntimeEffect
import org.jetbrains.skia.RuntimeShaderBuilder
import org.jetbrains.skia.Surface

/**
 * Cached live backdrop pair (sharp + soft blurred) published by the Desktop window backdrop canvas
 * ONLY when size/theme/scene invalidates — zero continuous idle re-blurring!
 */
data class DesktopBackdropImages(
    val sharp: SkImage,
    val soft: SkImage,
    val widthPx: Int,
    val heightPx: Int
)

val LocalDesktopBackdropImages = compositionLocalOf<DesktopBackdropImages?> { null }

/**
 * Generates an emerald/cyan/amber spatial backdrop scene pair cached until dimensions or mode change.
 * Feeds true pixel-space refraction into every floating `StarXGlassSurface` across Desktop windows.
 */
fun buildDesktopSpatialBackdrop(widthPx: Int, heightPx: Int, isDark: Boolean, busyPattern: Boolean = false): DesktopBackdropImages {
    val w = widthPx.coerceAtLeast(64)
    val h = heightPx.coerceAtLeast(64)
    val surf = Surface.makeRasterN32Premul(w, h)
    val c = surf.canvas
    if (isDark) {
        c.clear(org.jetbrains.skia.Color.makeRGB(7, 10, 9))
    } else {
        c.clear(org.jetbrains.skia.Color.makeRGB(242, 246, 244))
    }
    val paint = Paint().apply { isAntiAlias = true }

    // Organic chromatic ambient fields (emerald, spatial cyan, teal, subtle amber warmth)
    val orbs = if (isDark) {
        listOf(
            Triple(0.14f, 0.22f, org.jetbrains.skia.Color.makeARGB(96, 16, 185, 129)),
            Triple(0.84f, 0.16f, org.jetbrains.skia.Color.makeARGB(78, 14, 165, 233)),
            Triple(0.28f, 0.86f, org.jetbrains.skia.Color.makeARGB(66, 20, 184, 166)),
            Triple(0.76f, 0.78f, org.jetbrains.skia.Color.makeARGB(54, 245, 158, 11))
        )
    } else {
        listOf(
            Triple(0.14f, 0.22f, org.jetbrains.skia.Color.makeARGB(72, 16, 185, 129)),
            Triple(0.84f, 0.16f, org.jetbrains.skia.Color.makeARGB(64, 14, 165, 233)),
            Triple(0.28f, 0.86f, org.jetbrains.skia.Color.makeARGB(56, 20, 184, 166)),
            Triple(0.76f, 0.78f, org.jetbrains.skia.Color.makeARGB(48, 245, 158, 11))
        )
    }
    val maxR = maxOf(w, h) * 0.52f
    for ((fx, fy, col) in orbs) {
        paint.shader = org.jetbrains.skia.Shader.makeRadialGradient(
            x = w * fx,
            y = h * fy,
            r = maxR,
            colors = intArrayOf(col, org.jetbrains.skia.Color.makeARGB(0, 0, 0, 0))
        )
        c.drawPaint(paint)
    }
    paint.shader = null

    if (busyPattern) {
        val barColors = intArrayOf(
            org.jetbrains.skia.Color.makeARGB(130, 16, 185, 129),
            org.jetbrains.skia.Color.makeARGB(115, 14, 165, 233),
            org.jetbrains.skia.Color.makeARGB(110, 245, 158, 11),
            org.jetbrains.skia.Color.makeARGB(120, 20, 184, 166)
        )
        var i = 0
        var x = -20f
        while (x < w + 60f) {
            paint.color = barColors[i % barColors.size]
            c.drawRect(org.jetbrains.skia.Rect.makeXYWH(x, 0f, 30f, h.toFloat()), paint)
            x += 82f
            i++
        }
    }

    val sharp = surf.makeImageSnapshot()

    // Half-resolution Gaussian blur pass for fast GPU refraction core sampling
    val softW = (w / 2).coerceAtLeast(32)
    val softH = (h / 2).coerceAtLeast(32)
    val softSurf = Surface.makeRasterN32Premul(softW, softH)
    val blurPaint = Paint().apply {
        imageFilter = ImageFilter.makeBlur(10f, 10f, FilterTileMode.CLAMP)
    }
    softSurf.canvas.drawImageRect(
        sharp,
        org.jetbrains.skia.Rect.makeWH(w.toFloat(), h.toFloat()),
        org.jetbrains.skia.Rect.makeWH(softW.toFloat(), softH.toFloat()),
        org.jetbrains.skia.SamplingMode.LINEAR,
        blurPaint,
        false
    )
    // Upscale back to full coordinate space via a thin wrapper or let shader sample soft at scaled matrix
    val fullSoftSurf = Surface.makeRasterN32Premul(w, h)
    fullSoftSurf.canvas.drawImageRect(
        softSurf.makeImageSnapshot(),
        org.jetbrains.skia.Rect.makeWH(softW.toFloat(), softH.toFloat()),
        org.jetbrains.skia.Rect.makeWH(w.toFloat(), h.toFloat()),
        org.jetbrains.skia.SamplingMode.LINEAR,
        null,
        false
    )
    return DesktopBackdropImages(sharp = sharp, soft = fullSoftSurf.makeImageSnapshot(), widthPx = w, heightPx = h)
}

private val desktopBackdropEffect: RuntimeEffect? by lazy {
    runCatching { RuntimeEffect.makeForShader(StarXLiquidShaderSource.DESKTOP_BACKDROP_REFRACTION_SKSL) }.getOrNull()
}

private val desktopSurfaceOnlySksl = """
    uniform float2 resolution;
    uniform float2 lightPos;
    uniform float refractionStrength;
    uniform float isDark;

    half4 main(float2 fragCoord) {
        float2 uv = fragCoord / max(resolution, float2(1.0));
        float2 centered = uv - float2(0.5);
        float edgeDist = length(centered) * 2.0;
        float rim = smoothstep(0.45, 1.02, edgeDist);
        float fresnel = pow(rim, 2.1);
        float dLight = length(uv - lightPos);
        float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.4);
        float chroma = sin((uv.x + uv.y) * 9.0 + refractionStrength * 1.8) * 0.5 + 0.5;
        half3 caustic = mix(half3(0.06, 0.72, 0.50), half3(0.05, 0.65, 0.91), chroma);
        half3 base = mix(half3(0.98, 0.99, 0.99), half3(0.065, 0.10, 0.085), isDark);
        half3 rgb = mix(base, caustic, fresnel * 0.24 * refractionStrength);
        rgb += half3(1.0, 1.0, 1.0) * (spec * (isDark > 0.5 ? 0.18 : 0.34) + fresnel * 0.16);
        float alpha = mix(isDark > 0.5 ? 0.78 : 0.80, isDark > 0.5 ? 0.92 : 0.94, fresnel);
        return half4(clamp(rgb, 0.0, 1.0) * alpha, alpha);
    }
"""

private val desktopFallbackEffect: RuntimeEffect? by lazy {
    runCatching { RuntimeEffect.makeForShader(desktopSurfaceOnlySksl) }.getOrNull()
}

actual fun currentOpticalBackendInfo(): OpticalBackendInfo =
    if (desktopBackdropEffect != null) {
        OpticalBackendInfo(
            backendName = "Skia SKSL Live Backdrop Refraction",
            supportsLiveRefraction = true,
            supportsBackdropBlur = true,
            minApiNote = "JVM Skiko (Windows/Linux/macOS GPU/CPU)"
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
    cornerRadiusDp: Dp,
    borderWidth: Dp,
    lightAngle: Offset,
    refractionStrength: Float,
    morphProgress: Float,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val backdrop = LocalDesktopBackdropImages.current
    val effect = desktopBackdropEffect
    val fallbackEff = desktopFallbackEffect
    val density = LocalDensity.current
    val cornerRadiusPx = with(density) { cornerRadiusDp.toPx() }

    if (env.reducedTransparency || variant == StarXLiquidVariant.SOLID || !env.qualityTier.supportsRefraction) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
        return
    }

    var size by remember { mutableStateOf(IntSize.Zero) }
    var originInRoot by remember { mutableStateOf(Offset.Zero) }
    val rim = Brush.linearGradient(
        colors = listOf(colors.glassRimHighlight, colors.accent.copy(alpha = 0.28f), colors.glassRimShadow)
    )
    val variantMode = when (variant) {
        StarXLiquidVariant.CLEAR -> 1f
        StarXLiquidVariant.TINTED -> 2f
        StarXLiquidVariant.SPATIAL -> 3f
        else -> 0f
    }

    Box(
        modifier = modifier
            .onGloballyPositioned { coords ->
                size = coords.size
                originInRoot = coords.positionInRoot()
            }
            .clip(shape)
            .border(borderWidth, rim, shape)
    ) {
        // Separated optical backdrop layer — NEVER blurs or distorts foreground children
        Box(
            modifier = Modifier
                .matchParentSize()
                .drawWithContent {
                    if (size.width > 0 && size.height > 0) {
                        if (effect != null && backdrop != null) {
                            val builder = RuntimeShaderBuilder(effect).apply {
                                child("backdrop", backdrop.sharp.makeShader())
                                child("backdropSoft", backdrop.soft.makeShader())
                                uniform("surfaceOrigin", originInRoot.x, originInRoot.y)
                                uniform("surfaceSize", size.width.toFloat(), size.height.toFloat())
                                uniform("cornerRadius", cornerRadiusPx)
                                uniform("lightPos", lightAngle.x, lightAngle.y)
                                uniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
                                uniform("morphProgress", morphProgress.coerceIn(0f, 1f))
                                uniform("isDark", if (colors.isDark) 1f else 0f)
                                uniform("variantMode", variantMode)
                            }
                            drawRect(brush = ShaderBrush(builder.makeShader()))
                        } else if (fallbackEff != null) {
                            val builder = RuntimeShaderBuilder(fallbackEff).apply {
                                uniform("resolution", size.width.toFloat(), size.height.toFloat())
                                uniform("lightPos", lightAngle.x, lightAngle.y)
                                uniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
                                uniform("isDark", if (colors.isDark) 1f else 0f)
                            }
                            drawRect(brush = ShaderBrush(builder.makeShader()))
                        }
                    }
                }
                .background(
                    if (variant == StarXLiquidVariant.TINTED) colors.accent.copy(alpha = 0.08f)
                    else Color.Transparent
                )
        )
        content()
    }
}
