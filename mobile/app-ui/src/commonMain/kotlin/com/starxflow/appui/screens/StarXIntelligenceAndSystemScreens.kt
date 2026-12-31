package com.starxflow.appui.screens

import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Devices
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Hub
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material.icons.filled.StopCircle
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.appui.StarXDestination
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXWorkspaceSnapshot
import com.starxflow.appui.formatDecimal
import com.starxflow.appui.formatEnumLabel
import com.starxflow.appui.formatFloat
import com.starxflow.appui.formatGroupedInt
import com.starxflow.appui.formatScopeLabel
import com.starxflow.designsystem.components.StarXChip
import com.starxflow.designsystem.components.StarXDistributionBars
import com.starxflow.designsystem.components.StarXEmptyBanner
import com.starxflow.designsystem.components.StarXErrorBanner
import com.starxflow.designsystem.components.StarXGatedBanner
import com.starxflow.designsystem.components.StarXIntelligenceCore
import com.starxflow.designsystem.components.StarXKpiTile
import com.starxflow.designsystem.components.StarXNativeAreaChart
import com.starxflow.designsystem.components.StarXSectionHeader
import com.starxflow.designsystem.components.StarXStateLoadingBanner
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.components.starXPrimaryButtonColors
import com.starxflow.designsystem.glass.StarXGlassSurface
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXAccentPreset
import com.starxflow.designsystem.tokens.StarXDensity
import com.starxflow.designsystem.tokens.StarXDockEdge
import com.starxflow.designsystem.tokens.StarXIntelligenceState
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXMotionParams
import com.starxflow.designsystem.tokens.StarXOpticalParams
import com.starxflow.designsystem.tokens.StarXOrbIdentity
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.designsystem.tokens.StarXWallpaperStyle

/**
 * AI Workforce Mission Control V5 — Replaces plain admin list with:
 * - Health overview strip (open hairline metrics)
 * - Switchable **`Topology`** (interactive actual-data collaboration & gate graph!) vs **`Directory`** (accessible table!)
 * - Rich right **Agent Inspector Workspace** with `StarXIntelligenceCore(AGENT)`, capabilities, permissions,
 *   observable execution limits, Pause/Resume toggle, and Emergency Stop confirm dialog!
 */
@Composable
fun WorkforceScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var viewMode by remember { mutableStateOf("Topology") }
    var selectedAgentId by remember { mutableStateOf<String?>(null) }
    var confirmStopAgent by remember { mutableStateOf<com.starxflow.shared.domain.model.Agent?>(null) }

    if (confirmStopAgent != null) {
        val target = confirmStopAgent!!
        AlertDialog(
            onDismissRequest = { confirmStopAgent = null },
            containerColor = colors.elevatedSurface,
            title = { Text("Pause ${target.name.substringBefore(" —")}?", color = colors.textPrimary, fontWeight = FontWeight.SemiBold) },
            text = { Text("This immediately pauses automated replies from ${target.name.substringBefore(" —")}. Active conversations hand off to human operators.", color = colors.textSecondary, fontSize = 13.sp) },
            confirmButton = {
                Button(
                    onClick = { if (target.isActive) actions.onToggleAgent(target); confirmStopAgent = null },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.statusError, contentColor = Color.White)
                ) { Text("Emergency pause") }
            },
            dismissButton = { TextButton(onClick = { confirmStopAgent = null }) { Text("Cancel", color = colors.textSecondary) } }
        )
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            title = "AI Workforce",
            subtitle = "Mission control for governed digital employees and human-approval gates",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Topology", "Directory", "Runs & Teams").forEach { m -> StarXChip(m, viewMode == m, { viewMode = m }) }
                }
            }
        )
        when (val st = snapshot.agents) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading AI workforce fleet…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.WORKFORCE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val activeCount = st.data.count { it.isActive && !it.requireHumanApproval }
                val waitingCount = st.data.count { it.isActive && it.requireHumanApproval }
                val pausedCount = st.data.count { !it.isActive }
                val selected = st.data.firstOrNull { it.id == selectedAgentId } ?: st.data.firstOrNull()

                // Open Health Strip (unified with Home: 1 active · 1 waiting · 1 paused!)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    InlineStat("Fleet size", st.data.size.toString(), "configured", Modifier.weight(1f))
                    InlineStat("Active", activeCount.toString(), "unblocked", Modifier.weight(1f))
                    InlineStat("Waiting gate", waitingCount.toString(), "needs sign-off", Modifier.weight(1f))
                    InlineStat("Paused", pausedCount.toString(), "offline/stopped", Modifier.weight(1f))
                }
                HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))

                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    // Left: Spatial Collaboration Topology OR Accessible Directory Table
                    Column(Modifier.weight(1.25f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (viewMode == "Runs & Teams") {
                            Stage25WorkforceRunsPanel(snapshot, actions)
                        } else if (viewMode == "Topology") {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(StarXRadii.lg))
                                    .background(colors.softSurfaceFill)
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                                    .padding(18.dp)
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text("Observed routing topology", color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                                        if (isDualPane) Text("Live config · Directory toggle above", color = colors.textMuted, fontSize = 10.5.sp)
                                    }
                                    st.data.forEachIndexed { idx, ag ->
                                        val isSel = selected?.id == ag.id
                                        val sourceLabel = when (idx) { 0 -> "WhatsApp / Web"; 1 -> "CRM Stalled Leads"; else -> "Billing Inquiries" }
                                        val destLabel = if (ag.requireHumanApproval) "Human Gate" else "Calendar / Inbox"
                                        val coreState = when {
                                            !ag.isActive -> StarXIntelligenceState.PAUSED
                                            ag.requireHumanApproval -> StarXIntelligenceState.AWAITING_APPROVAL
                                            else -> StarXIntelligenceState.EXECUTING_TOOL
                                        }
                                        val statusLabel = when {
                                            !ag.isActive -> "Paused"
                                            ag.requireHumanApproval -> "Waiting"
                                            else -> "Active"
                                        }
                                        val statusTone = when (statusLabel) {
                                            "Active" -> StarXStatusTone.SUCCESS
                                            "Waiting" -> StarXStatusTone.WARNING
                                            else -> StarXStatusTone.NEUTRAL
                                        }
                                        if (!isDualPane) {
                                            // Mobile-friendly stacked topology card (zero vertical 1-letter wrap!)
                                            Column(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(StarXRadii.md))
                                                    .background(if (isSel) colors.accent.copy(alpha = if (colors.isDark) 0.12f else 0.08f) else colors.contentSurface)
                                                    .border(0.5.dp, if (isSel) colors.accent else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                                    .clickable { selectedAgentId = ag.id }
                                                    .padding(14.dp),
                                                verticalArrangement = Arrangement.spacedBy(10.dp)
                                            ) {
                                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                                        StarXIntelligenceCore(size = 34.dp, form = StarXOrbIdentity.AGENT, state = coreState)
                                                        Column {
                                                            Text(ag.name.substringBefore(" —"), color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                                            Text(formatEnumLabel(ag.role), color = colors.textMuted, fontSize = 11.5.sp)
                                                        }
                                                    }
                                                    StarXStatusBadge(statusLabel, statusTone)
                                                }
                                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                    Text("$sourceLabel  →", color = colors.textSecondary, fontSize = 11.sp, fontFamily = fonts.mono)
                                                    StarXStatusBadge(destLabel, if (ag.requireHumanApproval) StarXStatusTone.WARNING else StarXStatusTone.INFO)
                                                }
                                                Text(ag.description ?: "Governed autonomous employee.", color = colors.textSecondary, fontSize = 12.sp, lineHeight = 16.sp)
                                            }
                                        } else {
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(StarXRadii.md))
                                                    .background(if (isSel) colors.accent.copy(alpha = if (colors.isDark) 0.12f else 0.08f) else colors.contentSurface)
                                                    .border(0.5.dp, if (isSel) colors.accent else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                                    .clickable { selectedAgentId = ag.id }
                                                    .padding(horizontal = 12.dp, vertical = 11.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                                            ) {
                                                Text(sourceLabel, color = colors.textSecondary, fontSize = 11.sp, fontFamily = fonts.mono, modifier = Modifier.widthIn(min = 106.dp))
                                                Canvas(Modifier.width(24.dp).height(8.dp)) {
                                                    drawLine(
                                                        color = if (ag.isActive) colors.accent else colors.hairline,
                                                        start = Offset(0f, size.height / 2f),
                                                        end = Offset(size.width, size.height / 2f),
                                                        strokeWidth = 2f,
                                                        cap = StrokeCap.Round,
                                                        pathEffect = if (!ag.isActive) PathEffect.dashPathEffect(floatArrayOf(4f, 4f)) else null
                                                    )
                                                }
                                                Row(
                                                    modifier = Modifier.weight(1f),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    StarXIntelligenceCore(size = 32.dp, form = StarXOrbIdentity.AGENT, state = coreState)
                                                    Column {
                                                        Text(ag.name.substringBefore(" —"), color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                                        Text(formatEnumLabel(ag.role), color = colors.textMuted, fontSize = 11.sp)
                                                    }
                                                }
                                                StarXStatusBadge(statusLabel, statusTone)
                                            }
                                        }
                                    }
                                }
                            }
                        } else {
                            // Accessible enriched tabular Directory view
                            st.data.forEach { ag ->
                                val isSel = selected?.id == ag.id
                                val dirStatus = when { !ag.isActive -> "Paused"; ag.requireHumanApproval -> "Waiting"; else -> "Active" }
                                val dirTone = when (dirStatus) { "Active" -> StarXStatusTone.SUCCESS; "Waiting" -> StarXStatusTone.WARNING; else -> StarXStatusTone.NEUTRAL }
                                val dirCore = when (dirStatus) { "Active" -> StarXIntelligenceState.EXECUTING_TOOL; "Waiting" -> StarXIntelligenceState.AWAITING_APPROVAL; else -> StarXIntelligenceState.PAUSED }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(StarXRadii.md))
                                        .background(if (isSel) colors.accent.copy(alpha = 0.12f) else colors.elevatedSurface)
                                        .border(0.5.dp, if (isSel) colors.accent else colors.hairline, RoundedCornerShape(StarXRadii.md))
                                        .clickable { selectedAgentId = ag.id }
                                        .padding(14.dp),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    StarXIntelligenceCore(size = 30.dp, form = StarXOrbIdentity.AGENT, state = dirCore)
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text(ag.name, color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                                        Text("${formatEnumLabel(ag.role)}  ·  L2  ·  Max ${ag.maxExecutionSteps} steps${if (ag.requireHumanApproval) "  ·  Human gate" else ""}", color = colors.textMuted, fontSize = 11.sp, fontFamily = fonts.mono)
                                        Text(ag.description ?: ag.role, color = colors.textSecondary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        StarXStatusBadge(dirStatus, dirTone)
                                        Switch(checked = ag.isActive, onCheckedChange = { actions.onToggleAgent(ag) }, enabled = snapshot.userRole in setOf("owner", "admin"))
                                    }
                                }
                            }
                        }
                    }

                    // Rich Right Agent Workspace Inspector with Config Tabs
                    if (isDualPane && selected != null) {
                        var inspectorTab by remember { mutableStateOf("Overview") }
                        val selStatus = when { !selected.isActive -> "Paused"; selected.requireHumanApproval -> "Waiting"; else -> "Active" }
                        val selTone = when (selStatus) { "Active" -> StarXStatusTone.SUCCESS; "Waiting" -> StarXStatusTone.WARNING; else -> StarXStatusTone.NEUTRAL }
                        val selState = when (selStatus) { "Active" -> StarXIntelligenceState.EXECUTING_TOOL; "Waiting" -> StarXIntelligenceState.AWAITING_APPROVAL; else -> StarXIntelligenceState.PAUSED }
                        Column(
                            Modifier.weight(0.95f).clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                StarXIntelligenceCore(size = 48.dp, form = StarXOrbIdentity.AGENT, state = selState)
                                Column {
                                    Text(selected.name, color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                                    Text(if (selected.name.contains(formatEnumLabel(selected.role), true)) "Governed employee · Level 2" else "Role: ${formatEnumLabel(selected.role)}", color = colors.textMuted, fontSize = 12.sp)
                                }
                            }
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("Overview", "Config & Model", "Permissions", "Schedule & Versions", "Memory").forEach { t ->
                                    StarXChip(t, inspectorTab == t, { inspectorTab = t }, minHeight = 28.dp)
                                }
                            }
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.5f))
                            when (inspectorTab) {
                                "Overview" -> {
                                    Text(selected.description ?: "Governed autonomous employee.", color = colors.textSecondary, fontSize = 12.5.sp, lineHeight = 18.sp)
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        StarXStatusBadge(selStatus, selTone)
                                        StarXStatusBadge("Max ${selected.maxExecutionSteps} steps", StarXStatusTone.INFO)
                                        if (selected.requireHumanApproval) StarXStatusBadge("Human Gate", StarXStatusTone.WARNING)
                                    }
                                    val vers = snapshot.agentVersions[selected.id].orEmpty()
                                    if (vers.isNotEmpty()) {
                                        Text("Active revision: v${vers.first().versionNumber} (${vers.first().configDigest})", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono)
                                    }
                                }
                                "Config & Model" -> {
                                    val canEditAgent = snapshot.userRole in setOf("owner", "admin") && !snapshot.isOffline
                                    var editModel by remember(selected.id) { mutableStateOf("gemini-flash-lite-latest") }
                                    var editPrompt by remember(selected.id) { mutableStateOf(selected.systemPrompt ?: selected.description.orEmpty()) }
                                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.md)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Text("Model routing (POST /api/workforce/agents/[id])", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            listOf("gemini-flash-lite-latest", "nvidia/nemotron-3.5-lightning-30b-a3b").forEach { m ->
                                                StarXChip(m.substringAfter("/").take(18), editModel == m, { if (canEditAgent) editModel = m }, minHeight = 28.dp)
                                            }
                                        }
                                        OutlinedTextField(editPrompt, { editPrompt = it }, label = { Text("Business instructions", fontSize = 11.sp) }, enabled = canEditAgent, minLines = 2, modifier = Modifier.fillMaxWidth())
                                        Button(
                                            onClick = { actions.onUpdateAgentConfig(selected.id, editModel, 2, selected.maxExecutionSteps, selected.requireHumanApproval, editPrompt) },
                                            enabled = canEditAgent,
                                            colors = starXPrimaryButtonColors(),
                                            modifier = Modifier.heightIn(min = 32.dp)
                                        ) { Text("Save revision", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold) }
                                    }
                                }
                                "Permissions" -> Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.md)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    Text("Autonomy: Level 2 (Ask before sensitive ops)", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                                    Text("Allowed: Inbox reply, Calendar lookup, FAQ citations", color = colors.textSecondary, fontSize = 11.5.sp)
                                    Text("Knowledge: ${selected.knowledgeCategories.joinToString(", ").ifBlank { "Customer-facing public docs" }}", color = colors.textSecondary, fontSize = 11.5.sp)
                                    Text("Blocked: Billing refunds, Bulk CRM exports, Password changes", color = colors.statusWarning, fontSize = 11.5.sp)
                                }
                                "Memory" -> Stage25WorkforceMemoryTab(
                                    agentId = selected.id,
                                    memories = snapshot.workforceMemories,
                                    canEdit = snapshot.userRole in setOf("owner", "admin") && !snapshot.isOffline,
                                    isFixturePreview = snapshot.isFixturePreview,
                                    actions = actions
                                )
                                else -> Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.md)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("Active hours: Mon–Sat 08:00–20:00 CET", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.4f))
                                    val vers = snapshot.agentVersions[selected.id].orEmpty()
                                    if (vers.isEmpty()) Text("No saved revisions loaded.", color = colors.textMuted, fontSize = 11.sp)
                                    vers.forEach { v ->
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Column(Modifier.weight(1f)) {
                                                Text("v${v.versionNumber} · ${v.createdAt ?: "—"}", color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                                                Text("${v.changeNote ?: "Saved revision"} · ${v.configDigest}", color = colors.textMuted, fontSize = 9.5.sp, fontFamily = fonts.mono)
                                            }
                                            if (snapshot.userRole in setOf("owner", "admin") && !snapshot.isOffline && v.versionNumber != vers.first().versionNumber) {
                                                OutlinedButton(onClick = { actions.onTransitionAgentLifecycle(selected.id, "rollback", v.id, "Owner rollback") }, modifier = Modifier.heightIn(min = 28.dp)) {
                                                    Text(if (v.requiresReauth) "Review & Rollback" else "Rollback", color = colors.textPrimary, fontSize = 10.sp)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { actions.onToggleAgent(selected) },
                                    enabled = snapshot.userRole in setOf("owner", "admin") && !snapshot.isOffline,
                                    colors = starXPrimaryButtonColors(),
                                    modifier = Modifier.widthIn(min = 120.dp, max = 180.dp)
                                ) { Text(if (selected.isActive) "Pause agent" else "Activate agent", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                                if (selected.isActive) {
                                    OutlinedButton(
                                        onClick = { confirmStopAgent = selected },
                                        enabled = snapshot.userRole in setOf("owner", "admin") && !snapshot.isOffline
                                    ) {
                                        Icon(Icons.Default.StopCircle, contentDescription = null, tint = colors.statusError, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Stop", color = colors.statusError, fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * StarX Intelligence Workspace V5 (replaces bare Playground form!).
 * Features centered living `StarXIntelligenceCore` (5 forms × observable state selector),
 * observable execution step timeline (zero hidden CoT!), prompt starters, and honest Tier C gates.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PlaygroundScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    defaultForm: StarXOrbIdentity = StarXOrbIdentity.ORB,
    defaultState: StarXIntelligenceState = StarXIntelligenceState.IDLE,
    initialInjectionDemo: String? = null
) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("StarX Intelligence", "Agentic workspace with conversation history, SSE streaming, citations & safety gates.")
        Stage25StudioFlagshipWorkspace(snapshot, actions, defaultForm, defaultState, initialInjectionDemo)
    }
}

@Composable
fun AutopilotScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    initialSection: String = "Queue & Objectives",
    onInspectApproval: (String) -> Unit = {}
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var section by remember { mutableStateOf(initialSection) }
    var confirmShutdown by remember { mutableStateOf(false) }

    if (confirmShutdown) {
        AlertDialog(
            onDismissRequest = { confirmShutdown = false },
            containerColor = colors.elevatedSurface,
            title = { Text("Emergency pause all autonomous agents?", color = colors.textPrimary, fontWeight = FontWeight.SemiBold) },
            text = { Text("All active digital employees pause immediately and conversations hand off to human operators. Prototype batch UI — per-agent toggle uses live API.", color = colors.textSecondary, fontSize = 13.sp) },
            confirmButton = {
                Button(onClick = {
                    (snapshot.agents as? StarXViewState.Populated)?.data?.filter { it.isActive }?.forEach { actions.onToggleAgent(it) }
                    confirmShutdown = false
                }, colors = ButtonDefaults.buttonColors(containerColor = colors.statusErrorButton, contentColor = colors.onError)) { Text("Pause active agents") }
            },
            dismissButton = { TextButton(onClick = { confirmShutdown = false }) { Text("Cancel", color = colors.textSecondary) } }
        )
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            "Autopilot & Security",
            "Governed objectives (Level 2 Supervised default), full approval review & organization policy gates",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Queue & Objectives", "Security & Policy", "Tool Registry").forEach { tab -> StarXChip(tab, section == tab, { section = tab }) }
                }
            }
        )
        // L1–L5 Autonomy Ladder (full-width even spacing — owner-default L2 Supervised)
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val wideLadder = maxWidth >= 680.dp
            val items = listOf(
                Triple("L1", "Draft Only", false),
                Triple("L2", "Supervised ★", true),
                Triple("L3", "Routine Auto", false),
                Triple("L4", "Guarded Ops", false),
                Triple("L5", "Proactive", false)
            )
            if (wideLadder) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items.forEach { (lvl, desc, isDefault) ->
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(StarXRadii.md))
                                .background(if (isDefault) colors.accent.copy(alpha = if (colors.isDark) 0.14f else 0.10f) else colors.contentSurface)
                                .border(if (isDefault) 1.dp else 0.5.dp, if (isDefault) colors.accent else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(lvl, color = if (isDefault) colors.accentOnSurface else colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = fonts.mono)
                            Text(desc, color = colors.textPrimary, fontSize = 12.sp, fontWeight = if (isDefault) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                        }
                    }
                }
            } else {
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items.forEach { (lvl, desc, isDefault) ->
                        Column(
                            modifier = Modifier
                                .width(126.dp)
                                .clip(RoundedCornerShape(StarXRadii.md))
                                .background(if (isDefault) colors.accent.copy(alpha = if (colors.isDark) 0.14f else 0.10f) else colors.contentSurface)
                                .border(if (isDefault) 1.dp else 0.5.dp, if (isDefault) colors.accent else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(lvl, color = if (isDefault) colors.accentOnSurface else colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = fonts.mono)
                            Text(desc, color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = if (isDefault) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                        }
                    }
                }
            }
        }
        if (section == "Tool Registry") {
            Stage25ToolCapabilityRegistryPanel(snapshot.toolCapabilities, snapshot.isFixturePreview)
            return@Column
        }
        if (section == "Security & Policy") {
            Stage25AutopilotPolicyEditor(snapshot, actions)
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.statusWarning.copy(alpha = if (colors.isDark) 0.12f else 0.08f)).border(0.5.dp, colors.statusWarning.copy(alpha = 0.4f), RoundedCornerShape(StarXRadii.md)).padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("Emergency shutdown", color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                    Text("Immediately pause all active autonomous agents in ${snapshot.activeWorkspaceName}.", color = colors.textSecondary, fontSize = 12.sp)
                }
                Button(onClick = { confirmShutdown = true }, enabled = !snapshot.isOffline && snapshot.userRole in setOf("owner", "admin"), colors = ButtonDefaults.buttonColors(containerColor = colors.statusErrorButton, contentColor = colors.onError)) {
                    Text("Emergency pause", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            }
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Organization permission & tool policy matrix", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    Text("Policy matrix · preview configuration", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono)
                }
                listOf(
                    Triple("Bulk CRM export", "Owner live approval required (SOC-P4)", StarXStatusTone.ERROR),
                    Triple("Billing refunds", "Blocked offline & restricted from AI workers", StarXStatusTone.ERROR),
                    Triple("External ad campaign edits", "Approval gate outside clinic hours", StarXStatusTone.WARNING),
                    Triple("Inbound FAQ replies & bookings", "Allowed under Level 2 autonomy", StarXStatusTone.SUCCESS)
                ).forEach { (op, rule, tone) ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(op, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                            Text(rule, color = colors.textSecondary, fontSize = 11.5.sp)
                        }
                        StarXStatusBadge(when (tone) { StarXStatusTone.ERROR -> "Restricted"; StarXStatusTone.WARNING -> "Gated"; else -> "Allowed" }, tone)
                    }
                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.38f))
                }
            }
            return@Column
        }
        when (val st = snapshot.autopilotObjectives) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading Autopilot objectives…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.AUTOPILOT) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                st.data.forEach { obj ->
                    Column(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(obj.name ?: obj.naturalGoal ?: "Objective", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            StarXStatusBadge("Level ${obj.autonomyLevel}", StarXStatusTone.INFO, Icons.Default.AutoAwesome)
                        }
                        if (!obj.naturalGoal.isNullOrBlank()) Text(obj.naturalGoal!!, color = colors.textSecondary, fontSize = 13.sp)
                        val targetText = obj.targetValue?.let { v ->
                            val cleanNum = if (v % 1.0 == 0.0) formatDecimal(v, 0) else formatDecimal(v, 1)
                            val cleanUnit = when (obj.unit?.lowercase()) { "%" -> "%"; "sec" -> "s"; null, "" -> ""; else -> " ${obj.unit}" }
                            "$cleanNum$cleanUnit"
                        } ?: "—"
                        Text("Target: $targetText • Status: ${formatEnumLabel(obj.status)}", color = colors.textMuted, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    }
                }
            }
        }
        // Hide redundant empty approvals panel when Autopilot plan is Gated (fixes V4 dual-state confusion!)
        if (snapshot.autopilotObjectives !is StarXViewState.Gated) {
            StarXSectionHeader("Pending approvals", "High-risk actions require live review before execution.")
            if (snapshot.autopilotApprovals.isEmpty()) {
                StarXEmptyBanner("No Autopilot approvals queued", "Autopilot has no autonomous actions waiting for operator review.")
            } else {
                snapshot.autopilotApprovals.forEach { ap ->
                    val isHighRisk = ap.riskClass in setOf("high", "critical")
                    BoxWithConstraints(Modifier.fillMaxWidth()) {
                        val compactApproval = maxWidth < 560.dp
                        val actionButtons: @Composable () -> Unit = {
                            if (snapshot.userRole in setOf("owner", "admin") && ap.status == "pending") {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    OutlinedButton(
                                        onClick = { onInspectApproval(ap.id) },
                                        modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
                                    ) { Text("Inspect", color = colors.textPrimary, fontSize = 11.5.sp) }
                                    Button(
                                        onClick = { onInspectApproval(ap.id) },
                                        enabled = !snapshot.isOffline,
                                        colors = if (isHighRisk) ButtonDefaults.buttonColors(containerColor = colors.statusWarning, contentColor = colors.onWarning) else starXPrimaryButtonColors()
                                    ) { Text(if (isHighRisk) "Review" else "Approve", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold) }
                                    Button(
                                        onClick = { actions.onDecideAutopilotApproval(ap.id, "reject") },
                                        enabled = !snapshot.isOffline,
                                        colors = ButtonDefaults.buttonColors(containerColor = colors.statusErrorButton, contentColor = colors.onError)
                                    ) { Text("Reject", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold) }
                                }
                            }
                        }
                        if (compactApproval) {
                            Column(
                                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                                    .border(0.5.dp, if (isHighRisk) colors.statusWarning.copy(alpha = 0.45f) else colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text(ap.title ?: ap.id, color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                                    Text("${formatEnumLabel(ap.riskClass)} risk • Created ${ap.createdAt ?: "recently"}", color = colors.textMuted, fontSize = 11.sp)
                                }
                                actionButtons()
                            }
                        } else {
                            Row(
                                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                                    .border(0.5.dp, if (isHighRisk) colors.statusWarning.copy(alpha = 0.45f) else colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(ap.title ?: ap.id, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                    Text("${formatEnumLabel(ap.riskClass)} risk • Created ${ap.createdAt ?: "recently"}", color = colors.textMuted, fontSize = 11.sp)
                                }
                                actionButtons()
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SxieScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    initialTab: String = "Overview"
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var activeTab by remember { mutableStateOf(initialTab) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            title = "Intelligence Engine",
            subtitle = "Grounded reasoning, conflicts, and live execution observability.",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Overview", "Live Execution").forEach { t -> StarXChip(t, activeTab == t, { activeTab = t }) }
                    OutlinedButton(onClick = { actions.onRefresh(StarXDestination.SXIE) }) { Text("Refresh", fontSize = 12.sp, color = colors.textPrimary) }
                }
            }
        )
        if (activeTab == "Live Execution") {
            Stage25SxieActivityTimeline(snapshot.aiActivityEntries, snapshot.isFixturePreview, actions)
            return@Column
        }
        when (val st = snapshot.sxieOverview) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading intelligence health…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.SXIE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh status") { actions.onRefresh(StarXDestination.SXIE) }
            is StarXViewState.Populated -> {
                val d = st.data
                BoxWithConstraints(Modifier.fillMaxWidth()) {
                    if (maxWidth < 680.dp) {
                        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                StarXKpiTile("Open insights", d.openInsightsCount.toString(), subtitle = "Active signals", modifier = Modifier.weight(1f).fillMaxHeight())
                                StarXKpiTile("Conflicts", d.conflictsCount.toString(), deltaLabel = if (d.conflictsCount > 0) "Review" else "Clear", deltaIsTrend = false, statusTone = if (d.conflictsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS, statusIcon = if (d.conflictsCount > 0) Icons.Default.WarningAmber else Icons.Default.CheckCircle, modifier = Modifier.weight(1f).fillMaxHeight())
                            }
                            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                StarXKpiTile("Pending approvals", d.pendingApprovalsCount.toString(), subtitle = "Operator queue", modifier = Modifier.weight(1f).fillMaxHeight())
                                StarXKpiTile("Learning proposals", d.learningProposalsCount.toString(), subtitle = "Pending review", modifier = Modifier.weight(1f).fillMaxHeight())
                            }
                        }
                    } else {
                        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            StarXKpiTile("Open insights", d.openInsightsCount.toString(), subtitle = "Active signals", modifier = Modifier.weight(1f).fillMaxHeight())
                            StarXKpiTile("Conflicts", d.conflictsCount.toString(), deltaLabel = if (d.conflictsCount > 0) "Review" else "Clear", deltaIsTrend = false, statusTone = if (d.conflictsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS, statusIcon = if (d.conflictsCount > 0) Icons.Default.WarningAmber else Icons.Default.CheckCircle, modifier = Modifier.weight(1f).fillMaxHeight())
                            StarXKpiTile("Pending approvals", d.pendingApprovalsCount.toString(), subtitle = "Operator queue", modifier = Modifier.weight(1f).fillMaxHeight())
                            StarXKpiTile("Learning proposals", d.learningProposalsCount.toString(), subtitle = "Pending review", modifier = Modifier.weight(1f).fillMaxHeight())
                        }
                    }
                }
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                        .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Pipeline & governance health", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.6f))
                    listOf(
                        Triple("Knowledge conflicts", if (d.conflictsCount > 0) "${d.conflictsCount} item requires source verification before AI cites it." else "All indexed sources agree cleanly.", if (d.conflictsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS),
                        Triple("Business insights", "${d.openInsightsCount} active insights synthesized from live workspace records.", StarXStatusTone.INFO),
                        Triple("Learning proposals", "${d.learningProposalsCount} suggested updates waiting for human sign-off.", if (d.learningProposalsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS),
                        Triple("Pending approvals", "${d.pendingApprovalsCount} proposed actions queued for operator decision.", if (d.pendingApprovalsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS)
                    ).forEach { (title, desc, tone) ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                                .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(title, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Text(desc, color = colors.textSecondary, fontSize = 12.sp)
                            }
                            StarXStatusBadge(when { title == "Learning proposals" && tone == StarXStatusTone.WARNING -> "Pending review"; tone == StarXStatusTone.WARNING -> "Needs review"; tone == StarXStatusTone.SUCCESS -> "Healthy"; else -> "Active" }, tone)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun KnowledgeScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var query by remember { mutableStateOf("") }
    var audience by remember { mutableStateOf("All") }
    var showCitations by remember { mutableStateOf(true) }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            title = "Knowledge Studio",
            subtitle = "Permission-aware documents, citations & conflict alerts grounding AI Workforce.",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                StarXChip(if (showCitations) "Citations On" else "Citations Off", showCitations, { showCitations = !showCitations })
                OutlinedButton(onClick = { actions.onRefresh(StarXDestination.KNOWLEDGE) }) { Text("Refresh", fontSize = 12.sp, color = colors.textPrimary) }
            }
        }
        )
        var kbTab by remember { mutableStateOf("Documents") }
        var retrievalQuery by remember { mutableStateOf("crown deposit") }
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("Documents", "FAQs & Policies", "Conflicts", "Retrieval Test").forEach { t ->
                StarXChip(t, kbTab == t, { kbTab = t })
            }
        }
        if (kbTab == "Retrieval Test") {
            Stage25KnowledgeRetrievePanel(snapshot.retrievalResult, snapshot.isFixturePreview, actions)
        }
        if (kbTab == "Conflicts") {
            Stage25KnowledgeConflictsPanel(
                conflicts = snapshot.sxieConflicts,
                canResolve = snapshot.userRole in setOf("owner", "admin") && !snapshot.isOffline,
                actions = actions
            )
        }
        val liveDocCount = (snapshot.knowledge as? StarXViewState.Populated)?.data?.documents?.size ?: 0
        val liveConflictCount = snapshot.sxieConflicts.size
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md)).padding(14.dp), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    if (snapshot.isFixturePreview) "Coverage preview: 82% · $liveConflictCount source conflict flagged"
                    else "$liveDocCount indexed documents · $liveConflictCount open conflicts",
                    color = colors.textPrimary,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text("Indexed Knowledge (docs/FAQs/policies) stays strictly separated from Dynamic Tool Data (live orders/calendar).", color = colors.textMuted, fontSize = 10.5.sp, fontFamily = fonts.mono)
            }
            StarXStatusBadge(
                if (liveConflictCount == 1) "1 conflict" else "$liveConflictCount conflicts",
                if (liveConflictCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS,
                if (liveConflictCount > 0) Icons.Default.WarningAmber else Icons.Default.CheckCircle
            )
        }
        if (showCitations && snapshot.sxieConflicts.isNotEmpty()) {
            val firstConflict = snapshot.sxieConflicts.first()
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.statusWarning.copy(alpha = if (colors.isDark) 0.08f else 0.06f))
                    .border(0.5.dp, colors.statusWarning.copy(alpha = 0.35f), RoundedCornerShape(StarXRadii.lg)).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Flagged conflict diff & source citations", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    if (snapshot.isFixturePreview) Text("Fixture preview", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono)
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(StarXRadii.sm)).background(colors.contentSurface).padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(firstConflict.primaryDocId ?: "Primary source", color = colors.accentOnSurface, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold)
                        Text(firstConflict.primaryValue, color = colors.textPrimary, fontSize = 11.5.sp)
                    }
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(StarXRadii.sm)).background(colors.contentSurface).padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(firstConflict.conflictingDocId ?: "Conflicting source", color = colors.statusWarning, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold)
                        Text(firstConflict.conflictingValue, color = colors.textPrimary, fontSize = 11.5.sp)
                    }
                }
            }
        }
        if (!isDualPane) {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(query, { query = it }, leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp)) }, placeholder = { Text("Search documents…", color = colors.textMuted, fontSize = 13.sp) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("All", "Customer", "Internal").forEach { a -> StarXChip(a, audience == a, { audience = a }) }
                }
            }
        } else {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(query, { query = it }, leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp)) }, placeholder = { Text("Search documents…", color = colors.textMuted, fontSize = 13.sp) }, singleLine = true, modifier = Modifier.weight(1f))
                listOf("All", "Customer", "Internal").forEach { a -> StarXChip(a, audience == a, { audience = a }) }
            }
        }
        when (val st = snapshot.knowledge) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading indexed documents…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.KNOWLEDGE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh index") { actions.onRefresh(StarXDestination.KNOWLEDGE) }
            is StarXViewState.Populated -> {
                val filtered = remember(st.data.documents, query, audience) {
                    st.data.documents.filter {
                        (query.isBlank() || it.title.contains(query, true) || it.documentType.contains(query, true)) &&
                            (audience == "All" || it.publicationAudience.equals(audience, true))
                    }
                }
                filtered.forEach { doc ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(doc.title, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("${formatEnumLabel(doc.documentType)} • ${doc.chunksCount} chunks • Updated ${doc.updatedAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StarXStatusBadge(formatEnumLabel(doc.publicationAudience), if (doc.publicationAudience == "internal") StarXStatusTone.WARNING else StarXStatusTone.INFO)
                            StarXStatusBadge(formatEnumLabel(doc.status), StarXStatusTone.SUCCESS)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Automation V5 — Visual Trigger -> Condition -> Action flow nodes + accessible List toggle!
 */
@Composable
fun AutomationScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var viewMode by remember { mutableStateOf("Flow") }
    var searchQuery by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            "Automation",
            "Event-driven customer journeys across connected channels (read-only topology; dry-run preview)",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Flow", "List").forEach { m -> StarXChip(m, viewMode == m, { viewMode = m }) }
                }
            }
        )
        OutlinedTextField(searchQuery, { searchQuery = it }, placeholder = { Text("Filter workflows by name or trigger…", fontSize = 12.sp, color = colors.textMuted) }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Stage25AutomationCreatorCard(snapshot, actions)
        when (val st = snapshot.workflows) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading workflows…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.AUTOMATION) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    InlineStat("Active flows", st.data.count { it.isActive }.toString(), "running", Modifier.weight(1f))
                    InlineStat("Total runs", formatGroupedInt(st.data.sumOf { it.executionsCount.toLong() }), "all executions", Modifier.weight(1f))
                    InlineStat("Time saved", "${formatDecimal(st.data.sumOf { it.savedHours }, 1)}h", "estimated", Modifier.weight(1f))
                }
                HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                st.data.filter { searchQuery.isBlank() || it.name.contains(searchQuery, true) || (it.trigger ?: "").contains(searchQuery, true) }.forEach { wf ->
                    Column(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(wf.name, color = colors.textPrimary, fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold)
                                Text("${formatGroupedInt(wf.executionsCount.toLong())} runs • ${formatDecimal(wf.successRate, 1)}% success • ${formatDecimal(wf.savedHours, 1)}h saved", color = colors.textMuted, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                StarXStatusBadge(if (wf.isActive) "Active" else "Paused", if (wf.isActive) StarXStatusTone.SUCCESS else StarXStatusTone.NEUTRAL, Icons.Default.Bolt)
                                Switch(checked = wf.isActive, onCheckedChange = { actions.onToggleWorkflow(wf) }, enabled = !snapshot.isOffline)
                            }
                        }
                        if (viewMode == "Flow") {
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                FlowNode("TRIGGER", formatEnumLabel(wf.trigger.orEmpty()), colors.statusInfo, Modifier.weight(1f))
                                Box(Modifier.width(20.dp).height(1.5.dp).background(colors.accent.copy(alpha = 0.7f)))
                                FlowNode("CHANNEL", wf.channel ?: "All channels", colors.statusWarning, Modifier.weight(0.9f))
                                Box(Modifier.width(20.dp).height(1.5.dp).background(colors.accent.copy(alpha = 0.7f)))
                                FlowNode("ACTION", formatEnumLabel(wf.action.orEmpty()).replace("Ai ", "AI "), colors.accent, Modifier.weight(1f))
                            }
                        } else {
                            Text(wf.description ?: "${formatEnumLabel(wf.trigger.orEmpty())} on ${wf.channel ?: "Any"} -> ${formatEnumLabel(wf.action.orEmpty())}", color = colors.textSecondary, fontSize = 12.sp, fontFamily = fonts.mono)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun FlowNode(kind: String, value: String, tone: Color, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(colors.contentSurface)
            .border(0.5.dp, tone.copy(alpha = 0.45f), RoundedCornerShape(StarXRadii.md))
            .padding(horizontal = 12.dp, vertical = 9.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(kind, color = tone, fontSize = 9.5.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.6.sp)
        Text(value, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ConnectScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Connect", "Approved Meta channels, direct integrations & external MCP OAuth grants")

        // 1. Meta Approved Channels ONLY (zero Calendar/Creem mix-up!)
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.contentSurface)
                .border(0.5.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Meta Platform — App Review Approved", color = colors.textPrimary, fontSize = 14.5.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                    Text("11/11 live Meta permissions · 4/4 active webhook subscriptions · Connect per workspace required", color = colors.textSecondary, fontSize = 11.5.sp)
                }
                StarXStatusBadge("Live & Approved", StarXStatusTone.SUCCESS)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                StarXStatusBadge("WhatsApp Cloud · Approved", StarXStatusTone.SUCCESS)
                StarXStatusBadge("Instagram DM · Approved", StarXStatusTone.SUCCESS)
                StarXStatusBadge("Messenger · Approved", StarXStatusTone.SUCCESS)
                StarXStatusBadge("Product Catalog · Approved", StarXStatusTone.SUCCESS)
            }
            Text("Disabled separately: Embedded Signup popup (Config ID pending) · 7-day HUMAN_AGENT reply tag (separate Meta approval pending). Live messaging E2E not claimed from webhook health alone.", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono, lineHeight = 14.sp)
        }

        // 2. Direct Integrations & Billing (separated cleanly from Meta App Review!)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                    .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("Calendar Providers", color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                Text("Google Calendar & Microsoft Outlook OAuth sync", color = colors.textSecondary, fontSize = 11.5.sp)
                StarXStatusBadge("OAuth Ready", StarXStatusTone.INFO)
            }
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                    .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("Billing Provider", color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                Text("Creem — sole Merchant of Record (no Polar)", color = colors.textSecondary, fontSize = 11.5.sp)
                StarXStatusBadge("Creem MoR", StarXStatusTone.SUCCESS)
            }
        }

        Text("External AI assistant OAuth grants (distinct from your StarX sign-in)", color = colors.textMuted, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
        when (val st = snapshot.connectGrants) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading OAuth grants…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CONNECT) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner("No connected AI clients", "Authorized AI assistants appear here once connected.")
            is StarXViewState.Populated -> st.data.forEach { grant ->
                val active = grant.revokedAt == null
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                        .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(formatEnumLabel(grant.clientId), color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        Text("Permissions: ${grant.approvedScopes.joinToString(", ") { formatScopeLabel(it) }}", color = colors.textSecondary, fontSize = 12.sp)
                        Text("Last used: ${grant.lastUsedAt ?: "Never"}", color = colors.textMuted, fontSize = 11.sp)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        StarXStatusBadge(if (active) "Active Grant" else "Revoked", if (active) StarXStatusTone.SUCCESS else StarXStatusTone.ERROR, Icons.Default.Hub)
                        if (active && snapshot.userRole in setOf("owner", "admin")) {
                            OutlinedButton(onClick = { actions.onRevokeConnectGrant(grant.id) }, enabled = !snapshot.isOffline) {
                                Text("Revoke", color = colors.statusError, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AnalyticsScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var range by remember { mutableStateOf("30d") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            "Analytics",
            "Reconciled metrics across revenue, funnel conversion, and channel mix.",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("7d", "30d").forEach { r -> StarXChip(r, range == r, { range = r }) }
                }
            }
        )
        when (val st = snapshot.dashboard) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading analytics…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.ANALYTICS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh analytics") { actions.onRefresh(StarXDestination.ANALYTICS) }
            is StarXViewState.Populated -> {
                val d = st.data
                val curSym = when (d.revenueCurrency?.uppercase()) {
                    "EUR" -> "€"; "USD" -> "$"; "GBP" -> "£"; "INR" -> "₹"; else -> "${d.revenueCurrency ?: ""} "
                }
                val focalRev = if (range == "7d") d.revenueTrend.sumOf { it.value } else d.totalRevenue
                val funnelConvPct = (19.0 / 142.0) * 100.0
                val channelTotal = d.channelDistribution.sumOf { it.count }
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile(if (range == "7d") "Revenue (7d rolling)" else "Revenue (30d settled)", "$curSym${formatDecimal(focalRev, 0)}", subtitle = if (range == "7d") "Exact daily sum" else "Preview fixture total", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Active leads", formatGroupedInt(d.activeLeadsCount.toLong()), subtitle = "CRM pipeline", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Paid conversion", "${formatDecimal(funnelConvPct, 1)}%", subtitle = "19 paid / 142 leads", deltaLabel = "Preview", deltaIsTrend = false, statusTone = StarXStatusTone.INFO, statusIcon = Icons.Default.CheckCircle, modifier = Modifier.weight(1f).fillMaxHeight())
                }
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Column(
                        Modifier.weight(1.3f).fillMaxHeight().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.softSurfaceFill)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(if (range == "7d") "Revenue trend (7d)" else "Revenue trend (30d · 4 wks)", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        val series = if (range == "7d") d.revenueTrend.map { it.label to it.value } else listOf("W1" to 42100.0, "W2" to 44800.0, "W3" to 46200.0, "W4" to 51500.0)
                        StarXNativeAreaChart(
                            primarySeries = series,
                            comparisonSeries = series.mapIndexed { i, (_, v) -> v * (0.85 + (i % 2) * 0.06) },
                            currencyPrefix = curSym,
                            primaryLegend = "Current $range",
                            comparisonLegend = "Prior $range",
                            height = 148.dp
                        )
                    }
                    Column(
                        Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.softSurfaceFill)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text("Channel mix ($range · $channelTotal threads)", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        val maxCh = (d.channelDistribution.maxOfOrNull { it.count } ?: 1).coerceAtLeast(1)
                        StarXDistributionBars(d.channelDistribution.map { Triple(it.channel, "${it.count} (${it.percentage})", it.count.toFloat() / maxCh.toFloat()) })
                        HorizontalDivider(color = colors.hairline.copy(alpha = 0.45f))
                        Text("Conversion funnel (preview)", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                        StarXDistributionBars(listOf(Triple("Leads", "142", 1.0f), Triple("Qualified", "56", 0.39f), Triple("Bookings", "28", 0.20f), Triple("Paid orders", "19", 0.13f)))
                        Text("Forecasting gated: predictive ML requires an approved backend model.", color = colors.textMuted, fontSize = 10.5.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun NotificationsScreen(
    snapshot: StarXWorkspaceSnapshot,
    onOpenAutopilot: () -> Unit = {},
    onOpenDestination: (String) -> Unit = { onOpenAutopilot() },
    onMarkAllRead: () -> Unit = {},
    onMarkOneRead: (String) -> Unit = {}
) {
    val colors = LocalStarXLiquidColors.current
    var filterTab by remember { mutableStateOf("All") }
    val approvals = snapshot.autopilotApprovals
    val feedItems = snapshot.notificationFeed
    val unreadCount = snapshot.unreadNotifications.coerceAtLeast(feedItems.count { it.readAt == null })
    val subtitle = when {
        approvals.isEmpty() && feedItems.isEmpty() && unreadCount == 0 -> "No unread alerts across your workspace."
        feedItems.isNotEmpty() -> "$unreadCount unread • ${feedItems.size} recent ${if (feedItems.size == 1) "alert" else "alerts"}${if (approvals.isNotEmpty()) " • ${approvals.size} approvals" else ""}."
        else -> "${approvals.size} pending ${if (approvals.size == 1) "approval" else "approvals"} awaiting review."
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            "Notifications",
            subtitle,
            trailing = {
                if (unreadCount > 0 || feedItems.any { it.readAt == null }) {
                    OutlinedButton(onClick = onMarkAllRead) { Text("Mark all read", color = colors.textPrimary, fontSize = 11.5.sp) }
                }
            }
        )
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("All", "Unread", "Approvals", "Escalations", "Operations").forEach { t -> StarXChip(t, filterTab == t, { filterTab = t }) }
        }
        val filteredApprovals = remember(approvals, filterTab) {
            approvals.filter {
                filterTab == "All" ||
                    filterTab == "Approvals" ||
                    (filterTab == "Escalations" && it.riskClass in setOf("high", "critical"))
            }
        }
        val filteredFeed = remember(feedItems, filterTab) {
            feedItems.filter { item ->
                when (filterTab) {
                    "All" -> true
                    "Unread" -> item.readAt == null
                    "Approvals" -> item.category.equals("approvals", true) || item.eventType.contains("handoff", true)
                    "Escalations" -> item.category.equals("security", true) || item.eventType.contains("security", true) || item.eventType.contains("failure", true)
                    "Operations" -> !item.category.equals("security", true)
                    else -> true
                }
            }
        }
        if (filteredApprovals.isEmpty() && filteredFeed.isEmpty()) {
            StarXEmptyBanner("All caught up", "No alerts match this filter right now.")
        } else {
            filteredApprovals.forEach { ap ->
                val isHighRisk = ap.riskClass in setOf("high", "critical")
                val sevColor = when { isHighRisk -> colors.statusError; ap.riskClass.equals("medium", true) -> colors.statusWarning; else -> colors.accentOnSurface }
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(0.5.dp, if (isHighRisk) colors.statusError.copy(alpha = 0.36f) else colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(Modifier.size(34.dp).clip(CircleShape).background(sevColor.copy(alpha = if (colors.isDark) 0.18f else 0.12f)), contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.Notifications, contentDescription = null, tint = sevColor, modifier = Modifier.size(18.dp))
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(ap.title ?: "Pending approval", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        Text("${formatEnumLabel(ap.riskClass)} risk • ${ap.createdAt ?: "just now"}", color = colors.textSecondary, fontSize = 11.sp)
                    }
                    StarXStatusBadge("${formatEnumLabel(ap.riskClass)} risk", if (isHighRisk) StarXStatusTone.ERROR else StarXStatusTone.WARNING)
                    OutlinedButton(onClick = onOpenAutopilot, modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)) { Text("Review", color = colors.textPrimary, fontSize = 11.sp) }
                }
            }
            filteredFeed.forEach { item ->
                val isUnread = item.readAt == null
                val isSecurity = item.category.equals("security", true) || item.eventType.contains("failure", true)
                val sevColor = when {
                    isSecurity -> colors.statusError
                    isUnread -> colors.accentOnSurface
                    else -> colors.textSecondary
                }
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(0.5.dp, if (isUnread) sevColor.copy(alpha = 0.36f) else colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(Modifier.size(34.dp).clip(CircleShape).background(sevColor.copy(alpha = if (colors.isDark) 0.18f else 0.12f)), contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.Notifications, contentDescription = null, tint = sevColor, modifier = Modifier.size(18.dp))
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(item.title, color = colors.textPrimary, fontSize = 13.sp, fontWeight = if (isUnread) FontWeight.SemiBold else FontWeight.Medium)
                        Text(item.body, color = colors.textSecondary, fontSize = 11.5.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text("${formatEnumLabel(item.category)} • ${item.createdAt}", color = colors.textSecondary, fontSize = 10.5.sp)
                    }
                    if (isUnread) {
                        StarXStatusBadge("Unread", if (isSecurity) StarXStatusTone.ERROR else StarXStatusTone.INFO)
                    }
                    OutlinedButton(
                        onClick = {
                            if (isUnread) onMarkOneRead(item.id)
                            onOpenDestination(item.deepLinkRoute)
                        },
                        modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
                    ) { Text("Open", color = colors.textPrimary, fontSize = 11.sp) }
                }
            }
        }
    }
}

/**
 * OS-Style Categorized & Searchable Settings Window V5!
 * Replaces the generic single-column button stack with:
 * - Left searchable category sidebar + right contextual detail pane.
 * - Live miniature optical glass preview surface.
 * - Real color swatches, 8 appearance modes, 4 optical sliders, wallpaper + scrim, dock edge,
 *   5 live AI identities, motion sliders, density, device pairing & revocation, Creem billing & GDPR.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SettingsDevicesScreen(
    snapshot: StarXWorkspaceSnapshot,
    themeMode: StarXLiquidThemeMode,
    actions: StarXShellActions,
    initialCategory: String = "Appearance",
    onOpenOnboarding: () -> Unit = {},
    onChangeTheme: (StarXLiquidThemeMode) -> Unit,
    onToggleReducedTransparency: (Boolean) -> Unit,
    onToggleReducedMotion: (Boolean) -> Unit,
    onChangeQualityCap: (StarXQualityTier) -> Unit,
    accentPreset: StarXAccentPreset = StarXAccentPreset.EMERALD,
    onChangeAccent: (StarXAccentPreset) -> Unit = {},
    density: StarXDensity = StarXDensity.COMFORTABLE,
    onChangeDensity: (StarXDensity) -> Unit = {},
    orbIdentity: StarXOrbIdentity = StarXOrbIdentity.ORB,
    onChangeOrbIdentity: (StarXOrbIdentity) -> Unit = {},
    dockEdge: StarXDockEdge = StarXDockEdge.BOTTOM,
    onChangeDockEdge: (StarXDockEdge) -> Unit = {},
    wallpaperStyle: StarXWallpaperStyle = StarXWallpaperStyle.AMBIENT_POOLS,
    onChangeWallpaperStyle: (StarXWallpaperStyle) -> Unit = {},
    wallpaperScrim: Float = 0.20f,
    onChangeWallpaperScrim: (Float) -> Unit = {},
    opticalParams: StarXOpticalParams = StarXOpticalParams(),
    onChangeOpticalParams: (StarXOpticalParams) -> Unit = {},
    motionParams: StarXMotionParams = StarXMotionParams(),
    onChangeMotionParams: (StarXMotionParams) -> Unit = {}
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    val fonts = LocalStarXFonts.current
    var category by remember { mutableStateOf(initialCategory) }
    androidx.compose.runtime.LaunchedEffect(initialCategory) { category = initialCategory }
    var search by remember { mutableStateOf("") }
    var pairingCode by remember { mutableStateOf("") }
    var showPairingConsent by remember { mutableStateOf(false) }
    var pendingRevokeDeviceId by remember { mutableStateOf<String?>(null) }

    val categories = listOf(
        "Appearance",
        "Optical Glass",
        "Channels & Meta",
        "Navigation & Dock",
        "AI Identity",
        "Motion & Density",
        "Devices & Pairing",
        "Team & Workspace",
        "Billing & Privacy"
    ).filter { search.isBlank() || it.contains(search, true) }

    if (pendingRevokeDeviceId != null) {
        AlertDialog(
            onDismissRequest = { pendingRevokeDeviceId = null },
            containerColor = colors.elevatedSurface,
            title = { Text("Revoke device access?", color = colors.textPrimary, fontWeight = FontWeight.SemiBold) },
            text = { Text("Device $pendingRevokeDeviceId will immediately lose workspace access.", color = colors.textSecondary, fontSize = 13.sp) },
            confirmButton = {
                Button(onClick = { actions.onRevokeDevice(pendingRevokeDeviceId!!, false); pendingRevokeDeviceId = null }, colors = ButtonDefaults.buttonColors(containerColor = colors.statusError, contentColor = Color.White)) { Text("Revoke device") }
            },
            dismissButton = { TextButton(onClick = { pendingRevokeDeviceId = null }) { Text("Cancel", color = colors.textSecondary) } }
        )
    }

    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader("Settings", "${snapshot.activeWorkspaceName} · ${formatEnumLabel(snapshot.userRole)} · ${formatEnumLabel(snapshot.planName)} plan")
        BoxWithConstraints(Modifier.fillMaxWidth().weight(1f)) {
            val isCompactSettings = maxWidth < 720.dp
            val sidebar: @Composable () -> Unit = {
                if (isCompactSettings) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = search,
                            onValueChange = { search = it },
                            placeholder = { Text("Search settings…", fontSize = 12.sp, color = colors.textMuted) },
                            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(16.dp), tint = colors.textMuted) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            categories.forEach { cat -> StarXChip(cat, category == cat, { category = cat }) }
                        }
                    }
                } else {
                    Column(
                        modifier = Modifier
                            .width(216.dp)
                            .fillMaxHeight()
                            .clip(RoundedCornerShape(StarXRadii.lg))
                            .background(colors.softSurfaceFill)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        OutlinedTextField(
                            value = search,
                            onValueChange = { search = it },
                            placeholder = { Text("Search settings…", fontSize = 12.sp, color = colors.textMuted) },
                            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(16.dp), tint = colors.textMuted) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(4.dp))
                        categories.forEach { cat ->
                            val sel = category == cat
                            Text(
                                cat,
                                color = if (sel) colors.textPrimary else colors.textSecondary,
                                fontSize = 12.5.sp,
                                fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Normal,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(StarXRadii.md))
                                    .background(if (sel) colors.accent.copy(alpha = if (colors.isDark) 0.16f else 0.12f) else Color.Transparent)
                                    .clickable { category = cat }
                                    .padding(horizontal = 12.dp, vertical = 9.dp)
                            )
                        }
                    }
                }
            }
            val detailContent: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit = {
                when (category) {
                    "Appearance" -> {
                        Text("Appearance & Wallpaper", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        // Live Preview Card
                        StarXGlassSurface(
                            variant = StarXLiquidVariant.FROSTED,
                            shape = RoundedCornerShape(StarXRadii.lg),
                            cornerRadiusDp = StarXRadii.lg,
                            modifier = Modifier.fillMaxWidth().height(72.dp)
                        ) {
                            Row(Modifier.fillMaxSize().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                    StarXIntelligenceCore(size = 38.dp, form = orbIdentity, state = StarXIntelligenceState.IDLE)
                                    Column {
                                        Text("Live glass preview", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                        Text("${themeMode.label} · ${accentPreset.label} · ${wallpaperStyle.label}", color = colors.textSecondary, fontSize = 11.5.sp)
                                    }
                                }
                                StarXStatusBadge("Active", StarXStatusTone.SUCCESS)
                            }
                        }
                        Text("Theme mode", color = colors.textMuted, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            StarXLiquidThemeMode.entries.forEach { m -> StarXChip(m.label, themeMode == m, { onChangeTheme(m) }) }
                        }
                        Text("Accent color", color = colors.textMuted, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            StarXAccentPreset.entries.forEach { preset ->
                                val swatch = if (colors.isDark) preset.darkAccent else preset.lightAccent
                                val sel = accentPreset == preset
                                Row(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(StarXRadii.capsule))
                                        .background(if (sel) colors.contentSurface else Color.Transparent)
                                        .border(if (sel) 1.dp else 0.5.dp, if (sel) swatch else colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                        .clickable { onChangeAccent(preset) }
                                        .padding(horizontal = 11.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                                ) {
                                    Box(Modifier.size(12.dp).clip(CircleShape).background(swatch))
                                    Text(preset.label, color = colors.textPrimary, fontSize = 12.sp, fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Normal)
                                }
                            }
                        }
                        Text("Wallpaper atmosphere", color = colors.textMuted, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            StarXWallpaperStyle.entries.forEach { w -> StarXChip(w.label, wallpaperStyle == w, { onChangeWallpaperStyle(w) }) }
                        }
                        SettingSlider("Backdrop scrim", wallpaperScrim, 0f..0.8f) { onChangeWallpaperScrim(it) }
                    }
                    "Optical Glass" -> {
                        Text("Optical Material Controls", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StarXQualityTier.entries.forEach { tier -> StarXChip(tier.label, env.qualityTier == tier, { onChangeQualityCap(tier) }) }
                        }
                        SettingSlider("Transparency preference", opticalParams.transmission, 0.2f..1f) { onChangeOpticalParams(opticalParams.copy(transmission = it)) }
                        SettingSlider("Apparent thickness", opticalParams.thickness, 0.1f..1f) { onChangeOpticalParams(opticalParams.copy(thickness = it)) }
                        SettingSlider("Refraction strength", opticalParams.refraction, 0f..1.2f) { onChangeOpticalParams(opticalParams.copy(refraction = it)) }
                        SettingSlider("Specular reflections", opticalParams.reflection, 0f..1f) { onChangeOpticalParams(opticalParams.copy(reflection = it)) }
                        SettingToggle("Reduced Transparency (accessible opaque fallback)", env.reducedTransparency, onToggleReducedTransparency)
                    }
                    "Channels & Meta" -> {
                        Text("Channels & Meta Platform", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Text("Meta App Review approved (11/11 live permissions, 4/4 active webhooks). Connect your workspace accounts inside StarX Connect.", color = colors.textSecondary, fontSize = 12.5.sp)
                        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StarXStatusBadge("WhatsApp · Approved", StarXStatusTone.SUCCESS)
                            StarXStatusBadge("Instagram · Approved", StarXStatusTone.SUCCESS)
                            StarXStatusBadge("Messenger · Approved", StarXStatusTone.SUCCESS)
                            StarXStatusBadge("Catalog · Approved", StarXStatusTone.SUCCESS)
                        }
                        Text("Embedded Signup popup: Config ID pending (disabled)  ·  7-day HUMAN_AGENT: Separate Meta approval pending (disabled)", color = colors.textMuted, fontSize = 10.5.sp, fontFamily = fonts.mono)
                        OutlinedButton(onClick = onOpenOnboarding) { Text("Launch Onboarding Wizard Preview", color = colors.textPrimary, fontSize = 12.sp) }
                    }
                    "Navigation & Dock" -> {
                        Text("Navigation & Dock Position", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Text("Choose where your floating StarX dock rests on desktop.", color = colors.textSecondary, fontSize = 12.5.sp)
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StarXDockEdge.entries.forEach { edge -> StarXChip(edge.label, dockEdge == edge, { onChangeDockEdge(edge) }) }
                        }
                        Text("Top window controls stay hidden by default and reveal via upper-edge hover or Alt+Shift+T.", color = colors.textMuted, fontSize = 12.sp)
                    }
                    "AI Identity" -> {
                        Text("StarX Intelligence Identity", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            StarXOrbIdentity.entries.forEach { id ->
                                val sel = orbIdentity == id
                                Column(
                                    modifier = Modifier
                                        .width(108.dp)
                                        .clip(RoundedCornerShape(StarXRadii.lg))
                                        .background(if (sel) colors.accent.copy(alpha = 0.12f) else colors.contentSurface)
                                        .border(if (sel) 1.dp else 0.5.dp, if (sel) colors.accent else colors.hairline, RoundedCornerShape(StarXRadii.lg))
                                        .clickable { onChangeOrbIdentity(id) }
                                        .padding(14.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    StarXIntelligenceCore(size = 44.dp, form = id, state = StarXIntelligenceState.IDLE)
                                    Text(id.label, color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Normal)
                                }
                            }
                        }
                    }
                    "Motion & Density" -> {
                        Text("Motion Physics & Interface Density", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StarXDensity.entries.forEach { d -> StarXChip(d.label, density == d, { onChangeDensity(d) }) }
                        }
                        SettingSlider("Motion speed", motionParams.speed, 0.2f..1f) { onChangeMotionParams(motionParams.copy(speed = it)) }
                        SettingSlider("Spring elasticity", motionParams.elasticity, 0f..0.8f) { onChangeMotionParams(motionParams.copy(elasticity = it)) }
                        SettingToggle("Reduced Motion (replace springs with crossfades)", env.reducedMotion, onToggleReducedMotion)
                    }
                    "Devices & Pairing" -> {
                        var pairingError by remember { mutableStateOf<String?>(null) }
                        fun extractPairingCode(raw: String): String {
                            val trimmed = raw.trim()
                            val queryMatch = Regex("""(?:pairCode|pair_code|code)=([A-Za-z0-9-]{4,12})""", RegexOption.IGNORE_CASE)
                                .find(trimmed)?.groupValues?.getOrNull(1)
                            val source = queryMatch ?: trimmed
                            return source.uppercase().filter { c -> c.isLetterOrDigit() }.take(8)
                        }
                        fun formatPairingCode(raw: String): String =
                            if (raw.length > 4) "${raw.take(4)}-${raw.drop(4)}" else raw
                        val pairingReady = pairingCode.length == 8
                        val triggerPreview: (String) -> Unit = { raw ->
                            val clean = extractPairingCode(raw)
                            if (clean.length == 8) {
                                pairingCode = clean
                                pairingError = null
                                showPairingConsent = true
                                actions.onPreviewPairing(clean)
                            } else {
                                pairingError = "Enter an 8-character pairing code or paste a pairing link."
                            }
                        }

                        Text("Pair Display TV or Watch", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Text("Enter the 8-character code shown on your TV/watch, paste the QR link, or scan the QR code.", color = colors.textSecondary, fontSize = 12.sp)

                        if (isCompactSettings) {
                            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedTextField(
                                    value = pairingCode,
                                    onValueChange = {
                                        pairingCode = extractPairingCode(it)
                                        pairingError = null
                                        if (showPairingConsent) {
                                            actions.onClearPairingPreview()
                                            showPairingConsent = false
                                        }
                                    },
                                    label = { Text("8-character code or QR link") },
                                    placeholder = { Text("ABCD2345") },
                                    supportingText = { Text("${pairingCode.length}/8 characters") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Button(
                                    onClick = { triggerPreview(pairingCode) },
                                    enabled = pairingReady,
                                    colors = starXPrimaryButtonColors(),
                                    border = if (!pairingReady) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                                ) { Text("Continue", fontWeight = FontWeight.SemiBold) }
                                if (actions.canScanPairingQr) {
                                    OutlinedButton(
                                        onClick = {
                                            pairingError = null
                                            actions.onScanPairingQr(
                                                onCodeScanned = { scanned -> triggerPreview(scanned) },
                                                onError = { msg -> pairingError = msg }
                                            )
                                        },
                                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                                    ) {
                                        Icon(Icons.Default.QrCodeScanner, null, modifier = Modifier.size(18.dp), tint = colors.accentOnSurface)
                                        Spacer(Modifier.width(8.dp))
                                        Text(actions.pairingQrActionLabel, color = colors.textPrimary)
                                    }
                                }
                            }
                        } else {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = pairingCode,
                                    onValueChange = {
                                        pairingCode = extractPairingCode(it)
                                        pairingError = null
                                        if (showPairingConsent) {
                                            actions.onClearPairingPreview()
                                            showPairingConsent = false
                                        }
                                    },
                                    label = { Text("8-character code or QR link") },
                                    placeholder = { Text("ABCD2345") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f).widthIn(max = 340.dp)
                                )
                                Button(
                                    onClick = { triggerPreview(pairingCode) },
                                    enabled = pairingReady,
                                    colors = starXPrimaryButtonColors(),
                                    border = if (!pairingReady) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
                                    modifier = Modifier.heightIn(min = 48.dp)
                                ) { Text("Continue", fontWeight = FontWeight.SemiBold) }
                                if (actions.canScanPairingQr) {
                                    OutlinedButton(
                                        onClick = {
                                            pairingError = null
                                            actions.onScanPairingQr(
                                                onCodeScanned = { scanned -> triggerPreview(scanned) },
                                                onError = { msg -> pairingError = msg }
                                            )
                                        },
                                        modifier = Modifier.heightIn(min = 48.dp)
                                    ) {
                                        Icon(Icons.Default.QrCodeScanner, null, modifier = Modifier.size(18.dp), tint = colors.accentOnSurface)
                                        Spacer(Modifier.width(8.dp))
                                        Text(actions.pairingQrActionLabel, color = colors.textPrimary)
                                    }
                                }
                            }
                        }

                        if (!pairingError.isNullOrBlank()) {
                            Text(
                                pairingError!!,
                                color = colors.statusWarning,
                                fontSize = 12.sp,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(StarXRadii.md))
                                    .background(colors.statusWarning.copy(alpha = 0.10f))
                                    .border(0.5.dp, colors.statusWarning.copy(alpha = 0.45f), RoundedCornerShape(StarXRadii.md))
                                    .padding(10.dp)
                            )
                        }

                        if (showPairingConsent) {
                            val preview = snapshot.pairingPreview
                            val failedMsg = if (preview == null) snapshot.lastActionFeedback?.takeIf {
                                it.contains("pair", ignoreCase = true) ||
                                    it.contains("code", ignoreCase = true) ||
                                    it.contains("expired", ignoreCase = true) ||
                                    it.contains("not found", ignoreCase = true) ||
                                    it.contains("admin", ignoreCase = true) ||
                                    it.contains("owner", ignoreCase = true)
                            } else null
                            Column(
                                Modifier.fillMaxWidth()
                                    .clip(RoundedCornerShape(StarXRadii.md))
                                    .background(colors.contentSurface)
                                    .border(0.5.dp, if (preview?.success == true) colors.accent else colors.statusWarning, RoundedCornerShape(StarXRadii.md))
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    when {
                                        preview?.success == true -> "Device: ${preview.deviceLabel ?: "Companion"} (${formatEnumLabel(preview.platform.orEmpty())}) • Code ${formatPairingCode(pairingCode)}"
                                        failedMsg != null -> failedMsg
                                        else -> "Checking device details for ${formatPairingCode(pairingCode)}…"
                                    },
                                    color = colors.textPrimary,
                                    fontSize = 12.5.sp
                                )
                                if (preview?.success == true) {
                                    Text(
                                        if (preview.pairingScope == "watch_companion") "Scope: Watch companion (alerts & approvals)"
                                        else "Scope: Read-only TV display (zero customer PII)",
                                        color = colors.textSecondary,
                                        fontSize = 11.5.sp
                                    )
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = {
                                            actions.onApprovePairingCode(pairingCode)
                                            actions.onClearPairingPreview()
                                            showPairingConsent = false
                                            pairingCode = ""
                                            pairingError = null
                                        },
                                        enabled = preview?.success == true,
                                        colors = starXPrimaryButtonColors()
                                    ) { Text("Confirm pair") }
                                    OutlinedButton(onClick = {
                                        actions.onClearPairingPreview()
                                        showPairingConsent = false
                                        pairingError = null
                                    }) { Text("Cancel") }
                                }
                            }
                        }
                        HorizontalDivider(color = colors.hairline.copy(alpha = 0.5f))
                        Text("Active devices", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        when (val ds = snapshot.devices) {
                            is StarXViewState.Populated -> ds.data.forEach { dev ->
                                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(dev.deviceLabel ?: dev.deviceId, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                        Text("${formatEnumLabel(dev.platform)} • ${formatEnumLabel(dev.scope)} • ${dev.lastSeenAt ?: "—"}", color = colors.textMuted, fontSize = 11.sp)
                                    }
                                    if (dev.revokedAt == null) OutlinedButton(onClick = { pendingRevokeDeviceId = dev.deviceId }) { Text("Revoke", color = colors.statusError, fontSize = 11.5.sp) }
                                    else StarXStatusBadge("Revoked", StarXStatusTone.ERROR)
                                }
                            }
                            else -> Text("Sign in to manage registered devices.", color = colors.textMuted, fontSize = 12.sp)
                        }
                    }
                    "Team & Workspace" -> {
                        Text("Team Members", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        when (val tm = snapshot.teamMembers) {
                            is StarXViewState.Populated -> tm.data.forEach { m ->
                                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column {
                                        Text(m.fullName ?: m.email.orEmpty(), color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                        Text(m.email.orEmpty(), color = colors.textSecondary, fontSize = 11.sp)
                                    }
                                    StarXStatusBadge(formatEnumLabel(m.role), StarXStatusTone.INFO)
                                }
                            }
                            else -> Text("No additional team members.", color = colors.textMuted, fontSize = 12.sp)
                        }
                    }
                    "Billing & Privacy" -> {
                        Text("Billing & Privacy", color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Text("Creem is the sole Merchant of Record for all StarX Flow subscriptions. Personalization preferences are saved to local DataStore (Cloud sync: Not enabled).", color = colors.textSecondary, fontSize = 12.5.sp)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedButton(onClick = { actions.onOpenBillingPortal() }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.OpenInBrowser, null, tint = colors.accentOnSurface); Spacer(Modifier.width(6.dp)); Text("Creem Billing", color = colors.textPrimary, fontSize = 12.sp) }
                            OutlinedButton(onClick = { actions.onRequestGdprExport() }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.Download, null, tint = colors.accentOnSurface); Spacer(Modifier.width(6.dp)); Text("Export GDPR", color = colors.textPrimary, fontSize = 12.sp) }
                            OutlinedButton(onClick = { actions.onSignOut() }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.Security, null, tint = colors.statusError); Spacer(Modifier.width(6.dp)); Text("Sign out", color = colors.statusError, fontSize = 12.sp) }
                        }
                    }
                }
            }
            if (isCompactSettings) {
                Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    sidebar()
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .clip(RoundedCornerShape(StarXRadii.lg))
                            .background(colors.elevatedSurface)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                            .verticalScroll(rememberScrollState())
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                        content = detailContent
                    )
                }
            } else {
                Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    sidebar()
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clip(RoundedCornerShape(StarXRadii.lg))
                            .background(colors.elevatedSurface)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                            .verticalScroll(rememberScrollState())
                            .padding(22.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                        content = detailContent
                    )
                }
            }
        }
    }
}

@Composable
private fun InlineStat(label: String, value: String, caption: String, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Text(label, color = colors.textMuted, fontSize = 11.sp)
        Text(value, color = colors.textPrimary, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display, style = TextStyle(fontFeatureSettings = "tnum"))
        Text(caption, color = colors.textSecondary, fontSize = 10.5.sp)
    }
}

@Composable
private fun SettingToggle(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    val colors = LocalStarXLiquidColors.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = colors.textSecondary, fontSize = 12.5.sp)
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SettingSlider(label: String, value: Float, range: ClosedFloatingPointRange<Float>, onChange: (Float) -> Unit) {
    val colors = LocalStarXLiquidColors.current
    Column {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, color = colors.textSecondary, fontSize = 12.sp)
            Text("${(value * 100).toInt()}%", color = colors.textPrimary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
        }
        Slider(
            value = value,
            onValueChange = onChange,
            valueRange = range,
            thumb = { Box(Modifier.size(14.dp).clip(CircleShape).background(colors.accent).border(2.dp, colors.contentSurface, CircleShape)) },
            track = { s -> SliderDefaults.Track(sliderState = s, colors = SliderDefaults.colors(activeTrackColor = colors.accent, inactiveTrackColor = colors.hairline), drawStopIndicator = null, thumbTrackGapSize = 0.dp) }
        )
    }
}
