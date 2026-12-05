package com.starxflow.mobile.ui.theme

import android.graphics.RuntimeShader
import android.os.Build
import android.view.HapticFeedbackConstants
import androidx.annotation.RequiresApi
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalView

internal actual fun Modifier.navigationReflection(): Modifier =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) hardwareReflection() else this

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun Modifier.hardwareReflection(): Modifier = drawWithCache {
    val shader = RuntimeShader(
        """
        uniform float2 resolution;
        half4 main(float2 p) {
            float2 uv = p / max(resolution, float2(1.0));
            float sheen = (1.0 - smoothstep(0.0, 0.36, uv.y))
                * (1.0 - smoothstep(0.0, 0.81, uv.x));
            float rim = smoothstep(0.81, 1.0, uv.y)
                * smoothstep(0.52, 1.0, uv.x);
            half alpha = half(0.14 * sheen + 0.06 * rim);
            return half4(half3(0.55, 0.91, 0.71) * alpha, alpha);
        }
        """.trimIndent()
    )
    shader.setFloatUniform("resolution", size.width, size.height)
    val brush = ShaderBrush(shader)
    onDrawWithContent {
        if (drawContext.canvas.nativeCanvas.isHardwareAccelerated) drawRect(brush)
        drawContent()
    }
}

@Composable
internal actual fun rememberNavigationFeedback(): () -> Unit {
    val view = LocalView.current
    return remember(view) { { view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK) } }
}
