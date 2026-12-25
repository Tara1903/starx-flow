package com.starxflow.designsystem.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.TrendingDown
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXBrandPalette
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing

/**
 * Geometric StarX Flow four-point star mark (zero raster asset dependency).
 */
@Composable
fun StarXBrandMark(
    modifier: Modifier = Modifier.size(28.dp),
    tint: Color = LocalStarXLiquidColors.current.accentOnSurface
) {
    Canvas(modifier = modifier.semantics { contentDescription = "StarX Flow" }) {
        val w = size.width
        val h = size.height
        val cx = w / 2f
        val cy = h / 2f
        val outer = minOf(w, h) * 0.48f
        val inner = outer * 0.24f
        val path = Path().apply {
            moveTo(cx, cy - outer)
            quadraticTo(cx + inner * 0.35f, cy - inner * 0.35f, cx + outer, cy)
            quadraticTo(cx + inner * 0.35f, cy + inner * 0.35f, cx, cy + outer)
            quadraticTo(cx - inner * 0.35f, cy + inner * 0.35f, cx - outer, cy)
            quadraticTo(cx - inner * 0.35f, cy - inner * 0.35f, cx, cy - outer)
            close()
        }
        drawPath(path, color = tint, style = Fill)
    }
}

/**
 * Unified 7-state content frame contract (`UI_SPEC.md` §4):
 * Loading | Populated | Empty | Error | Offline | Gated | Accessible semantics.
 */
sealed interface StarXViewState<out T> {
    data object Loading : StarXViewState<Nothing>
    data class Populated<T>(val data: T, val isOfflineStale: Boolean = false, val cachedLabel: String? = null) : StarXViewState<T>
    data class Empty(val title: String, val message: String, val actionLabel: String? = null) : StarXViewState<Nothing>
    data class Error(val message: String, val retryLabel: String = "Retry sync") : StarXViewState<Nothing>
    data class Gated(val title: String, val reason: String, val ctaLabel: String = "Open plan settings") : StarXViewState<Nothing>
}

@Composable
fun StarXStatusBadge(
    label: String,
    tone: StarXStatusTone = StarXStatusTone.NEUTRAL,
    icon: ImageVector? = null,
    modifier: Modifier = Modifier
) {
    val colors = LocalStarXLiquidColors.current
    val (fg, bg) = when (tone) {
        StarXStatusTone.SUCCESS -> colors.statusSuccess to colors.statusSuccess.copy(alpha = if (colors.isDark) 0.18f else 0.08f)
        StarXStatusTone.WARNING -> colors.statusWarning to colors.statusWarning.copy(alpha = if (colors.isDark) 0.18f else 0.08f)
        StarXStatusTone.ERROR -> colors.statusError to colors.statusError.copy(alpha = if (colors.isDark) 0.18f else 0.08f)
        StarXStatusTone.INFO -> colors.statusInfo to colors.statusInfo.copy(alpha = if (colors.isDark) 0.18f else 0.08f)
        StarXStatusTone.NEUTRAL -> colors.textSecondary to colors.elevatedSurface
    }
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.capsule))
            .background(bg)
            .border(1.dp, fg.copy(alpha = 0.28f), RoundedCornerShape(StarXRadii.capsule))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, tint = fg, modifier = Modifier.size(13.dp))
        } else {
            Box(Modifier.size(6.dp).clip(CircleShape).background(fg))
        }
        Text(label, color = fg, fontSize = 11.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

enum class StarXStatusTone { SUCCESS, WARNING, ERROR, INFO, NEUTRAL }

/**
 * Opaque precision KPI tile with tabular numerals (`tnum`) and non-color-only trend delta.
 */
@Composable
fun StarXKpiTile(
    label: String,
    value: String,
    subtitle: String? = null,
    deltaLabel: String? = null,
    deltaPositive: Boolean? = null,
    modifier: Modifier = Modifier,
    compact: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.elevatedSurface)
            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
            .padding(if (compact) 14.dp else 16.dp)
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, color = colors.textMuted, fontSize = 12.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                text = value,
                color = colors.textPrimary,
                fontSize = if (compact) 20.sp else 24.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = TextStyle(fontFeatureSettings = "tnum")
            )
        }
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (deltaLabel != null && deltaPositive != null) {
                StarXStatusBadge(
                    label = deltaLabel,
                    tone = if (deltaPositive) StarXStatusTone.SUCCESS else StarXStatusTone.WARNING,
                    icon = if (deltaPositive) Icons.AutoMirrored.Filled.TrendingUp else Icons.AutoMirrored.Filled.TrendingDown
                )
            }
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, color = colors.textSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/**
 * Accessible Canvas bar chart with tabular summary legend and screen-reader description.
 */
@Composable
fun StarXAccessibleBarChart(
    title: String,
    values: List<Pair<String, Double>>,
    summaryDescription: String,
    modifier: Modifier = Modifier,
    barColor: Color = LocalStarXLiquidColors.current.accent,
    height: Dp = 148.dp
) {
    val colors = LocalStarXLiquidColors.current
    val maxVal = (values.maxOfOrNull { it.second } ?: 1.0).coerceAtLeast(1.0)
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.elevatedSurface)
            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
            .padding(16.dp)
            .semantics(mergeDescendants = true) { contentDescription = "$title. $summaryDescription" },
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(title, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text(summaryDescription, color = colors.textMuted, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
        }
        if (values.isEmpty()) {
            Box(Modifier.fillMaxWidth().height(height), contentAlignment = Alignment.Center) {
                Text("No activity recorded yet.", color = colors.textMuted, fontSize = 12.sp)
            }
        } else {
            Canvas(modifier = Modifier.fillMaxWidth().height(height)) {
                val count = values.size
                val slotWidth = size.width / count.toFloat()
                val barW = (slotWidth * 0.56f).coerceIn(10f, 44f)
                val gridColor = colors.hairline
                drawLine(gridColor, Offset(0f, size.height - 2f), Offset(size.width, size.height - 2f), strokeWidth = 1.5f)
                drawLine(gridColor.copy(alpha = 0.5f), Offset(0f, size.height * 0.5f), Offset(size.width, size.height * 0.5f), strokeWidth = 1f)
                values.forEachIndexed { idx, (_, v) ->
                    val frac = (v / maxVal).toFloat().coerceIn(0.04f, 1f)
                    val h = (size.height - 12f) * frac
                    val x = idx * slotWidth + (slotWidth - barW) / 2f
                    val y = size.height - 2f - h
                    drawRoundRect(
                        color = if (idx == values.lastIndex) barColor else barColor.copy(alpha = 0.86f),
                        topLeft = Offset(x, y),
                        size = Size(barW, h),
                        cornerRadius = CornerRadius(6f, 6f)
                    )
                }
            }
            Row(Modifier.fillMaxWidth()) {
                values.take(7).forEach { (lbl, _) ->
                    Text(
                        text = lbl,
                        color = colors.textMuted,
                        fontSize = 11.sp,
                        maxLines = 1,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

@Composable
fun StarXSectionHeader(
    title: String,
    subtitle: String? = null,
    trailing: (@Composable () -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val colors = LocalStarXLiquidColors.current
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, color = colors.textPrimary, fontSize = 24.sp, fontWeight = FontWeight.Bold)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, color = colors.textSecondary, fontSize = 12.sp)
            }
        }
        trailing?.invoke()
    }
}

@Composable
fun StarXStateLoadingBanner(label: String = "Loading workspace data…") {
    val colors = LocalStarXLiquidColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.elevatedSurface)
            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
            .padding(24.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = colors.accent)
        Text(label, color = colors.textSecondary, fontSize = 13.sp)
    }
}

@Composable
fun StarXEmptyBanner(
    title: String,
    message: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.elevatedSurface)
            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(title, color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        Text(message, color = colors.textSecondary, fontSize = 13.sp)
        if (actionLabel != null && onAction != null) {
            Spacer(Modifier.height(4.dp))
            Button(
                onClick = onAction,
                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
            ) {
                Text(actionLabel, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
        }
    }
}

@Composable
fun StarXErrorBanner(
    message: String,
    onRetry: (() -> Unit)? = null,
    retryLabel: String = "Retry sync"
) {
    val colors = LocalStarXLiquidColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(colors.statusError.copy(alpha = if (colors.isDark) 0.14f else 0.09f))
            .border(1.dp, colors.statusError.copy(alpha = 0.35f), RoundedCornerShape(StarXRadii.md))
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .semantics { liveRegion = LiveRegionMode.Assertive },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Icon(Icons.Default.ErrorOutline, contentDescription = null, tint = colors.statusError, modifier = Modifier.size(18.dp))
        Text(message, color = colors.textPrimary, fontSize = 13.sp, modifier = Modifier.weight(1f))
        if (onRetry != null) {
            OutlinedButton(onClick = onRetry, modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)) {
                Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(14.dp), tint = colors.textPrimary)
                Spacer(Modifier.width(6.dp))
                Text(retryLabel, color = colors.textPrimary, fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun StarXOfflineBanner(
    cachedLabel: String = "Showing cached snapshot",
    queuedMutations: Int = 0,
    isOffline: Boolean = true
) {
    val colors = LocalStarXLiquidColors.current
    val tint = if (isOffline) colors.statusWarning else colors.statusInfo
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(tint.copy(alpha = if (colors.isDark) 0.14f else 0.08f))
            .border(1.dp, tint.copy(alpha = 0.36f), RoundedCornerShape(StarXRadii.md))
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Icon(if (isOffline) Icons.Default.CloudOff else Icons.Default.Sync, contentDescription = null, tint = tint, modifier = Modifier.size(16.dp))
        val changeWord = if (queuedMutations == 1) "change" else "changes"
        Text(
            text = if (queuedMutations > 0) "$cachedLabel • $queuedMutations $changeWord pending sync" else cachedLabel,
            color = colors.textPrimary,
            fontSize = 12.sp
        )
    }
}

@Composable
fun StarXGatedBanner(
    title: String,
    reason: String,
    ctaLabel: String = "Manage plan in browser",
    onUpgrade: (() -> Unit)? = null
) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(StarXBrandPalette.Emerald800.copy(alpha = if (colors.isDark) 0.24f else 0.08f))
            .border(1.dp, colors.accent.copy(alpha = 0.35f), RoundedCornerShape(StarXRadii.lg))
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(Icons.Default.Lock, contentDescription = null, tint = colors.accentOnSurface, modifier = Modifier.size(18.dp))
            Text(title, color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        }
        Text(reason, color = colors.textSecondary, fontSize = 13.sp)
        if (onUpgrade != null) {
            Spacer(Modifier.height(2.dp))
            Button(
                onClick = onUpgrade,
                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
            ) {
                Text(ctaLabel, fontSize = 12.sp, fontWeight = FontWeight.Medium)
            }
        }
    }
}

@Composable
fun StarXChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    minHeight: Dp = StarXSpacing.minDesktopTarget
) {
    val colors = LocalStarXLiquidColors.current
    Box(
        modifier = modifier
            .heightIn(min = minHeight)
            .clip(RoundedCornerShape(StarXRadii.capsule))
            .background(if (selected) colors.accent else colors.elevatedSurface)
            .border(1.dp, if (selected) colors.accent else colors.hairline, RoundedCornerShape(StarXRadii.capsule))
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = if (selected) colors.onAccent else colors.textPrimary,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            maxLines = 1
        )
    }
}
