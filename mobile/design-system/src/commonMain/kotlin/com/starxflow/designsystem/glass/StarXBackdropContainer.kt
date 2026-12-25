package com.starxflow.designsystem.glass

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/**
 * Window-level backdrop host that caches a crisp + blurred spatial field behind the app chrome
 * (invalidated ONLY on resize, theme switch, or scene change — zero idle frame loop!).
 * On Desktop JVM, feeds pixel-accurate Skia SKSL live backdrop refraction into every
 * floating `StarXGlassSurface` inside its subtree.
 */
@Composable
expect fun StarXBackdropContainer(
    modifier: Modifier = Modifier,
    busyPattern: Boolean = false,
    content: @Composable BoxScope.() -> Unit
)
