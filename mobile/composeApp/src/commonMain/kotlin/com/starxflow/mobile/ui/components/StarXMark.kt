package com.starxflow.mobile.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.scale

// Geometry follows the StarX Flow website mark.
private val StarXMarkPath = Path().apply {
    fillType = PathFillType.EvenOdd
    moveTo(200f, 40f)
    lineTo(220f, 160f)
    lineTo(360f, 200f)
    lineTo(220f, 230f)
    lineTo(200f, 360f)
    lineTo(180f, 230f)
    lineTo(40f, 200f)
    lineTo(180f, 160f)
    close()
    moveTo(200f, 160f)
    lineTo(210f, 190f)
    lineTo(240f, 200f)
    lineTo(210f, 210f)
    lineTo(200f, 240f)
    lineTo(190f, 210f)
    lineTo(160f, 200f)
    lineTo(190f, 190f)
    close()
}

private val MarkFill = Brush.linearGradient(
    colors = listOf(Color(0xFFD6F7E8), Color(0xFF63DFA0), Color(0xFF10B981), Color(0xFF1E623D)),
    start = Offset(40f, 40f),
    end = Offset(360f, 360f)
)

@Composable
fun StarXMark(modifier: Modifier = Modifier) {
    Canvas(modifier) {
        scale(size.width / 400f, size.height / 400f, pivot = Offset.Zero) {
            drawPath(StarXMarkPath, MarkFill)
        }
    }
}
