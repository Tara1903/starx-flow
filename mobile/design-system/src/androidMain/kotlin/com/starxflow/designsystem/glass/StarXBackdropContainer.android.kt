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
 * Holds a live Compose [GraphicsLayer] recording of the StarX Liquid V5 spatial backdrop scene.
 * Synced to neutral Obsidian / Cool Glacial Porcelain Light / pure `#000000` OLED!
 * (Fixes stale pre-V4 cyan/amber orb wash on Android.)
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

    Box(
        modifier = modifier
            .onGloballyPositioned { coords ->
                val p = coords.positionInRoot()
                if (originInRoot != p) originInRoot = p
                if (sizePx != coords.size) sizePx = coords.size
            }
            .drawBehind {
                // Record calm V5 atmospheric depth scene ONLY when dimensions/mode change
                backdropLayer.record {
                    drawRect(color = colors.canvas)
                    if (!colors.isOled) {
                        val intensity = (1f - env.wallpaperScrim * 0.55f).coerceIn(0.35f, 1.0f)
                        if (env.wallpaperStyle != StarXWallpaperStyle.CALM_NEUTRAL) {
                            val diag = if (colors.isDark) {
                                listOf(
                                    Color(0xFF182638).copy(alpha = 0.24f * intensity),
                                    Color.Transparent,
                                    Color(0xFF0C2420).copy(alpha = 0.18f * intensity)
                                )
                            } else {
                                listOf(
                                    Color(0xFFC4DAF2).copy(alpha = 0.48f * intensity),
                                    Color.Transparent,
                                    Color(0xFFC6E8DE).copy(alpha = 0.38f * intensity)
                                )
                            }
                            drawRect(brush = Brush.linearGradient(diag, Offset.Zero, Offset(size.width, size.height)))
                        }
                        val maxR = size.maxDimension * 0.56f
                        val orbs = if (colors.isDark) listOf(
                            Triple(Offset(size.width * 0.10f, size.height * 0.12f), Color(0xFF3E76A8), 0.18f * intensity),
                            Triple(Offset(size.width * 0.52f, size.height * 0.92f), Color(0xFF10A57A), 0.16f * intensity)
                        ) else listOf(
                            Triple(Offset(size.width * 0.10f, size.height * 0.12f), Color(0xFF8AC0F0), 0.44f * intensity),
                            Triple(Offset(size.width * 0.52f, size.height * 0.92f), Color(0xFF84DAC0), 0.38f * intensity)
                        )
                        for ((center, col, alpha) in orbs) {
                            drawRect(
                                brush = Brush.radialGradient(
                                    colors = listOf(col.copy(alpha = alpha), Color.Transparent),
                                    center = center,
                                    radius = maxR
                                )
                            )
                        }
                    }
                    if (busyPattern) {
                        val barColors = listOf(
                            Color(0xFF10B981).copy(alpha = 0.58f),
                            Color(0xFF0EA5E9).copy(alpha = 0.54f),
                            Color(0xFFF59E0B).copy(alpha = 0.50f),
                            Color(0xFF14B8A6).copy(alpha = 0.54f)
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
                drawLayer(backdropLayer)
            }
    ) {
        CompositionLocalProvider(LocalAndroidBackdropLayer provides state) {
            content()
        }
    }
}
