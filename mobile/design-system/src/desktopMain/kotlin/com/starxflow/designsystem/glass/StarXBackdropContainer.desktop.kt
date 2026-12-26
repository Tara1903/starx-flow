package com.starxflow.designsystem.glass

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.unit.IntSize
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import org.jetbrains.skia.Rect as SkRect
import org.jetbrains.skia.SamplingMode

/**
 * Tracks last backdrop build latency (ms) so the benchmark profiler can report
 * backdrop build/blur cost independently from steady-state frame draw cost.
 */
object DesktopBackdropTelemetry {
    @Volatile var lastBuildMs: Double = 0.0
    @Volatile var buildCount: Int = 0
}

@Composable
actual fun StarXBackdropContainer(
    modifier: Modifier,
    busyPattern: Boolean,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    var size by remember { mutableStateOf(IntSize.Zero) }
    val originState = remember { mutableStateOf(Offset.Zero) }

    val backdropImages = remember(size.width, size.height, colors.isDark, colors.isOled, busyPattern) {
        if (size.width > 0 && size.height > 0) {
            val t0 = System.nanoTime()
            val built = buildDesktopSpatialBackdrop(size.width, size.height, colors.isDark, busyPattern, colors.isOled)
            DesktopBackdropTelemetry.lastBuildMs = (System.nanoTime() - t0) / 1_000_000.0
            DesktopBackdropTelemetry.buildCount++
            built
        } else null
    }
    DisposableEffect(backdropImages) {
        val owned = backdropImages
        onDispose {
            owned?.sharpShader?.close()
            owned?.softShader?.close()
            owned?.sharp?.close()
            owned?.soft?.close()
        }
    }

    val containerState = remember(backdropImages) {
        backdropImages?.let { DesktopBackdropContainerState(it, originState) }
    }

    Box(
        modifier = modifier
            .onSizeChanged { if (size != it) size = it }
            .onGloballyPositioned { coords ->
                val p = coords.positionInRoot()
                if (originState.value != p) originState.value = p
            }
            .drawBehind {
                // Direct Skia drawImageRect — avoids duplicating full raster buffer via toComposeImageBitmap()!
                val img = backdropImages?.sharp ?: return@drawBehind
                drawIntoCanvas { canvas ->
                    canvas.nativeCanvas.drawImageRect(
                        img,
                        SkRect.makeWH(img.width.toFloat(), img.height.toFloat()),
                        SkRect.makeWH(this.size.width, this.size.height),
                        SamplingMode.LINEAR,
                        null,
                        false
                    )
                }
            }
    ) {
        CompositionLocalProvider(
            LocalDesktopBackdropImages provides backdropImages,
            LocalDesktopBackdropContainer provides containerState
        ) {
            content()
        }
    }
}
