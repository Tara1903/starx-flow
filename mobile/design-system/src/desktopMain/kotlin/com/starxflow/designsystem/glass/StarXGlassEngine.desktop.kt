package com.starxflow.designsystem.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXWallpaperStyle
import org.jetbrains.skia.FilterTileMode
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

/**
 * Cached live backdrop pair (sharp + soft) WITH pre-built Skia `Shader` handles!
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
 * StarX Liquid V5 fast spatial backdrop generator (`< 15ms` for calm modes!).
 *
 * Key V5 upgrades:
 * - **Rich Cool Glacial Porcelain Light Mode** (subtle cerulean mist, slate-sage horizon, soft depth).
 * - **Refined Obsidian Atmospheric Dark Mode** (deep slate-blue zenith + whisper emerald horizon + optional fine grid).
 * - **Pure `#000000` True OLED** (ZERO unintended glow pools!).
 * - **Eliminates expensive CPU Gaussian blur on smooth radial backdrops!** (Reuses smooth 1/6-res raster directly;
 *   applies fast 1/4-res blur ONLY when `busyPattern == true` high-contrast stripes are enabled.)
 */
fun buildDesktopSpatialBackdrop(
    widthPx: Int,
    heightPx: Int,
    isDark: Boolean,
    busyPattern: Boolean = false,
    isOled: Boolean = false,
    wallpaperStyle: StarXWallpaperStyle = StarXWallpaperStyle.AMBIENT_POOLS,
    scrim: Float = 0.20f
): DesktopBackdropImages {
    val w = widthPx.coerceAtLeast(64)
    val h = heightPx.coerceAtLeast(64)
    // Tiny raster for smooth gradients = instant (<5ms!) zero-blur generation with silk-smooth bilinear upscaling!
    val gradW = (w / 6).coerceIn(96, 240)
    val gradH = (h / 6).coerceIn(60, 150)

    val sharpW = if (busyPattern) (w * 0.5f).toInt().coerceAtLeast(128) else gradW
    val sharpH = if (busyPattern) (h * 0.5f).toInt().coerceAtLeast(72) else gradH
    val softW = if (busyPattern) (w / 6).coerceIn(96, 240) else gradW
    val softH = if (busyPattern) (h / 6).coerceIn(60, 150) else gradH

    fun paintAtmospheric(canvas: org.jetbrains.skia.Canvas, cw: Int, ch: Int) {
        val base = when {
            isOled -> org.jetbrains.skia.Color.makeRGB(0, 0, 0)
            isDark -> org.jetbrains.skia.Color.makeRGB(10, 13, 18)       // #0A0D12 deep obsidian
            else -> org.jetbrains.skia.Color.makeRGB(228, 236, 244)      // #E4ECF4 cool glacial porcelain
        }
        canvas.clear(base)
        if (isOled) return

        val intensity = (1f - scrim * 0.55f).coerceIn(0.35f, 1.0f)
        Paint().apply { isAntiAlias = true }.use { paint ->
            // Diagonal ambient horizon wash (gives floating Light/Dark glass real tone to refract!)
            if (wallpaperStyle != StarXWallpaperStyle.CALM_NEUTRAL) {
                val diagColors = if (isDark) {
                    intArrayOf(
                        org.jetbrains.skia.Color.makeARGB((42 * intensity).toInt(), 24, 38, 56),
                        org.jetbrains.skia.Color.makeARGB((18 * intensity).toInt(), 11, 15, 22),
                        org.jetbrains.skia.Color.makeARGB((30 * intensity).toInt(), 12, 36, 32)
                    )
                } else {
                    intArrayOf(
                        org.jetbrains.skia.Color.makeARGB((120 * intensity).toInt(), 196, 218, 242), // cool sky mist
                        org.jetbrains.skia.Color.makeARGB((45 * intensity).toInt(), 228, 236, 244),
                        org.jetbrains.skia.Color.makeARGB((95 * intensity).toInt(), 198, 232, 222)  // glacial sage
                    )
                }
                SkShader.makeLinearGradient(0f, 0f, cw.toFloat(), ch.toFloat(), diagColors).use { lg ->
                    paint.shader = lg
                    canvas.drawPaint(paint)
                }
            }

            // Carefully restrained architectural depth orbs (noticeable through CLEAR/FROSTED dock, NEVER garish!)
            val orbs = when {
                wallpaperStyle == StarXWallpaperStyle.CALM_NEUTRAL -> if (isDark) listOf(
                    Triple(0.18f, 0.14f, org.jetbrains.skia.Color.makeARGB((24 * intensity).toInt(), 100, 128, 160)),
                    Triple(0.84f, 0.88f, org.jetbrains.skia.Color.makeARGB((20 * intensity).toInt(), 16, 185, 129))
                ) else listOf(
                    Triple(0.16f, 0.14f, org.jetbrains.skia.Color.makeARGB((64 * intensity).toInt(), 165, 200, 235)),
                    Triple(0.85f, 0.86f, org.jetbrains.skia.Color.makeARGB((50 * intensity).toInt(), 155, 218, 200))
                )
                wallpaperStyle == StarXWallpaperStyle.AURORA_MIST -> if (isDark) listOf(
                    Triple(0.12f, 0.08f, org.jetbrains.skia.Color.makeARGB((62 * intensity).toInt(), 56, 130, 185)),
                    Triple(0.88f, 0.22f, org.jetbrains.skia.Color.makeARGB((48 * intensity).toInt(), 16, 148, 120)),
                    Triple(0.50f, 0.96f, org.jetbrains.skia.Color.makeARGB((54 * intensity).toInt(), 20, 120, 165))
                ) else listOf(
                    Triple(0.12f, 0.10f, org.jetbrains.skia.Color.makeARGB((125 * intensity).toInt(), 125, 185, 238)),
                    Triple(0.88f, 0.24f, org.jetbrains.skia.Color.makeARGB((105 * intensity).toInt(), 110, 215, 190)),
                    Triple(0.52f, 0.95f, org.jetbrains.skia.Color.makeARGB((98 * intensity).toInt(), 170, 206, 240))
                )
                else -> if (isDark) listOf(
                    Triple(0.10f, 0.12f, org.jetbrains.skia.Color.makeARGB((46 * intensity).toInt(), 62, 118, 168)), // Slate sky zenith
                    Triple(0.88f, 0.16f, org.jetbrains.skia.Color.makeARGB((32 * intensity).toInt(), 71, 95, 128)),
                    Triple(0.52f, 0.92f, org.jetbrains.skia.Color.makeARGB((42 * intensity).toInt(), 16, 165, 122)), // Grounded emerald dock horizon!
                    Triple(0.22f, 0.88f, org.jetbrains.skia.Color.makeARGB((28 * intensity).toInt(), 14, 132, 175))
                ) else listOf(
                    Triple(0.10f, 0.12f, org.jetbrains.skia.Color.makeARGB((112 * intensity).toInt(), 138, 192, 240)),
                    Triple(0.88f, 0.18f, org.jetbrains.skia.Color.makeARGB((82 * intensity).toInt(), 180, 204, 228)),
                    Triple(0.52f, 0.92f, org.jetbrains.skia.Color.makeARGB((96 * intensity).toInt(), 132, 218, 192)),
                    Triple(0.22f, 0.86f, org.jetbrains.skia.Color.makeARGB((72 * intensity).toInt(), 165, 205, 236))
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
                color = if (isDark) org.jetbrains.skia.Color.makeARGB(12, 200, 220, 245) else org.jetbrains.skia.Color.makeARGB(18, 100, 128, 158)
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
                    org.jetbrains.skia.Color.makeARGB(170, 16, 185, 129),
                    org.jetbrains.skia.Color.makeARGB(155, 14, 165, 233),
                    org.jetbrains.skia.Color.makeARGB(145, 245, 158, 11),
                    org.jetbrains.skia.Color.makeARGB(160, 20, 184, 166)
                ) else intArrayOf(
                    org.jetbrains.skia.Color.makeARGB(165, 6, 150, 105),
                    org.jetbrains.skia.Color.makeARGB(155, 2, 132, 199),
                    org.jetbrains.skia.Color.makeARGB(145, 217, 119, 6),
                    org.jetbrains.skia.Color.makeARGB(155, 13, 148, 136)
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
            ImageFilter.makeBlur(3.2f, 3.2f, FilterTileMode.CLAMP).use { blurFilter ->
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
        // Reuse smooth atmospheric snapshot directly — eliminates CPU blur overhead completely!
        // Caller checks `soft !== sharp` before closing to prevent double-free.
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
        System.err.println("SKSL_COMPILE_ERROR: ${t.message}")
        null
    }
}

private val desktopSurfaceOnlySksl = """
    uniform float2 resolution;
    uniform float2 lightPos;
    uniform float refractionStrength;
    uniform float isDark;

    half4 main(float2 fragCoord) {
        float2 uv = fragCoord / max(resolution, float2(1.0));
        float dLight = length(uv - lightPos);
        float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.4);
        half3 base = mix(half3(0.955, 0.972, 0.990), half3(0.068, 0.088, 0.122), half(isDark));
        half3 rgb = base + half3(0.96, 0.98, 1.0) * half(spec * (isDark > 0.5 ? 0.08 : 0.14));
        half alpha = half(isDark > 0.5 ? 0.86 : 0.90);
        return half4(clamp(rgb, half3(0.0), half3(1.0)) * alpha, alpha);
    }
"""

private val desktopFallbackEffect: RuntimeEffect? by lazy {
    runCatching { RuntimeEffect.makeForShader(desktopSurfaceOnlySksl) }.getOrNull()
}

actual fun currentOpticalBackendInfo(): OpticalBackendInfo =
    if (desktopBackdropEffect != null) {
        OpticalBackendInfo(
            backendName = "Skia SKSL Live Backdrop Refraction (V5 Analytical SDF)",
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

/**
 * Draw-phase mutable uniform cache for a single `StarXGlassSurface`.
 * Quantizes specular light to `1/48` to prevent redundant `makeShader()` churn during micro pointer motion!
 */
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
        refractionStrength: Float,
        morphProgress: Float,
        isDark: Boolean,
        variantMode: Float
    ): SkShader? {
        if (size.width <= 0 || size.height <= 0) return null
        val qx = (light.x * 48f).toInt() / 48f
        val qy = (light.y * 48f).toInt() / 48f
        val key = computeKey(backdrop, localOrigin, size, cornerRadiusPx, qx, qy, refractionStrength, morphProgress, isDark, variantMode)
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
                uniform("refractionStrength", refractionStrength.coerceIn(0f, 1.8f))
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
                uniform("refractionStrength", refractionStrength.coerceIn(0f, 1.8f))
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
        refractionStrength: Float,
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
        h = 31L * h + (refractionStrength * 50f).toInt()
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
    val pointerLightState = LocalStarXPointerLightState.current
    val density = LocalDensity.current
    val cornerRadiusPx = with(density) { cornerRadiusDp.toPx() }
    val effectiveRefraction = (refractionStrength * env.opticalParams.refraction / 0.70f * env.opticalParams.intensity).coerceIn(0f, 1.8f)

    if (env.reducedTransparency || env.highContrast || variant == StarXLiquidVariant.SOLID || variant == StarXLiquidVariant.SOFT || variant == StarXLiquidVariant.ACCESSIBLE || !env.qualityTier.supportsRefraction) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth.coerceAtMost(0.75.dp), lightAngle, content)
        return
    }

    val cache = remember { DesktopGlassShaderCache(desktopBackdropEffect, desktopFallbackEffect) }
    DisposableEffect(cache) {
        StarXOpticalBudgetTracker.activeFocalLayers++
        onDispose {
            StarXOpticalBudgetTracker.activeFocalLayers = (StarXOpticalBudgetTracker.activeFocalLayers - 1).coerceAtLeast(0)
            cache.close()
        }
    }

    val layoutRef = remember { arrayOf<Any>(IntSize.Zero, Offset.Zero) }
    // Razor-thin optical hairline (0.5dp max — kills V4 thick metallic soap-dish rim!)
    val hairlineWidth = borderWidth.coerceAtMost(0.5.dp)
    val rim = remember(colors.glassRimHighlight, colors.hairline, colors.isDark) {
        Brush.verticalGradient(
            colors = listOf(
                Color.White.copy(alpha = if (colors.isDark) 0.16f else 0.58f),
                colors.hairline.copy(alpha = if (colors.isDark) 0.22f else 0.26f),
                Color.Black.copy(alpha = if (colors.isDark) 0.24f else 0.08f)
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

    Box(
        modifier = modifier
            .onGloballyPositioned { coords ->
                layoutRef[0] = coords.size
                layoutRef[1] = coords.positionInRoot()
            }
            .clip(shape)
            .border(hairlineWidth, rim, shape)
    ) {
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
                        refractionStrength = effectiveRefraction,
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
        content()
    }
}
