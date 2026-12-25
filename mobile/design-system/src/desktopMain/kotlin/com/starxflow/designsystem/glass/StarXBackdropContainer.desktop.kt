package com.starxflow.designsystem.glass

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toComposeImageBitmap
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import com.starxflow.designsystem.theme.LocalStarXLiquidColors

@Composable
actual fun StarXBackdropContainer(
    modifier: Modifier,
    busyPattern: Boolean,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    var size by remember { mutableStateOf(IntSize.Zero) }
    val backdropImages = remember(size.width, size.height, colors.isDark, busyPattern) {
        if (size.width > 0 && size.height > 0) {
            buildDesktopSpatialBackdrop(size.width, size.height, colors.isDark, busyPattern)
        } else null
    }
    val composeBg = remember(backdropImages) {
        backdropImages?.sharp?.toComposeImageBitmap()
    }

    Box(modifier = modifier.onSizeChanged { size = it }) {
        if (composeBg != null) {
            Canvas(modifier = Modifier.matchParentSize()) {
                drawImage(composeBg)
            }
        }
        CompositionLocalProvider(LocalDesktopBackdropImages provides backdropImages) {
            content()
        }
    }
}
