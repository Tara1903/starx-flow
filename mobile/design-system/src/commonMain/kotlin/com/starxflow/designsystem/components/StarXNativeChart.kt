package com.starxflow.designsystem.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXRadii
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/**
 * True native Compose `Canvas` smooth area/line chart (D-L04).
 *
 * Fixes ALL defects found in HTML concept & `v7-final`:
 * - ZERO stretched SVG (`preserveAspectRatio="none"` completely gone — text is unscaled Compose `Text`!).
 * - Zero-anchored clean currency Y-axis ticks (`0`, mid, nice ceiling).
 * - Explicit solid-vs-dashed comparison legend.
 * - `>= 18dp` right plot inset so the terminal marker dot NEVER clips at the edge.
 * - Pointer hover / tap scrub tooltip readout (zero recompositions outside active point index).
 * - Accessible toggleable data-table alternative for screen-reader & keyboard users!
 */
@Composable
fun StarXNativeAreaChart(
    primarySeries: List<Pair<String, Double>>,
    modifier: Modifier = Modifier,
    comparisonSeries: List<Double>? = null,
    currencyPrefix: String = "",
    primaryLegend: String = "Current period",
    comparisonLegend: String = "Previous period",
    height: Dp = 176.dp,
    lineColor: Color = LocalStarXLiquidColors.current.accent,
    readOnly: Boolean = false,
    showTableToggle: Boolean = !readOnly,
    axisFontSizeSp: Float = 11f
) {
    val colors = LocalStarXLiquidColors.current
    var showTable by remember { mutableStateOf(false) }
    var activeIndex by remember { mutableStateOf<Int?>(null) }

    val rawMax = maxOf(
        primarySeries.maxOfOrNull { it.second } ?: 0.0,
        comparisonSeries?.maxOfOrNull { it } ?: 0.0
    ).coerceAtLeast(1.0)
    // Clean rounded ceiling so Y ticks look intentional and never awkward
    val niceStep = when {
        rawMax >= 100_000 -> ceil(rawMax / 40_000.0) * 10_000.0
        rawMax >= 10_000 -> ceil(rawMax / 4_000.0) * 1_000.0
        rawMax >= 1_000 -> ceil(rawMax / 400.0) * 100.0
        else -> ceil(rawMax / 4.0).coerceAtLeast(1.0)
    }
    val maxVal = niceStep * 4.0

    fun fmtTick(v: Double): String {
        val r = v.roundToLong()
        val a = abs(r)
        val body = when {
            a >= 1_000_000L -> "${(r / 100_000L) / 10.0}M"
            a >= 1_000L -> {
                val k = (r / 100L) / 10.0
                if (k % 1.0 == 0.0) "${k.toLong()}k" else "${k}k"
            }
            else -> r.toString()
        }
        return if (r == 0L) "0" else "$currencyPrefix$body"
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = false) {
                contentDescription = "$primaryLegend chart with ${primarySeries.size} data points."
            },
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        // Legend + optional accessible table toggle + active scrub readout
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(14.dp).height(2.5.dp).clip(CircleShape).background(lineColor))
                    Text(primaryLegend, color = colors.textSecondary, fontSize = axisFontSizeSp.sp, maxLines = 1)
                }
                if (!comparisonSeries.isNullOrEmpty()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.width(14.dp).height(1.5.dp).clip(CircleShape).background(colors.textMuted.copy(alpha = 0.7f)))
                        Text(comparisonLegend, color = colors.textMuted, fontSize = axisFontSizeSp.sp, maxLines = 1)
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                val idx = activeIndex
                if (idx != null && idx in primarySeries.indices) {
                    val (lbl, v) = primarySeries[idx]
                    Text(
                        "$lbl: ${fmtTick(v)}",
                        color = colors.textPrimary,
                        fontSize = axisFontSizeSp.sp,
                        fontWeight = FontWeight.SemiBold,
                        style = TextStyle(fontFeatureSettings = "tnum")
                    )
                }
                if (showTableToggle) {
                    Text(
                        text = if (showTable) "Chart" else "Table",
                        color = colors.accentOnSurface,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier
                            .clip(RoundedCornerShape(StarXRadii.capsule))
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                            .clickable { showTable = !showTable }
                            .padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }
        }

        if (primarySeries.isEmpty()) {
            Box(Modifier.fillMaxWidth().height(height), contentAlignment = Alignment.Center) {
                Text("No activity recorded in this window.", color = colors.textMuted, fontSize = 12.sp)
            }
            return@Column
        }

        if (showTable) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.md))
                    .background(colors.elevatedSurface.copy(alpha = 0.55f))
                    .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Period", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                    Text(primaryLegend, color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), textAlign = TextAlign.End)
                    if (!comparisonSeries.isNullOrEmpty()) {
                        Text(comparisonLegend, color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), textAlign = TextAlign.End)
                    }
                }
                primarySeries.forEachIndexed { i, (lbl, v) ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(lbl, color = colors.textPrimary, fontSize = 12.sp, modifier = Modifier.weight(1f))
                        Text(fmtTick(v), color = colors.textPrimary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"), modifier = Modifier.weight(1f), textAlign = TextAlign.End)
                        if (!comparisonSeries.isNullOrEmpty()) {
                            val cv = comparisonSeries.getOrNull(i)
                            Text(cv?.let { fmtTick(it) } ?: "—", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"), modifier = Modifier.weight(1f), textAlign = TextAlign.End)
                        }
                    }
                }
            }
            return@Column
        }

        // Unscaled Compose plot + unscaled Y/X axis labels
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
            Column(
                modifier = Modifier.width(if (axisFontSizeSp > 16f) 76.dp else 44.dp).height(height),
                verticalArrangement = Arrangement.SpaceBetween,
                horizontalAlignment = Alignment.End
            ) {
                Text(fmtTick(maxVal), color = colors.textMuted, fontSize = axisFontSizeSp.sp, maxLines = 1, style = TextStyle(fontFeatureSettings = "tnum"))
                Text(fmtTick(maxVal * 0.5), color = colors.textMuted, fontSize = axisFontSizeSp.sp, maxLines = 1, style = TextStyle(fontFeatureSettings = "tnum"))
                Text("0", color = colors.textMuted, fontSize = axisFontSizeSp.sp, maxLines = 1, style = TextStyle(fontFeatureSettings = "tnum"))
            }
            Spacer(Modifier.width(10.dp))
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(height)
                    .then(
                        if (!readOnly) {
                            Modifier
                                .pointerInput(primarySeries.size) {
                                    awaitPointerEventScope {
                                        while (true) {
                                            val ev = awaitPointerEvent()
                                            if (ev.type == PointerEventType.Exit) {
                                                activeIndex = null
                                            } else if (ev.type == PointerEventType.Move && ev.changes.isNotEmpty() && primarySeries.size > 1) {
                                                val padR = 18.dp.toPx()
                                                val x = ev.changes.first().position.x
                                                val usable = (size.width - padR).coerceAtLeast(1f)
                                                activeIndex = ((x / usable) * primarySeries.lastIndex).roundToInt().coerceIn(0, primarySeries.lastIndex)
                                            }
                                        }
                                    }
                                }
                                .pointerInput(primarySeries.size) {
                                    detectTapGestures { offset ->
                                        if (primarySeries.size > 1) {
                                            val padR = 18.dp.toPx()
                                            val usable = (size.width - padR).coerceAtLeast(1f)
                                            activeIndex = ((offset.x / usable) * primarySeries.lastIndex).roundToInt().coerceIn(0, primarySeries.lastIndex)
                                        }
                                    }
                                }
                        } else Modifier
                    )
            ) {
                Canvas(Modifier.fillMaxSize()) {
                    val topPad = 10.dp.toPx()
                    val bottomPad = 6.dp.toPx()
                    val rightPad = 18.dp.toPx() // Prevents terminal dot clipping!
                    val plotW = (size.width - rightPad).coerceAtLeast(1f)
                    val plotH = (size.height - topPad - bottomPad).coerceAtLeast(1f)
                    val baseY = topPad + plotH

                    // Subtle horizontal hairline grid
                    val grid = colors.hairline.copy(alpha = if (colors.isDark) 0.45f else 0.65f)
                    drawLine(grid, Offset(0f, topPad), Offset(size.width, topPad), strokeWidth = 1f)
                    drawLine(grid, Offset(0f, topPad + plotH * 0.5f), Offset(size.width, topPad + plotH * 0.5f), strokeWidth = 1f)
                    drawLine(colors.hairline, Offset(0f, baseY), Offset(size.width, baseY), strokeWidth = 1.25f)

                    fun pointAt(idx: Int, v: Double, count: Int): Offset {
                        val x = if (count <= 1) plotW * 0.5f else (idx.toFloat() / (count - 1).toFloat()) * plotW
                        val y = baseY - ((v / maxVal).toFloat().coerceIn(0f, 1f)) * plotH
                        return Offset(x, y)
                    }

                    // Dashed comparison baseline curve
                    if (!comparisonSeries.isNullOrEmpty() && comparisonSeries.size >= 2) {
                        val compPts = comparisonSeries.mapIndexed { i, v -> pointAt(i, v, comparisonSeries.size) }
                        val compPath = buildSmoothPath(compPts)
                        drawPath(
                            path = compPath,
                            color = colors.textMuted.copy(alpha = 0.65f),
                            style = Stroke(
                                width = 1.75.dp.toPx(),
                                pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 7f), 0f),
                                cap = StrokeCap.Round
                            )
                        )
                    }

                    // Primary smooth area fill + stroke
                    val pts = primarySeries.mapIndexed { i, (_, v) -> pointAt(i, v, primarySeries.size) }
                    val strokePath = buildSmoothPath(pts)
                    val areaPath = Path().apply {
                        addPath(strokePath)
                        lineTo(pts.last().x, baseY)
                        lineTo(pts.first().x, baseY)
                        close()
                    }
                    drawPath(
                        path = areaPath,
                        brush = Brush.verticalGradient(
                            colors = listOf(
                                lineColor.copy(alpha = if (colors.isDark) 0.24f else 0.16f),
                                Color.Transparent
                            ),
                            startY = topPad,
                            endY = baseY
                        )
                    )
                    drawPath(
                        path = strokePath,
                        color = lineColor,
                        style = Stroke(width = 2.6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                    )

                    // Highlighted scrub crosshair or crisp terminal dot
                    val focusIdx = activeIndex ?: pts.lastIndex
                    val fp = pts[focusIdx]
                    if (activeIndex != null) {
                        drawLine(colors.hairline, Offset(fp.x, topPad), Offset(fp.x, baseY), strokeWidth = 1.2.dp.toPx())
                    }
                    drawCircle(lineColor.copy(alpha = 0.24f), radius = 9.dp.toPx(), center = fp)
                    drawCircle(colors.contentSurface, radius = 5.dp.toPx(), center = fp)
                    drawCircle(lineColor, radius = 3.2.dp.toPx(), center = fp)
                }
            }
        }
        // Unscaled X-axis labels cleanly aligned under plot
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = if (axisFontSizeSp > 16f) 86.dp else 54.dp, end = 18.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            primarySeries.forEach { (lbl, _) ->
                Text(
                    text = lbl,
                    color = colors.textMuted,
                    fontSize = axisFontSizeSp.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

private fun buildSmoothPath(pts: List<Offset>): Path {
    val path = Path()
    if (pts.isEmpty()) return path
    path.moveTo(pts.first().x, pts.first().y)
    if (pts.size == 1) return path
    for (i in 0 until pts.lastIndex) {
        val p0 = pts[i]
        val p1 = pts[i + 1]
        val cx = (p0.x + p1.x) * 0.5f
        path.cubicTo(cx, p0.y, cx, p1.y, p1.x, p1.y)
    }
    return path
}

/**
 * Distinct horizontal proportional bar distribution widget (Analytics & Home) with `tnum` metrics.
 */
@Composable
fun StarXDistributionBars(
    items: List<Triple<String, String, Float>>, // label, displayValue, 0..1 fraction
    modifier: Modifier = Modifier,
    barColors: List<Color> = listOf(
        LocalStarXLiquidColors.current.accent,
        LocalStarXLiquidColors.current.statusInfo,
        LocalStarXLiquidColors.current.textSecondary,
        LocalStarXLiquidColors.current.textMuted
    )
) {
    val colors = LocalStarXLiquidColors.current
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(11.dp)) {
        items.forEachIndexed { idx, (label, valText, frac) ->
            val col = barColors[idx % barColors.size]
            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(label, color = colors.textSecondary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(valText, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium, style = TextStyle(fontFeatureSettings = "tnum"))
                }
                Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(colors.hairline.copy(alpha = if (colors.isDark) 0.50f else 0.72f))) {
                    Box(Modifier.fillMaxWidth(frac.coerceIn(0.03f, 1f)).height(6.dp).clip(CircleShape).background(col))
                }
            }
        }
    }
}

/**
 * StarX Liquid V3 — Radial Business Health Gauge (`0..100`, rounded progress cap).
 */
@Composable
fun StarXHealthGauge(
    score: Int,
    modifier: Modifier = Modifier,
    size: Dp = 128.dp,
    statusLabel: String = "HEALTH"
) {
    val colors = LocalStarXLiquidColors.current
    val clamped = score.coerceIn(0, 100)
    val gaugeColor = when {
        clamped >= 75 -> colors.statusSuccess
        clamped >= 50 -> colors.statusWarning
        else -> colors.statusError
    }
    Box(
        modifier = modifier
            .size(size)
            .semantics { contentDescription = "Business Health $clamped out of 100" },
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val strokePx = (size.toPx() * 0.088f).coerceAtLeast(8f)
            val inset = strokePx * 0.6f
            val arcSize = androidx.compose.ui.geometry.Size(this.size.width - inset * 2f, this.size.height - inset * 2f)
            val topLeft = Offset(inset, inset)
            drawArc(
                color = colors.hairline.copy(alpha = if (colors.isDark) 0.72f else 0.90f),
                startAngle = 135f,
                sweepAngle = 270f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = strokePx, cap = StrokeCap.Round)
            )
            drawArc(
                color = gaugeColor,
                startAngle = 135f,
                sweepAngle = 270f * (clamped / 100f),
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = strokePx, cap = StrokeCap.Round)
            )
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = clamped.toString(),
                color = colors.textPrimary,
                fontSize = (size.value * 0.28f).sp,
                lineHeight = (size.value * 0.30f).sp,
                fontWeight = FontWeight.Bold,
                style = TextStyle(fontFeatureSettings = "tnum")
            )
            if (size > 80.dp) {
                Text(
                    text = statusLabel,
                    color = colors.textMuted,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 0.8.sp
                )
            }
        }
    }
}
