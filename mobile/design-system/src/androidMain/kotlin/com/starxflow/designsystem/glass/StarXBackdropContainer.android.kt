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
import com.starxflow.designsystem.tokens.StarXBrandPalette

/**
 * Holds a live Compose [GraphicsLayer] recording of the spatial backdrop scene
 * (ambient emerald/cyan/amber orbs + optional high-contrast stripes).
 * Consumed solely by the separated background optical layer inside [StarXGlassSurface]
 * so foreground text/icons never enter the refraction or blur pipeline (zero feedback loops!).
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
                // Record the actual spatial scene into the live GraphicsLayer so API 33+ AGSL
                // RuntimeShader and API 31–32 RenderEffect sample REAL rendered pixels!
                backdropLayer.record {
                    drawRect(color = colors.canvas)
                    val maxR = size.maxDimension * 0.56f
                    val orbs = listOf(
                        Triple(Offset(size.width * 0.14f, size.height * 0.22f), StarXBrandPalette.Emerald500, if (colors.isDark) 0.36f else 0.26f),
                        Triple(Offset(size.width * 0.84f, size.height * 0.16f), StarXBrandPalette.SpatialCyan, if (colors.isDark) 0.30f else 0.22f),
                        Triple(Offset(size.width * 0.28f, size.height * 0.86f), StarXBrandPalette.SpatialTeal, if (colors.isDark) 0.26f else 0.19f),
                        Triple(Offset(size.width * 0.76f, size.height * 0.78f), StarXBrandPalette.SpatialAmber, if (colors.isDark) 0.21f else 0.16f)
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
                    if (busyPattern) {
                        val barColors = listOf(
                            StarXBrandPalette.Emerald500.copy(alpha = 0.50f),
                            StarXBrandPalette.SpatialCyan.copy(alpha = 0.45f),
                            StarXBrandPalette.SpatialAmber.copy(alpha = 0.42f),
                            StarXBrandPalette.SpatialTeal.copy(alpha = 0.46f)
                        )
                        var idx = 0
                        var x = -20f
                        while (x < size.width + 60f) {
                            drawRect(
                                color = barColors[idx % barColors.size],
                                topLeft = Offset(x, 0f),
                                size = androidx.compose.ui.geometry.Size(30f, size.height)
                            )
                            x += 82f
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
