package com.starxflow.designsystem.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXBrandPalette

@Composable
actual fun StarXBackdropContainer(
    modifier: Modifier,
    busyPattern: Boolean,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    Box(
        modifier = modifier.background(
            Brush.linearGradient(
                listOf(
                    colors.canvas,
                    StarXBrandPalette.Emerald700.copy(alpha = if (colors.isDark) 0.16f else 0.08f),
                    colors.canvas
                )
            )
        ),
        content = content
    )
}
