package com.starxflow.appui.screens

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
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
import com.starxflow.designsystem.glass.StarXGlassSurface
import com.starxflow.designsystem.glass.currentOpticalBackendInfo
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXBrandPalette
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii

/**
 * Non-production StarX Liquid Design Lab (gated strictly behind `allowDesignLab = env != PROD`).
 * Showcases all 5 materials, Light/Dark/System, Reduced Transparency/Motion/High Contrast,
 * busy high-contrast backdrop stress toggle, liquid morphing spring control, and live GPU HUD!
 */
@Composable
fun StarXDesignLabScreen(
    themeMode: StarXLiquidThemeMode,
    busyPattern: Boolean,
    externalLightOverride: Offset? = null,
    onChangeTheme: (StarXLiquidThemeMode) -> Unit,
    onToggleReducedTransparency: (Boolean) -> Unit,
    onToggleReducedMotion: (Boolean) -> Unit,
    onToggleHighContrast: (Boolean) -> Unit,
    onChangeQualityCap: (StarXQualityTier) -> Unit,
    onToggleBusyPattern: (Boolean) -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val quality = LocalStarXQualityController.current
    val backend = remember { currentOpticalBackendInfo() }

    var lightX by remember { mutableFloatStateOf(0.26f) }
    var lightY by remember { mutableFloatStateOf(0.18f) }
    val activeLightX = externalLightOverride?.x ?: lightX
    val activeLightY = externalLightOverride?.y ?: lightY
    var refractionStrength by remember { mutableFloatStateOf(1.15f) }
    var morphTarget by remember { mutableStateOf(false) }
    val morphProgress by animateFloatAsState(
        targetValue = if (morphTarget) 1f else 0f,
        animationSpec = if (env.reducedMotion) spring(stiffness = Spring.StiffnessHigh) else spring(dampingRatio = 0.78f, stiffness = 340f),
        label = "liquidMorph"
    )

    val isLiveRefracting = backend.supportsLiveRefraction && env.qualityTier.supportsRefraction && !env.reducedTransparency && !env.highContrast
    val isBlurOnly = !isLiveRefracting && backend.supportsBackdropBlur && env.qualityTier.supportsBlur && !env.reducedTransparency && !env.highContrast
    val opticalModeLabel = when {
        isLiveRefracting -> "Live Refraction"
        isBlurOnly -> "Blur-Only Control"
        else -> "Canvas Fallback"
    }
    val opticalModeTone = when {
        isLiveRefracting -> StarXStatusTone.SUCCESS
        isBlurOnly -> StarXStatusTone.INFO
        else -> StarXStatusTone.WARNING
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val isNarrow = maxWidth < 720.dp
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            StarXSectionHeader(
                title = "Design Lab (Dev)",
                subtitle = "Non-production optical verification • ${backend.backendName} • ${backend.minApiNote}",
                trailing = {
                    if (!isNarrow) {
                        StarXStatusBadge(label = opticalModeLabel, tone = opticalModeTone)
                    }
                }
            )
            if (isNarrow) {
                StarXStatusBadge(label = opticalModeLabel, tone = opticalModeTone)
            }

            // Adaptive quality & GPU HUD readout
            val hudText = if (quality != null && quality.avgFrameMs > 0.01f) {
                "Tier: ${quality.effectiveTier.label} (cap ${quality.userCapTier.label}) • " +
                    "Avg: ${formatFloat(quality.avgFrameMs, 2)}ms • P95: ${formatFloat(quality.p95FrameMs, 2)}ms • " +
                    "Est FPS: ${quality.estimatedFps} • Step-downs: ${quality.stepDownCount}"
            } else {
                "Tier: ${env.qualityTier.label} • Idle — zero background render loop active"
            }
            if (isNarrow) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(StarXRadii.lg))
                        .background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Adaptive Quality HUD", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Text(hudText, color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    Button(
                        onClick = { morphTarget = !morphTarget },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                    ) {
                        Text(if (morphTarget) "Reset Morph" else "Trigger Morph", fontSize = 12.sp, maxLines = 1)
                    }
                }
            } else {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(StarXRadii.lg))
                        .background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f).padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("Adaptive Quality HUD", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        Text(hudText, color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    }
                    Button(
                        onClick = { morphTarget = !morphTarget },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                    ) {
                        Text(if (morphTarget) "Reset Morph" else "Trigger Morph", fontSize = 12.sp, maxLines = 1)
                    }
                }
            }

            // Theme & Quality controls
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.lg))
                    .background(colors.elevatedSurface)
                    .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Theme", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(if (isNarrow) 56.dp else 88.dp))
                    StarXLiquidThemeMode.entries.forEach { mode ->
                        StarXChip(mode.label, selected = themeMode == mode, onClick = { onChangeTheme(mode) })
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Quality", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(if (isNarrow) 56.dp else 88.dp))
                    StarXQualityTier.entries.forEach { tier ->
                        StarXChip(tier.label, selected = env.qualityTier == tier, onClick = { onChangeQualityCap(tier) })
                    }
                }
                if (isNarrow) {
                    ToggleRow("Reduced Transparency", env.reducedTransparency, onToggleReducedTransparency, Modifier.fillMaxWidth())
                    ToggleRow("Reduced Motion", env.reducedMotion, onToggleReducedMotion, Modifier.fillMaxWidth())
                    ToggleRow("High Contrast", env.highContrast, onToggleHighContrast, Modifier.fillMaxWidth())
                    ToggleRow("Busy Backdrop", busyPattern, onToggleBusyPattern, Modifier.fillMaxWidth())
                    SliderRow("Light X", activeLightX, 0f..1f, { lightX = it }, Modifier.fillMaxWidth())
                    SliderRow("Light Y", activeLightY, 0f..1f, { lightY = it }, Modifier.fillMaxWidth())
                    SliderRow("Refraction", refractionStrength, 0f..2f, { refractionStrength = it }, Modifier.fillMaxWidth())
                } else {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        ToggleRow("Reduced Transparency", env.reducedTransparency, onToggleReducedTransparency, Modifier.weight(1f))
                        ToggleRow("Reduced Motion", env.reducedMotion, onToggleReducedMotion, Modifier.weight(1f))
                        ToggleRow("High Contrast", env.highContrast, onToggleHighContrast, Modifier.weight(1f))
                        ToggleRow("Busy Backdrop", busyPattern, onToggleBusyPattern, Modifier.weight(1f))
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                        SliderRow("Light X", activeLightX, 0f..1f, { lightX = it }, Modifier.weight(1f))
                        SliderRow("Light Y", activeLightY, 0f..1f, { lightY = it }, Modifier.weight(1f))
                        SliderRow("Refraction", refractionStrength, 0f..2f, { refractionStrength = it }, Modifier.weight(1f))
                    }
                }
            }

            // Six vNext materials showcase over high-contrast striped field
            val materials = listOf(
                StarXLiquidVariant.CLEAR to "High transmission lens",
                StarXLiquidVariant.FROSTED to "Dock & reveal bar",
                StarXLiquidVariant.SCULPTED to "AI orb & caustics",
                StarXLiquidVariant.SOFT to "Calm matte Bento",
                StarXLiquidVariant.SOLID to "Tables & threads",
                StarXLiquidVariant.ACCESSIBLE to "High-contrast solid"
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.xl))
                    .background(Color.Transparent)
                    .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.xl))
                    .padding(if (isNarrow) 12.dp else 18.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        "Functional Layer Materials (text remains crisp on separated optical layer)",
                        color = colors.textSecondary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium
                    )
                    Row(
                        modifier = if (isNarrow) Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()) else Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        materials.forEach { (variant, desc) ->
                            val cardMod = if (isNarrow) Modifier.width(156.dp).height(148.dp) else Modifier.weight(1f).height(148.dp)
                            StarXGlassSurface(
                                variant = variant,
                                shape = RoundedCornerShape(StarXRadii.xl),
                                cornerRadiusDp = StarXRadii.xl,
                                lightAngle = Offset(activeLightX, activeLightY),
                                refractionStrength = refractionStrength,
                                morphProgress = morphProgress,
                                modifier = cardMod
                            ) {
                                Column(
                                    modifier = Modifier.fillMaxSize().padding(14.dp),
                                    verticalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(StarXRadii.capsule))
                                            .background(colors.contentSurface.copy(alpha = 0.84f))
                                            .border(1.dp, colors.hairline.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.capsule))
                                            .padding(horizontal = 10.dp, vertical = 3.dp)
                                    ) {
                                        Text(
                                            variant.name,
                                            color = colors.accentOnSurface,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1
                                        )
                                    }
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(desc, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 2)
                                        Text(
                                            "EUR 48,920 • 99.4%",
                                            color = colors.textSecondary,
                                            fontSize = 11.sp,
                                            maxLines = 1,
                                            style = TextStyle(fontFeatureSettings = "tnum")
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(colors.contentSurface)
            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = colors.textPrimary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(end = 8.dp))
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
private fun SliderRow(label: String, value: Float, range: ClosedFloatingPointRange<Float>, onChange: (Float) -> Unit, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    Column(modifier = modifier) {
        Text("$label: ${formatFloat(value, 2)}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
        Slider(
            value = value,
            onValueChange = onChange,
            valueRange = range,
            thumb = {
                Box(
                    Modifier
                        .size(16.dp)
                        .clip(CircleShape)
                        .background(colors.accent)
                        .border(2.dp, colors.contentSurface, CircleShape)
                )
            },
            track = { sliderState ->
                SliderDefaults.Track(
                    sliderState = sliderState,
                    colors = SliderDefaults.colors(
                        activeTrackColor = colors.accent,
                        inactiveTrackColor = colors.hairline
                    ),
                    drawStopIndicator = null,
                    thumbTrackGapSize = 0.dp
                )
            },
            colors = SliderDefaults.colors(
                thumbColor = colors.accent,
                activeTrackColor = colors.accent,
                inactiveTrackColor = colors.hairline
            )
        )
    }
}
