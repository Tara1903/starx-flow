package com.starxflow.mobile.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

internal expect fun Modifier.navigationReflection(): Modifier

@Composable
internal expect fun rememberNavigationFeedback(): () -> Unit
