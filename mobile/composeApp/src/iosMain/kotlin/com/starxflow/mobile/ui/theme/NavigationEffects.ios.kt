package com.starxflow.mobile.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import platform.UIKit.UISelectionFeedbackGenerator

internal actual fun Modifier.navigationReflection(): Modifier = this

@Composable
internal actual fun rememberNavigationFeedback(): () -> Unit {
    val generator = remember { UISelectionFeedbackGenerator() }
    return remember(generator) { { generator.selectionChanged() } }
}
