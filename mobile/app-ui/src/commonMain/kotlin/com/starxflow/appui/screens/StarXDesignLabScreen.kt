package com.starxflow.appui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.appui.formatFloat
import com.starxflow.designsystem.components.StarXChip
import com.starxflow.designsystem.components.StarXSectionHeader
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.glass.LocalStarXQualityController
import com.starxflow.designsystem.glass.StarXOpticalLabPanel
import com.starxflow.designsystem.glass.currentOpticalBackendInfo
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii
import kotlin.math.PI
import kotlin.math.sin

/**
 * StarX Liquid V3 — Non-Production 5-Way Optical Material Laboratory (`allowDesignLab = env != PROD`).
 *
 * Executes the real V3 dual-texture Snell `IOR 1.50` shader side-by-side:
 * `0 Solid` | `1 Blur-Only` | `2 V2 Approx` | `3 V3 Crystal` | `4 V3 Frost` *(owner default)*
 * directly over an animated high-contrast scene (stripes, checkerboard, fine text, KPI data).
 * Supports live `Transparency`, `Thickness`, `Refraction`, `Reflection`, `Droplet Merge ↔ Separate`,
 * `Pointer Deformation`, and an idle-safe `Animate Merge` toggle!
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StarXDesignLabScreen(
    themeMode: StarXLiquidThemeMode,
    busyPattern: Boolean,
    externalLightOverride: Offset? = null,
    initialTimeSec: Float = 0.4f,
    initialMergeProgress: Float = 0.24f,
    initialAnimateMerge: Boolean = false,
    onChangeTheme: (StarXLiquidThemeMode) -> Unit,
    onToggleReducedTransparency: (Boolean) -> Unit,
    onToggleReducedMotion: (Boolean) -> Unit,
    onToggleHighContrast: (Boolean) -> Unit,
    onChangeQualityCap: (StarXQualityTier) -> Unit,
    onToggleBusyPattern: (Boolean) -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val fonts = LocalStarXFonts.current
    val quality = LocalStarXQualityController.current
    val backend = remember { currentOpticalBackendInfo() }

    var transparency by remember { mutableFloatStateOf(1.00f) }
    var thickness by remember { mutableFloatStateOf(0.57f) }
    var refraction by remember { mutableFloatStateOf(0.70f) }
    var reflection by remember { mutableFloatStateOf(0.35f) }
    var mergeProgress by remember { mutableFloatStateOf(initialMergeProgress) }
    var deformStrength by remember { mutableFloatStateOf(0.75f) }
    var animateMerge by remember { mutableStateOf(initialAnimateMerge) }
    var timeSec by remember { mutableFloatStateOf(initialTimeSec) }
    var pointer by remember { mutableStateOf(externalLightOverride ?: Offset(0.42f, 0.36f)) }

    LaunchedEffect(externalLightOverride) {
        if (externalLightOverride != null) pointer = externalLightOverride
    }
    LaunchedEffect(initialTimeSec) { timeSec = initialTimeSec }
    LaunchedEffect(initialMergeProgress) { mergeProgress = initialMergeProgress }
    LaunchedEffect(initialAnimateMerge) { animateMerge = initialAnimateMerge }

    // Idle-safe frame loop: runs ONLY when Animate Merge is toggled on and Reduced Motion is off!
    LaunchedEffect(animateMerge, env.reducedMotion) {
        if (animateMerge && !env.reducedMotion) {
            val start = withFrameNanos { it }
            while (animateMerge && !env.reducedMotion) {
                val now = withFrameNanos { it }
                val t = (now - start) / 1_000_000_000f
                timeSec = t
                mergeProgress = ((sin(t * 1.45 - PI * 0.5) + 1.0) * 0.5).toFloat().coerceIn(0f, 1f)
            }
        }
    }

    val isLiveRefracting = backend.supportsLiveRefraction && env.qualityTier.supportsRefraction && !env.reducedTransparency && !env.highContrast
    val opticalModeLabel = when {
        isLiveRefracting -> "V3.1 Live Shader"
        backend.supportsBackdropBlur && env.qualityTier.supportsBlur && !env.reducedTransparency && !env.highContrast -> "Blur-Only Control"
        else -> "Solid Fallback"
    }
    val opticalModeTone = when {
        isLiveRefracting -> StarXStatusTone.SUCCESS
        opticalModeLabel == "Blur-Only Control" -> StarXStatusTone.INFO
        else -> StarXStatusTone.WARNING
    }

    val panels = listOf(
        Triple(0, "1 · SOLID", "Matte opaque ref"),
        Triple(1, "2 · BLUR-ONLY", "Gaussian, no bend"),
        Triple(2, "3 · V2 APPROX", "Blur + rim, no Snell"),
        Triple(3, "4 · V3.1 CRYSTAL", "IOR 1.50 + RGB disp"),
        Triple(4, "5 · V3.1 FROST ★", "Owner default")
    )

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isNarrow = maxWidth < 820.dp
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            StarXSectionHeader(
                title = "5-Way Optical Lab",
                subtitle = "${backend.backendName}  ·  ${backend.minApiNote}",
                trailing = {
                    if (!isNarrow) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.contentSurface)
                                    .border(0.75.dp, colors.accentOnSurface.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.capsule))
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                            ) {
                                Text("● $opticalModeLabel", color = if (opticalModeTone == StarXStatusTone.SUCCESS) colors.accentOnSurface else colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            }
                            Button(
                                onClick = {
                                    if (!animateMerge) {
                                        animateMerge = true
                                    } else {
                                        animateMerge = false
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                            ) {
                                Text(if (animateMerge) "Stop Merge" else "Animate Merge", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            )
            if (isNarrow) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(StarXRadii.capsule))
                            .background(colors.contentSurface)
                            .border(0.75.dp, colors.accentOnSurface.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.capsule))
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text("● $opticalModeLabel", color = if (opticalModeTone == StarXStatusTone.SUCCESS) colors.accentOnSurface else colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Button(
                        onClick = { animateMerge = !animateMerge },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                    ) {
                        Text(if (animateMerge) "Stop Merge" else "Animate Merge", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            // Interactive 5-Way Optical Compare Stage (drag pointer across any card to bend & pull liquid meniscus!)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.xl))
                    .background(colors.contentSurface)
                    .border(0.75.dp, colors.hairline, RoundedCornerShape(StarXRadii.xl))
                    .padding(12.dp)
                    .pointerInput(Unit) {
                        awaitPointerEventScope {
                            while (true) {
                                val ev = awaitPointerEvent()
                                if (ev.type == PointerEventType.Move && ev.changes.isNotEmpty() && !env.reducedMotion) {
                                    val pos = ev.changes.first().position
                                    pointer = Offset(
                                        (pos.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f),
                                        (pos.y / size.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                                    )
                                }
                            }
                        }
                    },
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (isNarrow) "Drag to deform · specimen shader"
                        else "Specimen shader test  ·  Live Dock/Palette/Sheets run real-content V3.1 Snell refraction above",
                        color = colors.textMuted,
                        fontSize = 10.5.sp,
                        fontFamily = fonts.mono,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f).padding(end = 10.dp)
                    )
                    val hud = if (quality != null && quality.avgFrameMs > 0.01f) {
                        "${quality.estimatedFps} fps  ·  ${formatFloat(quality.avgFrameMs, 1)}ms"
                    } else if (animateMerge) {
                        "Animating · ${(mergeProgress * 100).toInt()}%"
                    } else {
                        "Ready · ${(mergeProgress * 100).toInt()}% merge"
                    }
                    Text(hud, color = colors.textSecondary, fontSize = 10.5.sp, fontFamily = fonts.mono)
                }

                if (isNarrow) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        panels.chunked(2).forEach { pair ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                pair.forEach { (mode, lbl, sub) ->
                                    StarXOpticalLabPanel(
                                        mode = mode,
                                        label = lbl,
                                        subtitle = sub,
                                        timeSec = timeSec,
                                        pointer = pointer,
                                        thickness = thickness,
                                        refraction = refraction,
                                        reflection = reflection,
                                        transparency = transparency,
                                        mergeProgress = mergeProgress,
                                        deformStrength = deformStrength,
                                        modifier = Modifier.weight(1f).height(148.dp)
                                    )
                                }
                                if (pair.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                } else {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        panels.forEach { (mode, lbl, sub) ->
                            StarXOpticalLabPanel(
                                mode = mode,
                                label = lbl,
                                subtitle = sub,
                                timeSec = timeSec,
                                pointer = pointer,
                                thickness = thickness,
                                refraction = refraction,
                                reflection = reflection,
                                transparency = transparency,
                                mergeProgress = mergeProgress,
                                deformStrength = deformStrength,
                                modifier = Modifier.weight(1f).height(196.dp)
                            )
                        }
                    }
                }
            }

            // Owner Optical Parameter Sliders (defaults: 100 / 57 / 70 / 35 / Merge 24 / Deform 75)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.lg))
                    .background(colors.elevatedSurface)
                    .border(0.75.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Theme", color = colors.textSecondary, fontSize = 11.5.sp, modifier = Modifier.padding(top = 6.dp, end = 4.dp))
                        listOf(StarXLiquidThemeMode.DARK, StarXLiquidThemeMode.LIGHT, StarXLiquidThemeMode.OLED, StarXLiquidThemeMode.HIGH_CONTRAST).forEach { mode ->
                            StarXChip(mode.label, selected = themeMode == mode, onClick = { onChangeTheme(mode) })
                        }
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Quality", color = colors.textSecondary, fontSize = 11.5.sp, modifier = Modifier.padding(top = 6.dp, end = 4.dp))
                        listOf(StarXQualityTier.ULTRA, StarXQualityTier.HIGH, StarXQualityTier.BALANCED, StarXQualityTier.EFFICIENCY).forEach { tier ->
                            StarXChip(tier.label, selected = env.qualityTier == tier, onClick = { onChangeQualityCap(tier) })
                        }
                    }
                }

                if (isNarrow) {
                    LabSlider("Transparency", transparency, 0f..1f, { transparency = it }, Modifier.fillMaxWidth())
                    LabSlider("Thickness", thickness, 0f..1f, { thickness = it }, Modifier.fillMaxWidth())
                    LabSlider("Refraction", refraction, 0f..1.4f, { refraction = it }, Modifier.fillMaxWidth())
                    LabSlider("Reflection", reflection, 0f..1f, { reflection = it }, Modifier.fillMaxWidth())
                    LabSlider("Droplet Merge ↔ Separate", mergeProgress, 0f..1f, { animateMerge = false; mergeProgress = it }, Modifier.fillMaxWidth())
                    LabSlider("Pointer Deformation", deformStrength, 0f..1.5f, { deformStrength = it }, Modifier.fillMaxWidth())
                    LabToggle("Reduced Transparency", env.reducedTransparency, onToggleReducedTransparency, Modifier.fillMaxWidth())
                    LabToggle("Reduced Motion", env.reducedMotion, onToggleReducedMotion, Modifier.fillMaxWidth())
                    LabToggle("High Contrast", env.highContrast, onToggleHighContrast, Modifier.fillMaxWidth())
                    LabToggle("Busy Backdrop", busyPattern, onToggleBusyPattern, Modifier.fillMaxWidth())
                } else {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        LabSlider("Transparency", transparency, 0f..1f, { transparency = it }, Modifier.weight(1f))
                        LabSlider("Thickness", thickness, 0f..1f, { thickness = it }, Modifier.weight(1f))
                        LabSlider("Refraction", refraction, 0f..1.4f, { refraction = it }, Modifier.weight(1f))
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        LabSlider("Reflection", reflection, 0f..1f, { reflection = it }, Modifier.weight(1f))
                        LabSlider("Droplet Merge ↔ Separate", mergeProgress, 0f..1f, { animateMerge = false; mergeProgress = it }, Modifier.weight(1f))
                        LabSlider("Pointer Deformation", deformStrength, 0f..1.5f, { deformStrength = it }, Modifier.weight(1f))
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        LabToggle("Reduced Transparency", env.reducedTransparency, onToggleReducedTransparency, Modifier.weight(1f))
                        LabToggle("Reduced Motion", env.reducedMotion, onToggleReducedMotion, Modifier.weight(1f))
                        LabToggle("High Contrast", env.highContrast, onToggleHighContrast, Modifier.weight(1f))
                        LabToggle("Busy Backdrop", busyPattern, onToggleBusyPattern, Modifier.weight(1f))
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
        }
    }
}

@Composable
private fun LabToggle(label: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(colors.contentSurface)
            .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
            .padding(horizontal = 10.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = colors.textPrimary, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(end = 6.dp))
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = colors.onAccent,
                checkedTrackColor = colors.accent,
                uncheckedThumbColor = colors.textSecondary,
                uncheckedTrackColor = colors.elevatedSurface,
                uncheckedBorderColor = colors.hairline
            )
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LabSlider(label: String, value: Float, range: ClosedFloatingPointRange<Float>, onChange: (Float) -> Unit, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    val pct = (value * 100f).toInt()
    Column(modifier = modifier) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, color = colors.textSecondary, fontSize = 11.sp, maxLines = 1)
            Text("$pct%", color = colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Medium, style = TextStyle(fontFeatureSettings = "tnum"))
        }
        Slider(
            value = value,
            onValueChange = onChange,
            valueRange = range,
            thumb = {
                Box(Modifier.size(14.dp).clip(CircleShape).background(colors.accent).border(2.dp, colors.contentSurface, CircleShape))
            },
            track = { st ->
                SliderDefaults.Track(
                    sliderState = st,
                    colors = SliderDefaults.colors(activeTrackColor = colors.accent, inactiveTrackColor = colors.hairline),
                    drawStopIndicator = null,
                    thumbTrackGapSize = 0.dp
                )
            }
        )
    }
}
