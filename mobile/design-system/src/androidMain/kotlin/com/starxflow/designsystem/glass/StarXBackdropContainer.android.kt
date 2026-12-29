package com.starxflow.designsystem.glass

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.unit.IntSize
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.tokens.StarXWallpaperStyle

/**
 * Holds a live Compose [GraphicsLayer] recording of the StarX Liquid V3 neutral spatial backdrop.
 * Neutral Obsidian Dark (`#08090C`), pure `#000000` OLED, and neutral Porcelain Light (`#F1F2F5`)
 * with ZERO cyan-green or sky-blue wash!
 */
class AndroidBackdropLayerState(
    val layer: GraphicsLayer,
    val originInRoot: () -> Offset,
    val sizePx: () -> IntSize
)

val LocalAndroidBackdropLayer = compositionLocalOf<AndroidBackdropLayerState?> { null }

@Composable
actual fun StarXBackdropContainer(
    modifier: Modifier,
    busyPattern: Boolean,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val backdropLayer = rememberGraphicsLayer()
    var originInRoot by remember { mutableStateOf(Offset.Zero) }
    var sizePx by remember { mutableStateOf(IntSize.Zero) }

    val state = remember(backdropLayer) {
        AndroidBackdropLayerState(
            layer = backdropLayer,
            originInRoot = { originInRoot },
            sizePx = { sizePx }
        )
    }

    // Dirty-keyed backdrop recording + cached gradient brushes (eliminates per-frame re-record & allocs)
    val recordKey = remember(sizePx, colors.canvas, colors.isDark, colors.isOled, colors.isHighContrast, env.wallpaperStyle, env.wallpaperScrim, busyPattern) {
        Triple(
            sizePx,
            "${colors.canvas.value}_${colors.isDark}_${colors.isOled}_${colors.isHighContrast}_${env.wallpaperStyle}_${busyPattern}",
            (env.wallpaperScrim * 100f).toInt()
        )
    }
    val lastRecordKeyRef = remember { arrayOfNulls<Any>(1) }
    val cachedBrushes = remember(recordKey) {
        if (sizePx.width <= 0 || sizePx.height <= 0 || colors.isOled || colors.isHighContrast) null
        else {
            val w = sizePx.width.toFloat()
            val h = sizePx.height.toFloat()
            val intensity = (1f - env.wallpaperScrim * 0.55f).coerceIn(0.30f, 1.0f)
            val diagBrush = if (env.wallpaperStyle != StarXWallpaperStyle.CALM_NEUTRAL) {
                val diag = if (colors.isDark) listOf(
                    Color(0xFF1A202D).copy(alpha = 0.22f * intensity),
                    Color.Transparent,
                    Color(0xFF141B24).copy(alpha = 0.16f * intensity)
                ) else listOf(
                    Color(0xFFE6E8EE).copy(alpha = 0.30f * intensity),
                    Color.Transparent,
                    Color(0xFFE9ECF2).copy(alpha = 0.24f * intensity)
                )
                Brush.linearGradient(diag, Offset.Zero, Offset(w, h))
            } else null
            val maxR = maxOf(w, h) * 0.56f
            val orbs = if (colors.isDark) listOf(
                Triple(Offset(w * 0.12f, h * 0.10f), Color(0xFF3E4C66), 0.12f * intensity),
                Triple(Offset(w * 0.52f, h * 0.94f), Color(0xFF2B4649), 0.10f * intensity)
            ) else listOf(
                Triple(Offset(w * 0.12f, h * 0.12f), Color(0xFFDCDFE7), 0.22f * intensity),
                Triple(Offset(w * 0.52f, h * 0.94f), Color(0xFFE2E5EC), 0.20f * intensity)
            )
            val orbBrushes = orbs.map { (center, col, alpha) ->
                Brush.radialGradient(listOf(col.copy(alpha = alpha), Color.Transparent), center = center, radius = maxR)
            }
            Pair(diagBrush, orbBrushes)
        }
    }

    Box(
        modifier = modifier
            .onGloballyPositioned { coords ->
                val p = coords.positionInRoot()
                if (originInRoot != p) originInRoot = p
                if (sizePx != coords.size) sizePx = coords.size
            }
            .drawBehind {
                if (lastRecordKeyRef[0] != recordKey) {
                    lastRecordKeyRef[0] = recordKey
                    backdropLayer.record {
                        drawRect(color = colors.canvas)
                        if (cachedBrushes != null) {
                            cachedBrushes.first?.let { drawRect(brush = it) }
                            for (orbBrush in cachedBrushes.second) {
                                drawRect(brush = orbBrush)
                            }
                        }
                        if (busyPattern) {
                            val barColors = if (colors.isDark) listOf(
                                Color(0xFF4ADEA5).copy(alpha = 0.55f),
                                Color(0xFF7CC4FA).copy(alpha = 0.50f),
                                Color(0xFFF2C067).copy(alpha = 0.48f),
                                Color(0xFFA78BFA).copy(alpha = 0.50f)
                            ) else listOf(
                                Color(0xFF067659).copy(alpha = 0.45f),
                                Color(0xFF0369A1).copy(alpha = 0.42f),
                                Color(0xFFB45309).copy(alpha = 0.38f),
                                Color(0xFF6D28D9).copy(alpha = 0.42f)
                            )
                            var idx = 0
                            var x = -20f
                            while (x < size.width + 60f) {
                                drawRect(
                                    color = barColors[idx % barColors.size],
                                    topLeft = Offset(x, 0f),
                                    size = androidx.compose.ui.geometry.Size(30f, size.height)
                                )
                                x += 78f
                                idx++
                            }
                        }
                    }
                }
                drawLayer(backdropLayer)
            }
    ) {
        CompositionLocalProvider(LocalAndroidBackdropLayer provides state) {
            content()
        }
    }
}
