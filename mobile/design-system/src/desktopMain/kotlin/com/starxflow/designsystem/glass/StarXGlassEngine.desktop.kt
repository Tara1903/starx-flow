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
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXLiquidVariant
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
 * Cached live backdrop pair (sharp + blurred) WITH pre-built Skia `Shader` handles!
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
 * Generates an emerald/cyan/amber spatial backdrop scene pair cached until dimensions or mode change.
 * Always disposes temporary offscreen surfaces cleanly (zero native leaks!).
 */
fun buildDesktopSpatialBackdrop(widthPx: Int, heightPx: Int, isDark: Boolean, busyPattern: Boolean = false, isOled: Boolean = false): DesktopBackdropImages {
    val w = widthPx.coerceAtLeast(64)
    val h = heightPx.coerceAtLeast(64)
    val sharpScale = if (busyPattern) 1f else 0.5f
    val rw = (w * sharpScale).toInt().coerceAtLeast(64)
    val rh = (h * sharpScale).toInt().coerceAtLeast(64)
    val softW = (w / 4).coerceAtLeast(32)
    val softH = (h / 4).coerceAtLeast(32)

    // Render calm obsidian/porcelain/OLED ambient depth pools at 1/4 res (NO green-washed chrome!)
    val orbLayer = Surface.makeRasterN32Premul(softW, softH).use { orbSurf ->
        val oc = orbSurf.canvas
        oc.clear(
            when {
                isOled -> org.jetbrains.skia.Color.makeRGB(0, 0, 0)         // True pure #000000 OLED
                isDark -> org.jetbrains.skia.Color.makeRGB(13, 16, 22)      // Neutral graphite #0D1016
                else -> org.jetbrains.skia.Color.makeRGB(238, 243, 248)     // Cool porcelain #EEF3F8
            }
        )
        Paint().apply { isAntiAlias = true }.use { paint ->
            // Ultra-restrained neutral ambient pools (NO cyan/mint wash; True OLED stays pure #000000!)
            val orbs = when {
                isOled -> emptyList()
                isDark -> listOf(
                    Triple(0.14f, 0.14f, org.jetbrains.skia.Color.makeARGB(22, 148, 163, 184)),
                    Triple(0.86f, 0.20f, org.jetbrains.skia.Color.makeARGB(18, 100, 116, 139)),
                    Triple(0.50f, 0.88f, org.jetbrains.skia.Color.makeARGB(16, 16, 185, 129))
                )
                else -> listOf(
                    Triple(0.14f, 0.14f, org.jetbrains.skia.Color.makeARGB(18, 203, 213, 225)),
                    Triple(0.86f, 0.20f, org.jetbrains.skia.Color.makeARGB(16, 148, 163, 184)),
                    Triple(0.50f, 0.88f, org.jetbrains.skia.Color.makeARGB(14, 186, 230, 253))
                )
            }
            val maxR = maxOf(softW, softH) * 0.50f
            for ((fx, fy, col) in orbs) {
                SkShader.makeRadialGradient(
                    x = softW * fx,
                    y = softH * fy,
                    r = maxR,
                    colors = intArrayOf(col, org.jetbrains.skia.Color.makeARGB(0, 0, 0, 0))
                ).use { grad ->
                    paint.shader = grad
                    oc.drawPaint(paint)
                }
            }
            paint.shader = null
        }
        orbSurf.makeImageSnapshot()
    }

    val sharp = orbLayer.use { orbsImg ->
        Surface.makeRasterN32Premul(rw, rh).use { surf ->
            val c = surf.canvas
            c.drawImageRect(
                orbsImg,
                SkRect.makeWH(softW.toFloat(), softH.toFloat()),
                SkRect.makeWH(rw.toFloat(), rh.toFloat()),
                SamplingMode.LINEAR,
                null,
                false
            )
            if (busyPattern) {
                Paint().apply { isAntiAlias = false }.use { paint ->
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
                        c.drawRect(SkRect.makeXYWH(x, 0f, 30f, rh.toFloat()), paint)
                        x += 82f
                        i++
                    }
                }
            }
            surf.makeImageSnapshot()
        }
    }

    val sharpShader = sharp.makeShader(
        FilterTileMode.CLAMP,
        FilterTileMode.CLAMP,
        SamplingMode.LINEAR,
        if (sharpScale != 1f) Matrix33.makeScale(w.toFloat() / rw.toFloat(), h.toFloat() / rh.toFloat()) else null
    )

    val soft = Surface.makeRasterN32Premul(softW, softH).use { softSurf ->
        ImageFilter.makeBlur(4.5f, 4.5f, FilterTileMode.CLAMP).use { blurFilter ->
            Paint().apply { imageFilter = blurFilter }.use { blurPaint ->
                softSurf.canvas.drawImageRect(
                    sharp,
                    SkRect.makeWH(rw.toFloat(), rh.toFloat()),
                    SkRect.makeWH(softW.toFloat(), softH.toFloat()),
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
        float2 centered = uv - float2(0.5);
        float edgeDist = length(centered) * 2.0;
        float rim = smoothstep(0.45, 1.02, edgeDist);
        float fresnel = pow(rim, 2.1);
        float dLight = length(uv - lightPos);
        float spec = pow(max(0.0, 1.0 - dLight * 1.55), 3.4);
        half3 base = mix(half3(0.96, 0.975, 0.988), half3(0.086, 0.105, 0.136), half(isDark));
        half3 rgb = base + half3(0.96, 0.98, 1.0) * half(spec * (isDark > 0.5 ? 0.14 : 0.24) + fresnel * 0.12);
        half alpha = half(mix(0.84, 0.94, fresnel));
        return half4(clamp(rgb, half3(0.0), half3(1.0)) * alpha, alpha);
    }
"""

private val desktopFallbackEffect: RuntimeEffect? by lazy {
    runCatching { RuntimeEffect.makeForShader(desktopSurfaceOnlySksl) }.getOrNull()
}

actual fun currentOpticalBackendInfo(): OpticalBackendInfo =
    if (desktopBackdropEffect != null) {
        OpticalBackendInfo(
            backendName = "Skia SKSL Live Backdrop Refraction (draw-phase cached)",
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
 * Reuses `RuntimeShaderBuilder` + `Paint`, skips `makeShader()` completely on resting frames,
 * and ensures zero native handle leaks and ZERO recompositions on pointer movement!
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
        val key = computeKey(backdrop, localOrigin, size, cornerRadiusPx, light, refractionStrength, morphProgress, isDark, variantMode)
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
                uniform("lightPos", light.x, light.y)
                uniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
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
                uniform("lightPos", light.x, light.y)
                uniform("refractionStrength", refractionStrength.coerceIn(0f, 2f))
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
        light: Offset,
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
        h = 31L * h + (light.x * 200f).toInt()
        h = 31L * h + (light.y * 200f).toInt()
        h = 31L * h + (refractionStrength * 100f).toInt()
        h = 31L * h + (morphProgress * 100f).toInt()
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

    if (env.reducedTransparency || env.highContrast || variant == StarXLiquidVariant.SOLID || variant == StarXLiquidVariant.SOFT || variant == StarXLiquidVariant.ACCESSIBLE || !env.qualityTier.supportsRefraction) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth, lightAngle, content)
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

    // Stored in non-snapshot holder refs so onGloballyPositioned NEVER triggers recomposition!
    val layoutRef = remember { arrayOf<Any>(IntSize.Zero, Offset.Zero) }
    val rim = remember(colors.glassRimHighlight, colors.glassRimShadow, colors.isDark) {
        Brush.verticalGradient(
            colors = listOf(
                colors.glassRimHighlight,
                colors.hairline.copy(alpha = if (colors.isDark) 0.35f else 0.48f),
                colors.glassRimShadow.copy(alpha = if (colors.isDark) 0.32f else 0.14f)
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
            .border(borderWidth, rim, shape)
    ) {
        Box(
            modifier = Modifier
                .matchParentSize()
                .drawBehind {
                    val sz = layoutRef[0] as IntSize
                    val originInRoot = layoutRef[1] as Offset
                    val containerOrigin = containerState?.originInRoot?.value ?: Offset.Zero
                    val localOrigin = originInRoot - containerOrigin
                    // Read pointerLightState STRICTLY in draw phase -> ZERO recompositions on mouse move!
                    val activeLight = pointerLightState?.value ?: lightAngle
                    val shader = cache.shaderFor(
                        backdrop = backdrop,
                        localOrigin = localOrigin,
                        size = sz,
                        cornerRadiusPx = cornerRadiusPx,
                        light = activeLight,
                        refractionStrength = refractionStrength,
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
                    if (variant == StarXLiquidVariant.TINTED) colors.accent.copy(alpha = 0.10f)
                    else Color.Transparent
                )
        )
        content()
    }
}
