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
import org.jetbrains.skia.Matrix33
import org.jetbrains.skia.Paint
import org.jetbrains.skia.RuntimeEffect
import org.jetbrains.skia.RuntimeShaderBuilder
import org.jetbrains.skia.SamplingMode
import org.jetbrains.skia.Shader as SkShader
import org.jetbrains.skia.Surface

/**
 * Cached live backdrop pair (sharp + blurred) WITH pre-built Skia `Shader` handles!
 * Downsamples `soft` to 1/4 res (16x smaller VRAM footprint) with linear Matrix33 scaling,
 * and caches `sharp` + `sharpShader` + `softShader` ONCE per resize/theme/scene change
 * (ZERO per-frame `makeShader()` allocations or texture re-uploads!).
 */
data class DesktopBackdropImages(
    val sharp: SkImage,
    val soft: SkImage,
    val sharpShader: SkShader,
    val softShader: SkShader,
    val widthPx: Int,
    val heightPx: Int
)

val LocalDesktopBackdropImages = compositionLocalOf<DesktopBackdropImages?> { null }

/**
 * Generates an emerald/cyan/amber spatial backdrop scene pair cached until dimensions or mode change.
 * When `busyPattern` is false, renders sharp at 1/2 resolution (indistinguishable for smooth ambient orbs,
 * 4x faster upload). When `busyPattern` is true, renders full resolution so stripes stay razor sharp!
 */
fun buildDesktopSpatialBackdrop(widthPx: Int, heightPx: Int, isDark: Boolean, busyPattern: Boolean = false): DesktopBackdropImages {
    val w = widthPx.coerceAtLeast(64)
    val h = heightPx.coerceAtLeast(64)
    val sharpScale = if (busyPattern) 1f else 0.5f
    val rw = (w * sharpScale).toInt().coerceAtLeast(64)
    val rh = (h * sharpScale).toInt().coerceAtLeast(64)

    val surf = Surface.makeRasterN32Premul(rw, rh)
    val c = surf.canvas
    c.clear(
        if (isDark) org.jetbrains.skia.Color.makeRGB(7, 10, 9)
        else org.jetbrains.skia.Color.makeRGB(242, 246, 244)
    )
    val paint = Paint().apply { isAntiAlias = true }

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
    val maxR = maxOf(rw, rh) * 0.52f
    for ((fx, fy, col) in orbs) {
        paint.shader = SkShader.makeRadialGradient(
            x = rw * fx,
            y = rh * fy,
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
        while (x < rw + 60f) {
            paint.color = barColors[i % barColors.size]
            c.drawRect(org.jetbrains.skia.Rect.makeXYWH(x, 0f, 30f, rh.toFloat()), paint)
            x += 82f
            i++
        }
    }

    val sharp = surf.makeImageSnapshot()
        val sharpShader = sharp.makeShader(
            FilterTileMode.CLAMP,
            FilterTileMode.CLAMP,
            SamplingMode.LINEAR,
            if (sharpScale != 1f) Matrix33.makeScale(w.toFloat() / rw.toFloat(), h.toFloat() / rh.toFloat()) else null
        )

        val softW = (w / 4).coerceAtLeast(32)
        val softH = (h / 4).coerceAtLeast(32)
        val soft = Surface.makeRasterN32Premul(softW, softH).use { softSurf ->
            ImageFilter.makeBlur(4.5f, 4.5f, FilterTileMode.CLAMP).use { blurFilter ->
                Paint().apply { imageFilter = blurFilter }.use { blurPaint ->
                    softSurf.canvas.drawImageRect(
                        sharp,
                        org.jetbrains.skia.Rect.makeWH(rw.toFloat(), rh.toFloat()),
                        org.jetbrains.skia.Rect.makeWH(softW.toFloat(), softH.toFloat()),
                        SamplingMode.LINEAR,
                        blurPaint,
                        false
                    )
                }
            }
            softSurf.makeImageSnapshot()
        }
        val softShader = soft.makeShader(
            FilterTileMode.CLAMP,
            FilterTileMode.CLAMP,
            SamplingMode.LINEAR,
            Matrix33.makeScale(w.toFloat() / softW.toFloat(), h.toFloat() / softH.toFloat())
        )

        return DesktopBackdropImages(
            sharp = sharp,
            soft = soft,
            sharpShader = sharpShader,
            softShader = softShader,
            widthPx = w,
            heightPx = h
        )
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
            backendName = "Skia SKSL Live Backdrop Refraction (cached shader)",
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

    if (env.reducedTransparency || env.highContrast || variant == StarXLiquidVariant.SOLID || !env.qualityTier.supportsRefraction) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
        return
    }

    var size by remember { mutableStateOf(IntSize.Zero) }
    var originInRoot by remember { mutableStateOf(Offset.Zero) }
    val rim = remember(colors.glassRimHighlight, colors.accent, colors.glassRimShadow) {
        Brush.linearGradient(
            colors = listOf(colors.glassRimHighlight, colors.accent.copy(alpha = 0.28f), colors.glassRimShadow)
        )
    }
    val variantMode = when (variant) {
        StarXLiquidVariant.CLEAR -> 1f
        StarXLiquidVariant.TINTED -> 2f
        StarXLiquidVariant.SPATIAL -> 3f
        else -> 0f
    }

    val cachedSkShaderAndBrush = remember(
        backdrop, size, originInRoot, cornerRadiusPx, lightAngle,
        refractionStrength, morphProgress, colors.isDark, variantMode
    ) {
        val shader = if (size.width <= 0 || size.height <= 0) null
        else if (effect != null && backdrop != null) {
            RuntimeShaderBuilder(effect).apply {
                child("backdrop", backdrop.sharpShader)
                child("backdropSoft", backdrop.softShader)
                uniform("surfaceOrigin", originInRoot.x, originInRoot.y)
                uniform("surfaceSize", size.width.toFloat(), size.height.toFloat())
                uniform("cornerRadius", cornerRadiusPx)
                uniform("lightPos", lightAngle.x, lightAngle.y)
                uniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
                uniform("morphProgress", morphProgress.coerceIn(0f, 1f))
                uniform("isDark", if (colors.isDark) 1f else 0f)
                uniform("variantMode", variantMode)
            }.use { it.makeShader() }
        } else if (fallbackEff != null) {
            RuntimeShaderBuilder(fallbackEff).apply {
                uniform("resolution", size.width.toFloat(), size.height.toFloat())
                uniform("lightPos", lightAngle.x, lightAngle.y)
                uniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
                uniform("isDark", if (colors.isDark) 1f else 0f)
            }.use { it.makeShader() }
        } else null
        shader?.let { it to ShaderBrush(it) }
    }
    androidx.compose.runtime.DisposableEffect(cachedSkShaderAndBrush) {
        val handle = cachedSkShaderAndBrush?.first
        onDispose { handle?.close() }
    }

    Box(
        modifier = modifier
            .onGloballyPositioned { coords ->
                if (size != coords.size) size = coords.size
                val nextOrigin = coords.positionInRoot()
                if (originInRoot != nextOrigin) originInRoot = nextOrigin
            }
            .clip(shape)
            .border(borderWidth, rim, shape)
    ) {
        Box(
            modifier = Modifier
                .matchParentSize()
                .drawWithContent {
                    val brush = cachedSkShaderAndBrush?.second
                    if (brush != null) drawRect(brush = brush)
                    drawContent()
                }
                .background(
                    if (variant == StarXLiquidVariant.TINTED) colors.accent.copy(alpha = 0.10f)
                    else Color.Transparent
                )
        )
        content()
    }
}
