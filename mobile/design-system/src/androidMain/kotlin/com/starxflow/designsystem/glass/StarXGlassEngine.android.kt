package com.starxflow.designsystem.glass

import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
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
import kotlin.math.sin

object AndroidOpticalTierPolicy {
    enum class Tier { AGSL_LIVE_REFRACTION, RENDER_EFFECT_BLUR, LAYERED_CANVAS_FALLBACK }

    fun selectTier(
        sdkInt: Int,
        supportsRefraction: Boolean,
        supportsBlur: Boolean,
        reducedTransparency: Boolean,
        highContrast: Boolean,
        variant: StarXLiquidVariant
    ): Tier = when {
        reducedTransparency || highContrast || variant == StarXLiquidVariant.SOLID || variant == StarXLiquidVariant.SOFT || variant == StarXLiquidVariant.ACCESSIBLE -> Tier.LAYERED_CANVAS_FALLBACK
        sdkInt >= 33 && supportsRefraction -> Tier.AGSL_LIVE_REFRACTION
        sdkInt >= 31 && supportsBlur -> Tier.RENDER_EFFECT_BLUR
        else -> Tier.LAYERED_CANVAS_FALLBACK
    }
}

actual fun currentOpticalBackendInfo(): OpticalBackendInfo = when {
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> OpticalBackendInfo(
        backendName = "Android AGSL V3.1 Live GraphicsLayer Refraction (IOR 1.50)",
        supportsLiveRefraction = true,
        supportsBackdropBlur = true,
        minApiNote = "API ${Build.VERSION.SDK_INT} (>= 33)"
    )
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> OpticalBackendInfo(
        backendName = "Android RenderEffect Live Backdrop Blur + Fresnel",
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
    cornerRadiusDp: Dp,
    borderWidth: Dp,
    lightAngle: Offset,
    refractionStrength: Float,
    morphProgress: Float,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val backdropState = LocalAndroidBackdropLayer.current
    val liveContentState = LocalStarXLiveContentLayer.current
    val pointerLightState = LocalStarXPointerLightState.current

    val tier = AndroidOpticalTierPolicy.selectTier(
        sdkInt = Build.VERSION.SDK_INT,
        supportsRefraction = env.qualityTier.supportsRefraction,
        supportsBlur = env.qualityTier.supportsBlur,
        reducedTransparency = env.reducedTransparency,
        highContrast = env.highContrast,
        variant = variant
    )

    if (tier == AndroidOpticalTierPolicy.Tier.LAYERED_CANVAS_FALLBACK) {
        StarXFallbackGlassSurface(modifier, variant, shape, borderWidth.coerceAtMost(0.5.dp), lightAngle, content)
        return
    }

    val density = LocalDensity.current
    val radiusPx = with(density) { cornerRadiusDp.toPx() }
    var boxSize by remember { mutableStateOf(IntSize.Zero) }
    val originInRootRef = remember { arrayOf(Offset.Zero) }

    val scrimFill = when (variant) {
        StarXLiquidVariant.CLEAR -> colors.glassFillClear.copy(alpha = if (colors.isDark) 0.20f else 0.24f)
        StarXLiquidVariant.TINTED -> colors.accent.copy(alpha = if (colors.isDark) 0.20f else 0.14f)
        StarXLiquidVariant.SPATIAL -> colors.glassFillRegular.copy(alpha = if (colors.isDark) 0.56f else 0.64f)
        else -> colors.glassFillRegular.copy(alpha = if (colors.isDark) 0.48f else 0.56f)
    }

    val rim = remember(colors.glassRimHighlight, colors.hairline, colors.glassRimShadow, colors.isDark) {
        Brush.verticalGradient(
            colors = listOf(
                Color.White.copy(alpha = if (colors.isDark) 0.14f else 0.60f),
                colors.hairline.copy(alpha = if (colors.isDark) 0.20f else 0.28f),
                Color.Black.copy(alpha = if (colors.isDark) 0.14f else 0.06f)
            )
        )
    }

    val effRefraction = (refractionStrength * env.opticalParams.refraction).coerceIn(0f, 1.8f)
    val blurRadiusPx = when (variant) {
        StarXLiquidVariant.CLEAR -> 10f
        StarXLiquidVariant.SPATIAL -> 38f
        else -> 22f
    }

    val opticalBgModifier = when (tier) {
        AndroidOpticalTierPolicy.Tier.AGSL_LIVE_REFRACTION -> {
            val shader = remember { RuntimeShader(StarXLiquidShaderSource.ANDROID_AGSL_BACKDROP_SHADER) }
            val blurEffect = remember(blurRadiusPx) {
                RenderEffect.createBlurEffect(blurRadiusPx, blurRadiusPx, Shader.TileMode.CLAMP)
            }
            // Cache chained ComposeRenderEffect and rebuild only on quantized uniform change (zero per-frame JNI churn)
            val cacheKeyRef = remember { LongArray(1) { 0L } }
            val hasKeyRef = remember { BooleanArray(1) { false } }
            val cachedEffectRef = remember { arrayOfNulls<androidx.compose.ui.graphics.RenderEffect>(1) }
            Modifier.graphicsLayer {
                if (boxSize.width > 0 && boxSize.height > 0) {
                    val activeLight = pointerLightState?.value ?: lightAngle
                    val qx = (activeLight.x * 48f).toInt()
                    val qy = (activeLight.y * 48f).toInt()
                    val qThick = (env.opticalParams.thickness.coerceIn(0f, 1f) * 50f).toInt()
                    val qRefr = (effRefraction * 50f).toInt()
                    val qRefl = (env.opticalParams.reflection.coerceIn(0f, 1f) * 50f).toInt()
                    val qTrans = ((env.opticalParams.transmission * env.opticalParams.intensity).coerceIn(0f, 1f) * 50f).toInt()
                    val qRad = ((radiusPx + morphProgress * 5f).coerceAtLeast(2f) * 4f).toInt()
                    var key = boxSize.width.toLong()
                    key = 31L * key + boxSize.height
                    key = 31L * key + qx
                    key = 31L * key + qy
                    key = 31L * key + qThick
                    key = 31L * key + qRefr
                    key = 31L * key + qRefl
                    key = 31L * key + qTrans
                    key = 31L * key + qRad
                    key = 31L * key + if (colors.isDark) 1L else 0L
                    key = 31L * key + blurRadiusPx.toBits()
                    if (!hasKeyRef[0] || cacheKeyRef[0] != key || cachedEffectRef[0] == null) {
                        shader.setFloatUniform("resolution", boxSize.width.toFloat(), boxSize.height.toFloat())
                        shader.setFloatUniform("lightPos", qx / 48f, qy / 48f)
                        shader.setFloatUniform("thickness", qThick / 50f)
                        shader.setFloatUniform("refraction", qRefr / 50f)
                        shader.setFloatUniform("reflection", qRefl / 50f)
                        shader.setFloatUniform("transparency", qTrans / 50f)
                        shader.setFloatUniform("cornerRadius", qRad / 4f)
                        shader.setFloatUniform("isDark", if (colors.isDark) 1f else 0f)
                        val agsl = RenderEffect.createRuntimeShaderEffect(shader, "content")
                        cachedEffectRef[0] = RenderEffect.createChainEffect(agsl, blurEffect).asComposeRenderEffect()
                        cacheKeyRef[0] = key
                        hasKeyRef[0] = true
                    }
                    renderEffect = cachedEffectRef[0]
                }
            }
        }
        AndroidOpticalTierPolicy.Tier.RENDER_EFFECT_BLUR -> {
            val cachedBlur = remember(blurRadiusPx) {
                RenderEffect.createBlurEffect(blurRadiusPx, blurRadiusPx, Shader.TileMode.CLAMP).asComposeRenderEffect()
            }
            Modifier.graphicsLayer {
                renderEffect = cachedBlur
            }
        }
        else -> Modifier
    }

    Box(
        modifier = modifier
            .onSizeChanged { if (boxSize != it) boxSize = it }
            .onGloballyPositioned { originInRootRef[0] = it.positionInRoot() }
            .clip(shape)
            .border(borderWidth.coerceAtMost(0.5.dp), rim, shape)
    ) {
        Box(
            modifier = Modifier
                .matchParentSize()
                .clipToBounds()
                .then(opticalBgModifier)
                .drawBehind {
                    val live = liveContentState
                    val state = backdropState
                    if (live != null) {
                        val rel = originInRootRef[0] - live.originInRoot
                        translate(left = -rel.x, top = -rel.y) {
                            drawLayer(live.layer)
                        }
                    } else if (state != null) {
                        val rel = originInRootRef[0] - state.originInRoot()
                        translate(left = -rel.x, top = -rel.y) {
                            drawLayer(state.layer)
                        }
                    }
                }
                .background(
                    if (tier == AndroidOpticalTierPolicy.Tier.AGSL_LIVE_REFRACTION) Color.Transparent
                    else scrimFill
                )
        )
        content()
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
    val env = LocalStarXLiquidEnvironment.current
    val fonts = LocalStarXFonts.current
    var boxSize by remember { mutableStateOf(IntSize.Zero) }
    val useAgsl = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && env.qualityTier.supportsRefraction && !env.reducedTransparency && !env.highContrast

    val labModifier = if (useAgsl) {
        val shader = remember { RuntimeShader(StarXLiquidShaderSource.ANDROID_AGSL_OPTICAL_LAB_SHADER) }
        val keyRef = remember { LongArray(1) { 0L } }
        val hasKeyRef = remember { BooleanArray(1) { false } }
        val cachedRef = remember { arrayOfNulls<androidx.compose.ui.graphics.RenderEffect>(1) }
        Modifier.graphicsLayer {
            if (boxSize.width > 0 && boxSize.height > 0) {
                val qPx = (pointer.x.coerceIn(0f, 1f) * 64f).toInt()
                val qPy = (pointer.y.coerceIn(0f, 1f) * 64f).toInt()
                val qTime = (timeSec * 30f).toInt()
                val qThick = (thickness.coerceIn(0f, 1f) * 50f).toInt()
                val qRefr = (refraction.coerceIn(0f, 1.5f) * 50f).toInt()
                val qRefl = (reflection.coerceIn(0f, 1f) * 50f).toInt()
                val qTrans = (transparency.coerceIn(0f, 1f) * 50f).toInt()
                val qMerge = (mergeProgress.coerceIn(0f, 1f) * 50f).toInt()
                val qDef = (deformStrength.coerceIn(0f, 1.5f) * 50f).toInt()
                var k = boxSize.width.toLong()
                k = 31L * k + boxSize.height
                k = 31L * k + mode
                k = 31L * k + qPx
                k = 31L * k + qPy
                k = 31L * k + qTime
                k = 31L * k + qThick
                k = 31L * k + qRefr
                k = 31L * k + qRefl
                k = 31L * k + qTrans
                k = 31L * k + qMerge
                k = 31L * k + qDef
                k = 31L * k + if (colors.isDark) 1L else 0L
                if (!hasKeyRef[0] || keyRef[0] != k || cachedRef[0] == null) {
                    shader.setFloatUniform("uRes", boxSize.width.toFloat(), boxSize.height.toFloat())
                    shader.setFloatUniform("uPointer", qPx / 64f, qPy / 64f)
                    shader.setFloatUniform("uTime", qTime / 30f)
                    shader.setFloatUniform("uMode", mode.toFloat())
                    shader.setFloatUniform("uThickness", qThick / 50f)
                    shader.setFloatUniform("uRefraction", qRefr / 50f)
                    shader.setFloatUniform("uReflection", qRefl / 50f)
                    shader.setFloatUniform("uTransparency", qTrans / 50f)
                    shader.setFloatUniform("uMerge", qMerge / 50f)
                    shader.setFloatUniform("uDeform", qDef / 50f)
                    shader.setFloatUniform("uIsDark", if (colors.isDark) 1f else 0f)
                    cachedRef[0] = RenderEffect.createRuntimeShaderEffect(shader, "content").asComposeRenderEffect()
                    keyRef[0] = k
                    hasKeyRef[0] = true
                }
                renderEffect = cachedRef[0]
            }
        }
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && mode in 1..4 && !env.reducedTransparency && !env.highContrast) {
        val blurRadius = if (mode == 3) 4f else 14f
        val cachedBlur = remember(blurRadius) {
            RenderEffect.createBlurEffect(blurRadius, blurRadius, Shader.TileMode.CLAMP).asComposeRenderEffect()
        }
        Modifier.graphicsLayer { renderEffect = cachedBlur }
    } else Modifier

    Column(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.contentSurface)
            .border(0.75.dp, colors.hairline.copy(alpha = 0.85f), RoundedCornerShape(StarXRadii.lg))
    ) {
        Box(modifier = Modifier.fillMaxWidth().weight(1f).onSizeChanged { if (it.width > 0 && it.height > 0) boxSize = it }.clipToBounds().then(labModifier)) {
            val drift = sin(timeSec.toDouble() * 0.85).toFloat() * 14f
            val bg = if (colors.isDark) Color(0xFF0C0E13) else Color(0xFFEEF0F5)
            Canvas(Modifier.fillMaxSize()) {
                drawRect(bg)
                drawCircle(
                    brush = Brush.radialGradient(listOf((if (colors.isDark) Color(0xFF10B981) else Color(0xFF067659)).copy(alpha = 0.50f), Color.Transparent)),
                    radius = size.maxDimension * 0.55f,
                    center = Offset(size.width * 0.25f + drift, size.height * 0.30f)
                )
                drawCircle(
                    brush = Brush.radialGradient(listOf((if (colors.isDark) Color(0xFF38BDF8) else Color(0xFF0369A1)).copy(alpha = 0.45f), Color.Transparent)),
                    radius = size.maxDimension * 0.55f,
                    center = Offset(size.width * 0.78f - drift, size.height * 0.72f)
                )
                val cell = 14.dp.toPx()
                val ckCol = if (colors.isDark) Color.White.copy(alpha = 0.16f) else Color(0xFF111827).copy(alpha = 0.10f)
                var r = 0
                while (r * cell < size.height * 0.48f) {
                    var c = -1
                    while (c * cell < size.width + cell) {
                        if ((r + c) % 2 == 0) drawRect(ckCol, Offset(c * cell + (drift % (cell * 2)), r * cell), Size(cell, cell))
                        c++
                    }
                    r++
                }
                val bars = if (colors.isDark) listOf(Color(0xFF4ADEA5), Color(0xFF38BDF8), Color(0xFFF59E0B), Color(0xFFA78BFA))
                else listOf(Color(0xFF067659), Color(0xFF0369A1), Color(0xFFB45309), Color(0xFF6D28D9))
                rotate(-18f) {
                    var sx = -size.height + drift * 1.4f
                    var i = 0
                    while (sx < size.width + size.height) {
                        drawRect(bars[i % bars.size].copy(alpha = 0.85f), Offset(sx, size.height * 0.40f), Size(10.dp.toPx(), size.height * 1.2f))
                        sx += 28.dp.toPx()
                        i++
                    }
                }
            }
            Column(Modifier.align(Alignment.Center).padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("STARX V3.1", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Bold, fontFamily = fonts.display)
                Text("€48,920", color = colors.accentOnSurface, fontSize = 15.sp, fontWeight = FontWeight.Bold, fontFamily = fonts.mono)
            }
        }
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(1.dp)
        ) {
            if (label.isNotBlank()) {
                Text(label, color = if (mode >= 3) colors.accentOnSurface else colors.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.mono, maxLines = 1)
            }
            if (subtitle.isNotBlank()) {
                Text(subtitle, color = colors.textMuted, fontSize = 9.5.sp, maxLines = 1)
            }
        }
    }
}
