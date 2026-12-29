package com.starxflow.designsystem.glass

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXWallpaperStyle
import kotlin.math.sin
import org.jetbrains.skia.FilterTileMode
import org.jetbrains.skia.Font
import org.jetbrains.skia.FontMgr
import org.jetbrains.skia.FontStyle
import org.jetbrains.skia.Image as SkImage
import org.jetbrains.skia.ImageFilter
import org.jetbrains.skia.Matrix33
import org.jetbrains.skia.Paint
import org.jetbrains.skia.Rect as SkRect
import org.jetbrains.skia.RuntimeEffect
import org.jetbrains.skia.RuntimeShaderBuilder
import org.jetbrains.skia.SamplingMode
import org.jetbrains.skia.Shader as SkShader
import org.jetbrains.skia.Surface
import org.jetbrains.skia.Typeface

/**
 * Cached live backdrop pair (sharp + smooth Gaussian pre-blurred) WITH pre-built Skia `Shader` handles.
 */
data class DesktopBackdropImages(
    val sharp: SkImage,
    val soft: SkImage,
    val sharpShader: SkShader,
    val softShader: SkShader,
    val widthPx: Int,
    val heightPx: Int
)

class DesktopBackdropContainerState(
    val images: DesktopBackdropImages,
    val originInRoot: State<Offset>
)

val LocalDesktopBackdropImages = compositionLocalOf<DesktopBackdropImages?> { null }
val LocalDesktopBackdropContainer = compositionLocalOf<DesktopBackdropContainerState?> { null }

/**
 * StarX Liquid V3 — Neutral Obsidian Dark & Cool Studio Porcelain Light backdrop generator.
 * Kills V5's cyan-green Light wash and uses genuine smooth Gaussian pre-blur for high-contrast scenes.
 */
fun buildDesktopSpatialBackdrop(
    widthPx: Int,
    heightPx: Int,
    isDark: Boolean,
    busyPattern: Boolean = false,
    isOled: Boolean = false,
    isHighContrast: Boolean = false,
    wallpaperStyle: StarXWallpaperStyle = StarXWallpaperStyle.AMBIENT_POOLS,
    scrim: Float = 0.20f
): DesktopBackdropImages {
    val w = widthPx.coerceAtLeast(64)
    val h = heightPx.coerceAtLeast(64)
    val gradW = (w / 6).coerceIn(96, 240)
    val gradH = (h / 6).coerceIn(60, 150)

    val sharpW = if (busyPattern) (w * 0.5f).toInt().coerceAtLeast(128) else gradW
    val sharpH = if (busyPattern) (h * 0.5f).toInt().coerceAtLeast(72) else gradH
    val softW = if (busyPattern) (w * 0.35f).toInt().coerceAtLeast(128) else gradW
    val softH = if (busyPattern) (h * 0.35f).toInt().coerceAtLeast(72) else gradH

    fun paintAtmospheric(canvas: org.jetbrains.skia.Canvas, cw: Int, ch: Int) {
        val base = when {
            isHighContrast && !isDark -> org.jetbrains.skia.Color.makeRGB(255, 255, 255)
            isOled -> org.jetbrains.skia.Color.makeRGB(0, 0, 0)
            isDark -> org.jetbrains.skia.Color.makeRGB(8, 9, 12)         // #08090C V3 Obsidian
            else -> org.jetbrains.skia.Color.makeRGB(241, 242, 245)      // #F1F2F5 V3 neutral Porcelain
        }
        canvas.clear(base)
        if (isOled || isHighContrast) return

        val intensity = (1f - scrim * 0.55f).coerceIn(0.30f, 1.0f)
        Paint().apply { isAntiAlias = true }.use { paint ->
            if (wallpaperStyle != StarXWallpaperStyle.CALM_NEUTRAL) {
                val diagColors = if (isDark) {
                    intArrayOf(
                        org.jetbrains.skia.Color.makeARGB((28 * intensity).toInt(), 36, 46, 66),
                        org.jetbrains.skia.Color.makeARGB((10 * intensity).toInt(), 11, 13, 18),
                        org.jetbrains.skia.Color.makeARGB((18 * intensity).toInt(), 20, 34, 44)
                    )
                } else {
                    // Cool neutral studio alabaster/silver — ZERO cyan-green wash!
                    intArrayOf(
                        org.jetbrains.skia.Color.makeARGB((70 * intensity).toInt(), 226, 230, 238),
                        org.jetbrains.skia.Color.makeARGB((20 * intensity).toInt(), 241, 242, 245),
                        org.jetbrains.skia.Color.makeARGB((55 * intensity).toInt(), 230, 233, 240)
                    )
                }
                SkShader.makeLinearGradient(0f, 0f, cw.toFloat(), ch.toFloat(), diagColors).use { lg ->
                    paint.shader = lg
                    canvas.drawPaint(paint)
                }
            }

            // Ultra-restrained architectural depth orbs (gives Floating Crystal capsules subtle tonal depth without green tint!)
            val orbs = when {
                wallpaperStyle == StarXWallpaperStyle.CALM_NEUTRAL -> if (isDark) listOf(
                    Triple(0.18f, 0.14f, org.jetbrains.skia.Color.makeARGB((18 * intensity).toInt(), 110, 126, 152)),
                    Triple(0.84f, 0.88f, org.jetbrains.skia.Color.makeARGB((12 * intensity).toInt(), 102, 124, 150))
                ) else listOf(
                    Triple(0.16f, 0.14f, org.jetbrains.skia.Color.makeARGB((32 * intensity).toInt(), 210, 216, 226)),
                    Triple(0.84f, 0.86f, org.jetbrains.skia.Color.makeARGB((28 * intensity).toInt(), 214, 219, 228))
                )
                wallpaperStyle == StarXWallpaperStyle.AURORA_MIST -> if (isDark) listOf(
                    Triple(0.14f, 0.08f, org.jetbrains.skia.Color.makeARGB((38 * intensity).toInt(), 64, 108, 160)),
                    Triple(0.86f, 0.24f, org.jetbrains.skia.Color.makeARGB((26 * intensity).toInt(), 52, 86, 120)),
                    Triple(0.50f, 0.96f, org.jetbrains.skia.Color.makeARGB((24 * intensity).toInt(), 28, 118, 104))
                ) else listOf(
                    Triple(0.14f, 0.10f, org.jetbrains.skia.Color.makeARGB((48 * intensity).toInt(), 202, 214, 232)),
                    Triple(0.88f, 0.24f, org.jetbrains.skia.Color.makeARGB((38 * intensity).toInt(), 214, 222, 235)),
                    Triple(0.52f, 0.96f, org.jetbrains.skia.Color.makeARGB((36 * intensity).toInt(), 210, 222, 232))
                )
                else -> if (isDark) listOf(
                    Triple(0.12f, 0.10f, org.jetbrains.skia.Color.makeARGB((30 * intensity).toInt(), 70, 96, 138)),
                    Triple(0.88f, 0.16f, org.jetbrains.skia.Color.makeARGB((22 * intensity).toInt(), 82, 92, 116)),
                    Triple(0.50f, 0.94f, org.jetbrains.skia.Color.makeARGB((22 * intensity).toInt(), 44, 98, 102)),
                    Triple(0.24f, 0.88f, org.jetbrains.skia.Color.makeARGB((18 * intensity).toInt(), 46, 78, 118))
                ) else listOf(
                    Triple(0.12f, 0.12f, org.jetbrains.skia.Color.makeARGB((44 * intensity).toInt(), 205, 214, 228)),
                    Triple(0.88f, 0.18f, org.jetbrains.skia.Color.makeARGB((34 * intensity).toInt(), 218, 222, 230)),
                    Triple(0.50f, 0.94f, org.jetbrains.skia.Color.makeARGB((34 * intensity).toInt(), 208, 216, 228))
                )
            }
            val maxR = maxOf(cw, ch) * 0.56f
            for ((fx, fy, col) in orbs) {
                SkShader.makeRadialGradient(
                    x = cw * fx,
                    y = ch * fy,
                    r = maxR,
                    colors = intArrayOf(col, org.jetbrains.skia.Color.makeARGB(0, 0, 0, 0))
                ).use { grad ->
                    paint.shader = grad
                    canvas.drawPaint(paint)
                }
            }
            paint.shader = null
        }
    }

    val sharp = Surface.makeRasterN32Premul(sharpW, sharpH).use { surf ->
        val c = surf.canvas
        paintAtmospheric(c, sharpW, sharpH)
        if (wallpaperStyle == StarXWallpaperStyle.ARCHITECTURAL_GRID && !isOled && !busyPattern) {
            Paint().apply {
                isAntiAlias = false
                strokeWidth = 1f
                color = if (isDark) org.jetbrains.skia.Color.makeARGB(10, 210, 220, 238) else org.jetbrains.skia.Color.makeARGB(14, 100, 112, 130)
            }.use { gp ->
                val step = (sharpW / 18).coerceAtLeast(12)
                var x = step
                while (x < sharpW) {
                    c.drawLine(x.toFloat(), 0f, x.toFloat(), sharpH.toFloat(), gp); x += step
                }
                var y = step
                while (y < sharpH) {
                    c.drawLine(0f, y.toFloat(), sharpW.toFloat(), y.toFloat(), gp); y += step
                }
            }
        }
        if (busyPattern) {
            Paint().apply { isAntiAlias = false }.use { paint ->
                val barColors = if (isDark) intArrayOf(
                    org.jetbrains.skia.Color.makeARGB(160, 74, 222, 165),
                    org.jetbrains.skia.Color.makeARGB(150, 124, 196, 250),
                    org.jetbrains.skia.Color.makeARGB(145, 242, 192, 103),
                    org.jetbrains.skia.Color.makeARGB(145, 167, 139, 250)
                ) else intArrayOf(
                    org.jetbrains.skia.Color.makeARGB(135, 6, 118, 89),
                    org.jetbrains.skia.Color.makeARGB(130, 3, 105, 161),
                    org.jetbrains.skia.Color.makeARGB(120, 180, 83, 9),
                    org.jetbrains.skia.Color.makeARGB(125, 109, 40, 217)
                )
                var i = 0
                var x = -12f
                val bw = (sharpW / 28f).coerceAtLeast(16f)
                val step = bw * 2.55f
                while (x < sharpW + 30f) {
                    paint.color = barColors[i % barColors.size]
                    c.drawRect(SkRect.makeXYWH(x, 0f, bw, sharpH.toFloat()), paint)
                    x += step
                    i++
                }
            }
        }
        surf.makeImageSnapshot()
    }

    val soft: SkImage = if (busyPattern) {
        Surface.makeRasterN32Premul(softW, softH).use { softSurf ->
            ImageFilter.makeBlur(6.5f, 6.5f, FilterTileMode.CLAMP).use { blurFilter ->
                Paint().apply { imageFilter = blurFilter }.use { blurPaint ->
                    softSurf.canvas.drawImageRect(
                        sharp,
                        SkRect.makeWH(sharpW.toFloat(), sharpH.toFloat()),
                        SkRect.makeWH(softW.toFloat(), softH.toFloat()),
                        SamplingMode.LINEAR,
                        blurPaint,
                        false
                    )
                }
            }
            softSurf.makeImageSnapshot()
        }
    } else {
        sharp
    }

    val sharpShader = sharp.makeShader(
        FilterTileMode.CLAMP,
        FilterTileMode.CLAMP,
        SamplingMode.LINEAR,
        Matrix33.makeScale(w.toFloat() / sharpW.toFloat(), h.toFloat() / sharpH.toFloat())
    )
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
    try {
        RuntimeEffect.makeForShader(StarXLiquidShaderSource.DESKTOP_BACKDROP_REFRACTION_SKSL)
    } catch (t: Throwable) {
        System.err.println("SKSL_COMPILE_ERROR(backdrop): ${t.message}")
        null
    }
}

private val desktopLiveContentEffect: RuntimeEffect? by lazy {
    try {
        RuntimeEffect.makeForShader(StarXLiquidShaderSource.DESKTOP_LIVE_CONTENT_GLASS_SKSL)
    } catch (t: Throwable) {
        System.err.println("SKSL_COMPILE_ERROR(liveContent): ${t.message}")
        null
    }
}

private val desktopOpticalLabEffect: RuntimeEffect? by lazy {
    try {
        RuntimeEffect.makeForShader(StarXLiquidShaderSource.DESKTOP_OPTICAL_LAB_SKSL)
    } catch (t: Throwable) {
        System.err.println("SKSL_COMPILE_ERROR(opticalLab): ${t.message}")
        null
    }
}

private val desktopSurfaceOnlySksl = """
    uniform float2 resolution;
    uniform float2 lightPos;
    uniform float isDark;

    half4 main(float2 fragCoord) {
        float2 uv = fragCoord / max(resolution, float2(1.0));
        float dLight = length(uv - lightPos);
        float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.4);
        half3 base = mix(half3(0.985, 0.990, 0.998), half3(0.058, 0.066, 0.086), half(isDark));
        half3 rgb = base + half3(0.96, 0.98, 1.0) * half(spec * (isDark > 0.5 ? 0.08 : 0.14));
        half alpha = half(isDark > 0.5 ? 0.86 : 0.92);
        return half4(clamp(rgb, half3(0.0), half3(1.0)) * alpha, alpha);
    }
"""

private val desktopFallbackEffect: RuntimeEffect? by lazy {
    runCatching { RuntimeEffect.makeForShader(desktopSurfaceOnlySksl) }.getOrNull()
}

actual fun currentOpticalBackendInfo(): OpticalBackendInfo =
    if (desktopBackdropEffect != null && desktopLiveContentEffect != null && desktopOpticalLabEffect != null) {
        OpticalBackendInfo(
            backendName = "Skia SKSL V3.1 Live-Content Snell Refraction (IOR 1.50)",
            supportsLiveRefraction = true,
            supportsBackdropBlur = true,
            minApiNote = "JVM Skiko (Windows/Linux/macOS)"
        )
    } else if (desktopBackdropEffect != null) {
        OpticalBackendInfo(
            backendName = "Skia SKSL V3 Backdrop Refraction",
            supportsLiveRefraction = true,
            supportsBackdropBlur = true,
            minApiNote = "JVM Skiko (lab shader fallback)"
        )
    } else {
        OpticalBackendInfo(
            backendName = "Compose Layered Canvas Fallback",
            supportsLiveRefraction = false,
            supportsBackdropBlur = false,
            minApiNote = "SKSL unavailable"
        )
    }

private class DesktopGlassShaderCache(
    val backdropEffect: RuntimeEffect?,
    val fallbackEffect: RuntimeEffect?
) {
    private var builder: RuntimeShaderBuilder? = null
    private var builderBackdrop: DesktopBackdropImages? = null
    private var cachedShader: SkShader? = null
    private var lastKey: Long = 0L
    private var hasKey: Boolean = false
    val paint = Paint()

    fun shaderFor(
        backdrop: DesktopBackdropImages?,
        localOrigin: Offset,
        size: IntSize,
        cornerRadiusPx: Float,
        light: Offset,
        thickness: Float,
        refraction: Float,
        reflection: Float,
        transparency: Float,
        morphProgress: Float,
        isDark: Boolean,
        variantMode: Float
    ): SkShader? {
        if (size.width <= 0 || size.height <= 0) return null
        val qx = (light.x * 48f).toInt() / 48f
        val qy = (light.y * 48f).toInt() / 48f
        val key = computeKey(backdrop, localOrigin, size, cornerRadiusPx, qx, qy, thickness, refraction, reflection, transparency, morphProgress, isDark, variantMode)
        if (hasKey && key == lastKey && cachedShader != null) return cachedShader

        val b = if (backdropEffect != null && backdrop != null) {
            if (builder == null || builderBackdrop !== backdrop) {
                builder?.close()
                builder = RuntimeShaderBuilder(backdropEffect).apply {
                    child("backdrop", backdrop.sharpShader)
                    child("backdropSoft", backdrop.softShader)
                }
                builderBackdrop = backdrop
            }
            builder!!.apply {
                uniform("surfaceOrigin", localOrigin.x, localOrigin.y)
                uniform("surfaceSize", size.width.toFloat(), size.height.toFloat())
                uniform("cornerRadius", cornerRadiusPx)
                uniform("lightPos", qx, qy)
                uniform("thickness", thickness.coerceIn(0f, 1f))
                uniform("refraction", refraction.coerceIn(0f, 1.8f))
                uniform("reflection", reflection.coerceIn(0f, 1f))
                uniform("transparency", transparency.coerceIn(0f, 1f))
                uniform("morphProgress", morphProgress.coerceIn(0f, 1f))
                uniform("isDark", if (isDark) 1f else 0f)
                uniform("variantMode", variantMode)
            }
        } else if (fallbackEffect != null) {
            if (builder == null || builderBackdrop != null) {
                builder?.close()
                builder = RuntimeShaderBuilder(fallbackEffect)
                builderBackdrop = null
            }
            builder!!.apply {
                uniform("resolution", size.width.toFloat(), size.height.toFloat())
                uniform("lightPos", qx, qy)
                uniform("isDark", if (isDark) 1f else 0f)
            }
        } else return null

        cachedShader?.close()
        cachedShader = b.makeShader()
        paint.shader = cachedShader
        lastKey = key
        hasKey = true
        return cachedShader
    }

    private fun computeKey(
        backdrop: DesktopBackdropImages?,
        localOrigin: Offset,
        size: IntSize,
        cornerRadiusPx: Float,
        qx: Float,
        qy: Float,
        thickness: Float,
        refraction: Float,
        reflection: Float,
        transparency: Float,
        morphProgress: Float,
        isDark: Boolean,
        variantMode: Float
    ): Long {
        var h = System.identityHashCode(backdrop).toLong()
        h = 31L * h + localOrigin.x.toInt()
        h = 31L * h + localOrigin.y.toInt()
        h = 31L * h + size.width
        h = 31L * h + size.height
        h = 31L * h + cornerRadiusPx.toBits()
        h = 31L * h + (qx * 48f).toInt()
        h = 31L * h + (qy * 48f).toInt()
        h = 31L * h + (thickness * 50f).toInt()
        h = 31L * h + (refraction * 50f).toInt()
        h = 31L * h + (reflection * 50f).toInt()
        h = 31L * h + (transparency * 50f).toInt()
        h = 31L * h + (morphProgress * 50f).toInt()
        h = 31L * h + if (isDark) 1L else 0L
        h = 31L * h + variantMode.toInt()
        return h
    }

    fun close() {
        paint.shader = null
        cachedShader?.close()
        cachedShader = null
        builder?.close()
        builder = null
        paint.close()
        hasKey = false
    }
}

/**
 * Owns and caches the native Skia `ImageFilter` + `ComposeRenderEffect` used by live-content
 * `StarXGlassSurface` panels so pointer sweeps, resizes, and steady frames NEVER allocate or leak
 * a fresh native `ImageFilter` on every `.graphicsLayer` invocation.
 */
private class DesktopLiveGlassFilterCache(
    private val effect: RuntimeEffect,
    private val blurSigma: Float
) {
    private val builder = RuntimeShaderBuilder(effect)
    private val blurFilter = ImageFilter.makeBlur(blurSigma, blurSigma, FilterTileMode.CLAMP, null, null)
    private var ownedFilter: ImageFilter? = null
    private var ownedComposeEffect: androidx.compose.ui.graphics.RenderEffect? = null
    private var lastKey: Long = 0L
    private var hasKey: Boolean = false

    fun renderEffectFor(
        width: Int,
        height: Int,
        cornerRadiusPx: Float,
        light: Offset,
        thickness: Float,
        refraction: Float,
        reflection: Float,
        transparency: Float,
        isDark: Boolean,
        variantMode: Float
    ): androidx.compose.ui.graphics.RenderEffect? {
        if (width <= 0 || height <= 0) return null
        val qx = (light.x * 48f).toInt()
        val qy = (light.y * 48f).toInt()
        val qRad = (cornerRadiusPx * 4f).toInt()
        val qThick = (thickness.coerceIn(0f, 1f) * 50f).toInt()
        val qRefr = (refraction.coerceIn(0f, 1.8f) * 50f).toInt()
        val qRefl = (reflection.coerceIn(0f, 1f) * 50f).toInt()
        val qTrans = (transparency.coerceIn(0f, 1f) * 50f).toInt()
        var key = width.toLong()
        key = 31L * key + height
        key = 31L * key + qRad
        key = 31L * key + qx
        key = 31L * key + qy
        key = 31L * key + qThick
        key = 31L * key + qRefr
        key = 31L * key + qRefl
        key = 31L * key + qTrans
        key = 31L * key + if (isDark) 1L else 0L
        key = 31L * key + variantMode.toInt()
        if (hasKey && key == lastKey && ownedComposeEffect != null) return ownedComposeEffect

        builder.uniform("surfaceSize", width.toFloat(), height.toFloat())
        builder.uniform("cornerRadius", qRad / 4f)
        builder.uniform("lightPos", qx / 48f, qy / 48f)
        builder.uniform("thickness", qThick / 50f)
        builder.uniform("refraction", qRefr / 50f)
        builder.uniform("reflection", qRefl / 50f)
        builder.uniform("transparency", qTrans / 50f)
        builder.uniform("isDark", if (isDark) 1f else 0f)
        builder.uniform("variantMode", variantMode)

        val nextFilter = ImageFilter.makeRuntimeShader(
            runtimeShaderBuilder = builder,
            shaderNames = arrayOf("backdrop", "backdropSoft"),
            inputs = arrayOf(null, blurFilter)
        )
        val nextCompose = nextFilter.asComposeRenderEffect()
        ownedFilter?.close()
        ownedFilter = nextFilter
        ownedComposeEffect = nextCompose
        lastKey = key
        hasKey = true
        return nextCompose
    }

    fun close() {
        ownedComposeEffect = null
        ownedFilter?.close()
        ownedFilter = null
        blurFilter.close()
        builder.close()
        hasKey = false
    }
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
    val containerState = LocalDesktopBackdropContainer.current
    val backdrop = containerState?.images ?: LocalDesktopBackdropImages.current
    val liveContentState = LocalStarXLiveContentLayer.current
    val pointerLightState = LocalStarXPointerLightState.current
    val density = LocalDensity.current
    val cornerRadiusPx = with(density) { cornerRadiusDp.toPx() }
    val effRefraction = (refractionStrength * env.opticalParams.refraction).coerceIn(0f, 1.8f)

    if (env.reducedTransparency || env.highContrast || variant == StarXLiquidVariant.SOLID || variant == StarXLiquidVariant.SOFT || variant == StarXLiquidVariant.ACCESSIBLE || !env.qualityTier.supportsRefraction) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth.coerceAtMost(0.5.dp), lightAngle, content)
        return
    }

    val cache = remember { DesktopGlassShaderCache(desktopBackdropEffect, desktopFallbackEffect) }
    var liveBoxSize by remember { mutableStateOf(IntSize.Zero) }
    val liveOriginRef = remember { arrayOf(Offset.Zero) }
    DisposableEffect(cache) {
        StarXOpticalBudgetTracker.activeFocalLayers++
        onDispose {
            StarXOpticalBudgetTracker.activeFocalLayers = (StarXOpticalBudgetTracker.activeFocalLayers - 1).coerceAtLeast(0)
            cache.close()
        }
    }

    val layoutRef = remember { arrayOf<Any>(IntSize.Zero, Offset.Zero) }
    val hairlineWidth = borderWidth.coerceAtMost(0.5.dp)
    val rim = remember(colors.glassRimHighlight, colors.hairline, colors.isDark) {
        Brush.verticalGradient(
            // V3.1 ultra-refined satin hairline (eliminates harsh plastic/chrome border!)
            colors = listOf(
                Color.White.copy(alpha = if (colors.isDark) 0.14f else 0.62f),
                colors.hairline.copy(alpha = if (colors.isDark) 0.20f else 0.28f),
                Color.Black.copy(alpha = if (colors.isDark) 0.16f else 0.06f)
            )
        )
    }
    val variantMode = when (variant) {
        StarXLiquidVariant.CLEAR -> 1f
        StarXLiquidVariant.TINTED -> 2f
        StarXLiquidVariant.SPATIAL -> 3f
        StarXLiquidVariant.SCULPTED -> 4f
        else -> 0f
    }

    val liveEff = desktopLiveContentEffect
    val useLiveContent = liveContentState != null && liveEff != null && env.qualityTier.supportsBlur

    Box(
        modifier = modifier
            .onGloballyPositioned { coords ->
                layoutRef[0] = coords.size
                val p = coords.positionInRoot()
                layoutRef[1] = p
                liveOriginRef[0] = p
                if (liveBoxSize != coords.size) liveBoxSize = coords.size
            }
            .clip(shape)
            .border(hairlineWidth, rim, shape)
    ) {
        if (useLiveContent) {
            val blurSigma = when (variant) {
                StarXLiquidVariant.CLEAR -> 6.0f
                StarXLiquidVariant.SPATIAL -> 20.0f
                else -> 13.0f
            }
            val filterCache = remember(liveEff, blurSigma) { DesktopLiveGlassFilterCache(liveEff, blurSigma) }
            DisposableEffect(filterCache) {
                onDispose { filterCache.close() }
            }
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .clipToBounds()
                    .graphicsLayer {
                        if (liveBoxSize.width > 0 && liveBoxSize.height > 0) {
                            val activeLight = pointerLightState?.value ?: lightAngle
                            val cached = filterCache.renderEffectFor(
                                width = liveBoxSize.width,
                                height = liveBoxSize.height,
                                cornerRadiusPx = (cornerRadiusPx + morphProgress * 4f).coerceAtLeast(2f),
                                light = activeLight,
                                thickness = env.opticalParams.thickness,
                                refraction = effRefraction,
                                reflection = env.opticalParams.reflection,
                                transparency = env.opticalParams.transmission * env.opticalParams.intensity,
                                isDark = colors.isDark,
                                variantMode = variantMode
                            )
                            if (cached != null) renderEffect = cached
                        }
                    }
                    .drawBehind {
                        drawRect(colors.canvas)
                        val rel = liveOriginRef[0] - liveContentState!!.originInRoot
                        translate(left = -rel.x, top = -rel.y) {
                            drawLayer(liveContentState.layer)
                        }
                    }
            )
        } else {
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .drawBehind {
                        val sz = layoutRef[0] as IntSize
                        val originInRoot = layoutRef[1] as Offset
                        val containerOrigin = containerState?.originInRoot?.value ?: Offset.Zero
                        val localOrigin = originInRoot - containerOrigin
                        val activeLight = pointerLightState?.value ?: lightAngle
                        val shader = cache.shaderFor(
                            backdrop = backdrop,
                            localOrigin = localOrigin,
                            size = sz,
                            cornerRadiusPx = cornerRadiusPx,
                            light = activeLight,
                            thickness = env.opticalParams.thickness,
                            refraction = effRefraction,
                            reflection = env.opticalParams.reflection,
                            transparency = env.opticalParams.transmission * env.opticalParams.intensity,
                            morphProgress = morphProgress,
                            isDark = colors.isDark,
                            variantMode = variantMode
                        )
                        if (shader != null) {
                            drawIntoCanvas { canvas ->
                                canvas.nativeCanvas.drawRect(
                                    SkRect.makeWH(size.width, size.height),
                                    cache.paint
                                )
                            }
                        }
                    }
                    .background(
                        if (variant == StarXLiquidVariant.TINTED) colors.accent.copy(alpha = 0.08f)
                        else Color.Transparent
                    )
            )
        }
        content()
    }
}

/**
 * Generates an animated dual-texture scene (`sharp` + smooth Gaussian `soft`) for the 5-Way Optical Lab.
 */
private class OpticalLabSceneCache {
    var sharp: SkImage? = null
    var soft: SkImage? = null
    var sharpShader: SkShader? = null
    var softShader: SkShader? = null
    var lastW: Int = 0
    var lastH: Int = 0
    var lastDark: Boolean = true
    var lastTimeBucket: Int = -999
    var builder: RuntimeShaderBuilder? = null
    var finalShader: SkShader? = null
    val paint = Paint()

    private val labTypeface: Typeface? = runCatching {
        FontMgr.default.matchFamilyStyle("Segoe UI", FontStyle.BOLD)
            ?: FontMgr.default.matchFamilyStyle("Arial", FontStyle.BOLD)
            ?: FontMgr.default.matchFamilyStyle(null, FontStyle.BOLD)
    }.getOrNull()
    private val titleFont: Font? = labTypeface?.let { Font(it, 17f) }
    private val kpiFont: Font? = labTypeface?.let { Font(it, 21f) }

    fun ensureScene(w: Int, h: Int, isDark: Boolean, timeSec: Float) {
        val bucket = (timeSec * 30f).toInt()
        if (sharp != null && w == lastW && h == lastH && isDark == lastDark && bucket == lastTimeBucket) return

        closeImagesOnly()
        val drift = (sin(timeSec.toDouble() * 0.85) * 18.0).toFloat()

        val newSharp = Surface.makeRasterN32Premul(w, h).use { surf ->
            val c = surf.canvas
            c.clear(
                if (isDark) org.jetbrains.skia.Color.makeRGB(12, 14, 19)
                else org.jetbrains.skia.Color.makeRGB(238, 240, 245)
            )
            Paint().apply { isAntiAlias = true }.use { p ->
                // Subtle diagonal chroma orbs behind optical test patterns
                val c1 = if (isDark) org.jetbrains.skia.Color.makeARGB(135, 16, 185, 129) else org.jetbrains.skia.Color.makeARGB(90, 6, 118, 89)
                val c2 = if (isDark) org.jetbrains.skia.Color.makeARGB(120, 56, 189, 248) else org.jetbrains.skia.Color.makeARGB(82, 3, 105, 161)
                val c3 = if (isDark) org.jetbrains.skia.Color.makeARGB(95, 245, 158, 11) else org.jetbrains.skia.Color.makeARGB(70, 180, 83, 9)
                SkShader.makeRadialGradient(w * 0.25f + drift, h * 0.30f, w * 0.6f, intArrayOf(c1, 0)).use { p.shader = it; c.drawPaint(p) }
                SkShader.makeRadialGradient(w * 0.78f - drift, h * 0.72f, w * 0.58f, intArrayOf(c2, 0)).use { p.shader = it; c.drawPaint(p) }
                SkShader.makeRadialGradient(w * 0.50f, h * 0.14f, w * 0.45f, intArrayOf(c3, 0)).use { p.shader = it; c.drawPaint(p) }
                p.shader = null

                // Crisp moving checkerboard strip across upper band
                val cell = 14f
                p.color = if (isDark) org.jetbrains.skia.Color.makeARGB(46, 255, 255, 255) else org.jetbrains.skia.Color.makeARGB(30, 17, 24, 39)
                var row = 0
                while (row * cell < h * 0.46f) {
                    var col = -2
                    while (col * cell < w + cell * 2) {
                        if ((row + col) % 2 == 0) {
                            c.drawRect(SkRect.makeXYWH(col * cell + (drift % (cell * 2)), row * cell, cell, cell), p)
                        }
                        col++
                    }
                    row++
                }

                // Crisp diagonal spectral bars across lower band (clearly reveals Snell bending!)
                val stripeCols = if (isDark) intArrayOf(
                    org.jetbrains.skia.Color.makeARGB(220, 74, 222, 165),
                    org.jetbrains.skia.Color.makeARGB(210, 56, 189, 248),
                    org.jetbrains.skia.Color.makeARGB(200, 245, 158, 11),
                    org.jetbrains.skia.Color.makeARGB(210, 167, 139, 250)
                ) else intArrayOf(
                    org.jetbrains.skia.Color.makeARGB(195, 6, 118, 89),
                    org.jetbrains.skia.Color.makeARGB(185, 3, 105, 161),
                    org.jetbrains.skia.Color.makeARGB(175, 180, 83, 9),
                    org.jetbrains.skia.Color.makeARGB(185, 109, 40, 217)
                )
                c.save()
                c.rotate(-18f)
                var sx = -h.toFloat() + drift * 1.4f
                var idx = 0
                while (sx < w + h) {
                    p.color = stripeCols[idx % stripeCols.size]
                    c.drawRect(SkRect.makeXYWH(sx, h * 0.44f, 12f, h * 1.2f), p)
                    sx += 34f
                    idx++
                }
                c.restore()

                // Crisp high-contrast text & KPI metric centered inside the lens (never sliced!)
                p.color = if (isDark) org.jetbrains.skia.Color.makeRGB(242, 244, 248) else org.jetbrains.skia.Color.makeRGB(17, 21, 28)
                titleFont?.let { c.drawString("STARX V3.1", w * 0.16f, h * 0.40f, it, p) }
                p.color = if (isDark) org.jetbrains.skia.Color.makeRGB(74, 222, 165) else org.jetbrains.skia.Color.makeRGB(6, 118, 89)
                kpiFont?.let { c.drawString("€48,920", w * 0.20f, h * 0.56f, it, p) }
                p.color = if (isDark) org.jetbrains.skia.Color.makeARGB(205, 242, 244, 248) else org.jetbrains.skia.Color.makeARGB(205, 17, 21, 28)
                titleFont?.let { c.drawString("+12.4% 7d", w * 0.20f, h * 0.70f, it, p) }
            }
            surf.makeImageSnapshot()
        }

        val newSoft = Surface.makeRasterN32Premul(w, h).use { surf ->
            ImageFilter.makeBlur(8.0f, 8.0f, FilterTileMode.CLAMP).use { blur ->
                Paint().apply { imageFilter = blur }.use { bp ->
                    surf.canvas.drawImage(newSharp, 0f, 0f, bp)
                }
            }
            surf.makeImageSnapshot()
        }

        sharp = newSharp
        soft = newSoft
        sharpShader = newSharp.makeShader(FilterTileMode.CLAMP, FilterTileMode.CLAMP, SamplingMode.LINEAR)
        softShader = newSoft.makeShader(FilterTileMode.CLAMP, FilterTileMode.CLAMP, SamplingMode.LINEAR)
        lastW = w
        lastH = h
        lastDark = isDark
        lastTimeBucket = bucket

        val eff = desktopOpticalLabEffect
        if (eff != null) {
            builder?.close()
            builder = RuntimeShaderBuilder(eff).apply {
                child("uBackdrop", sharpShader!!)
                child("uBackdropBlur", softShader!!)
            }
        }
    }

    fun drawShader(
        mode: Int,
        pointer: Offset,
        timeSec: Float,
        thickness: Float,
        refraction: Float,
        reflection: Float,
        transparency: Float,
        mergeProgress: Float,
        deformStrength: Float,
        isDark: Boolean
    ): SkShader? {
        val b = builder ?: return null
        b.uniform("uRes", lastW.toFloat(), lastH.toFloat())
        b.uniform("uPointer", pointer.x.coerceIn(0f, 1f), pointer.y.coerceIn(0f, 1f))
        b.uniform("uTime", timeSec)
        b.uniform("uMode", mode.toFloat())
        b.uniform("uThickness", thickness.coerceIn(0f, 1f))
        b.uniform("uRefraction", refraction.coerceIn(0f, 1.5f))
        b.uniform("uReflection", reflection.coerceIn(0f, 1f))
        b.uniform("uTransparency", transparency.coerceIn(0f, 1f))
        b.uniform("uMerge", mergeProgress.coerceIn(0f, 1f))
        b.uniform("uDeform", deformStrength.coerceIn(0f, 1.5f))
        b.uniform("uIsDark", if (isDark) 1f else 0f)
        finalShader?.close()
        finalShader = b.makeShader()
        paint.shader = finalShader
        return finalShader
    }

    private fun closeImagesOnly() {
        paint.shader = null
        finalShader?.close(); finalShader = null
        builder?.close(); builder = null
        sharpShader?.close(); sharpShader = null
        softShader?.close(); softShader = null
        sharp?.close(); sharp = null
        soft?.close(); soft = null
    }

    fun close() {
        closeImagesOnly()
        paint.close()
        titleFont?.close()
        kpiFont?.close()
    }
}

@Composable
actual fun StarXOpticalLabPanel(
    mode: Int,
    modifier: Modifier,
    label: String,
    subtitle: String,
    timeSec: Float,
    pointer: Offset,
    thickness: Float,
    refraction: Float,
    reflection: Float,
    transparency: Float,
    mergeProgress: Float,
    deformStrength: Float
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    val cache = remember { OpticalLabSceneCache() }
    var panelSize by remember { mutableStateOf(IntSize.Zero) }
    DisposableEffect(cache) { onDispose { cache.close() } }

    Box(
        modifier = modifier
            .onSizeChanged { if (it.width > 0 && it.height > 0) panelSize = it }
            .clip(RoundedCornerShape(StarXRadii.lg))
            .border(0.75.dp, colors.hairline.copy(alpha = 0.85f), RoundedCornerShape(StarXRadii.lg))
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val w = panelSize.width.coerceAtLeast(size.width.toInt().coerceAtLeast(64))
            val h = panelSize.height.coerceAtLeast(size.height.toInt().coerceAtLeast(64))
            cache.ensureScene(w, h, colors.isDark, timeSec)
            val sh = cache.drawShader(mode, pointer, timeSec, thickness, refraction, reflection, transparency, mergeProgress, deformStrength, colors.isDark)
            drawIntoCanvas { canvas ->
                if (sh != null) {
                    canvas.nativeCanvas.drawRect(SkRect.makeWH(size.width, size.height), cache.paint)
                } else {
                    cache.sharp?.let { img -> canvas.nativeCanvas.drawImage(img, 0f, 0f) }
                }
            }
        }
        // Crisp foreground label overlay strictly ABOVE the optical shader pass
        Column(
            modifier = Modifier.align(Alignment.BottomStart).padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            if (label.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(StarXRadii.capsule))
                        .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.86f else 0.90f))
                        .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                        .padding(horizontal = 8.dp, vertical = 2.dp)
                ) {
                    Text(label, color = if (mode >= 3) colors.accentOnSurface else colors.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.mono, maxLines = 1)
                }
            }
            if (subtitle.isNotBlank()) {
                Text(
                    subtitle,
                    color = colors.textPrimary,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier
                        .clip(RoundedCornerShape(4.dp))
                        .background(colors.contentSurface.copy(alpha = 0.72f))
                        .padding(horizontal = 5.dp, vertical = 1.dp)
                )
            }
        }
    }
}
