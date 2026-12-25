package com.starxflow.appui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Devices
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Hub
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.appui.formatDecimal
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXWorkspaceSnapshot
import com.starxflow.designsystem.components.StarXAccessibleBarChart
import com.starxflow.designsystem.components.StarXChip
import com.starxflow.designsystem.components.StarXEmptyBanner
import com.starxflow.designsystem.components.StarXErrorBanner
import com.starxflow.designsystem.components.StarXGatedBanner
import com.starxflow.designsystem.components.StarXKpiTile
import com.starxflow.designsystem.components.StarXSectionHeader
import com.starxflow.designsystem.components.StarXStateLoadingBanner
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.LocalStarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing

@Composable
fun WorkforceScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    var selectedAgentId by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("AI Workforce", "Governed digital employees with explicit permissions and human-approval gates")
        when (val st = snapshot.agents) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading AI workforce fleet…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.WORKFORCE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val activeCount = st.data.count { it.isActive }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Total Employees", st.data.size.toString(), modifier = Modifier.weight(1f))
                    StarXKpiTile("Active", activeCount.toString(), deltaLabel = "Online", deltaPositive = true, modifier = Modifier.weight(1f))
                    StarXKpiTile("Approval-Gated", st.data.count { it.requireHumanApproval }.toString(), modifier = Modifier.weight(1f))
                }
                val selected = st.data.firstOrNull { it.id == selectedAgentId } ?: st.data.firstOrNull()
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        st.data.forEach { ag ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(StarXRadii.lg))
                                    .background(if (selected?.id == ag.id && isDualPane) colors.accent.copy(alpha = 0.12f) else colors.elevatedSurface)
                                    .border(1.dp, if (selected?.id == ag.id && isDualPane) colors.accent else colors.hairline, RoundedCornerShape(StarXRadii.lg))
                                    .padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(ag.name, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                    StarXStatusBadge(
                                        label = if (ag.isActive) "Active" else "Paused",
                                        tone = if (ag.isActive) StarXStatusTone.SUCCESS else StarXStatusTone.WARNING,
                                        icon = Icons.Default.SmartToy
                                    )
                                }
                                Text(ag.description ?: ag.role, color = colors.textSecondary, fontSize = 12.sp)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    StarXStatusBadge(ag.role.replaceFirstChar { it.uppercase() }, StarXStatusTone.INFO)
                                    if (ag.requireHumanApproval) StarXStatusBadge("Human Approval Gate", StarXStatusTone.WARNING)
                                }
                            }
                        }
                    }
                    if (isDualPane && selected != null) {
                        Column(
                            Modifier.weight(0.9f).clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(selected.name, color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                            Text("Role: ${selected.role}", color = colors.textSecondary, fontSize = 13.sp)
                            Text("Max steps per execution: ${selected.maxExecutionSteps}", color = colors.textMuted, fontSize = 12.sp)
                            Text(
                                "High-risk operations and external billing changes always require live operator sign-off — never approved from watch or offline queue.",
                                color = colors.textSecondary,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AutopilotScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("StarX Autopilot", "Governed autonomous objectives (Level 2 default; proactive execution requires explicit opt-in)")
        when (val st = snapshot.autopilotObjectives) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading Autopilot objectives…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.AUTOPILOT) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                st.data.forEach { obj ->
                    Column(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(obj.name ?: obj.naturalGoal ?: "Objective", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            StarXStatusBadge("Level ${obj.autonomyLevel}", StarXStatusTone.INFO, Icons.Default.AutoAwesome)
                        }
                        if (!obj.naturalGoal.isNullOrBlank()) Text(obj.naturalGoal!!, color = colors.textSecondary, fontSize = 13.sp)
                        Text(
                            "Target: ${obj.targetValue ?: "—"} ${obj.unit.orEmpty()} • Status: ${obj.status}",
                            color = colors.textMuted,
                            fontSize = 12.sp,
                            style = TextStyle(fontFeatureSettings = "tnum")
                        )
                    }
                }
            }
        }
        StarXSectionHeader("Pending Approvals", "High/critical risk approvals always execute online on phone or desktop.")
        if (snapshot.autopilotApprovals.isEmpty()) {
            StarXEmptyBanner("No pending approvals", "Autopilot has no actions waiting for operator review.")
        } else {
            snapshot.autopilotApprovals.forEach { ap ->
                val tone = if (ap.riskClass in setOf("high", "critical")) StarXStatusTone.ERROR else StarXStatusTone.WARNING
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(ap.title ?: ap.id, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        Text("Created ${ap.createdAt ?: "recently"}", color = colors.textMuted, fontSize = 11.sp)
                    }
                    StarXStatusBadge("Risk: ${ap.riskClass}", tone)
                }
            }
        }
    }
}

@Composable
fun SxieScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("Intelligence Engine (SXIE)", "Grounded business reasoning, knowledge conflicts, and learning proposals")
        when (val st = snapshot.sxieOverview) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading intelligence health…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.SXIE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val d = st.data
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Open Insights", d.openInsightsCount.toString(), modifier = Modifier.weight(1f))
                    StarXKpiTile("Conflicts", d.conflictsCount.toString(), deltaLabel = if (d.conflictsCount > 0) "Review" else "Clear", deltaPositive = d.conflictsCount == 0, modifier = Modifier.weight(1f))
                    StarXKpiTile("Pending Approvals", d.pendingApprovalsCount.toString(), modifier = Modifier.weight(1f))
                    StarXKpiTile("Learning Proposals", d.learningProposalsCount.toString(), modifier = Modifier.weight(1f))
                }
                if (d.unavailableSources.isNotEmpty()) {
                    Text("Unavailable sources: ${d.unavailableSources.joinToString()}", color = colors.statusWarning, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
fun KnowledgeScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("Knowledge Base", "Permission-aware business documents grounding AI Workforce replies")
        when (val st = snapshot.knowledge) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading indexed documents…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.KNOWLEDGE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                st.data.documents.forEach { doc ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(doc.title, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("${doc.documentType} • ${doc.chunksCount} indexed chunks • Updated ${doc.updatedAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StarXStatusBadge(doc.publicationAudience.replaceFirstChar { it.uppercase() }, if (doc.publicationAudience == "internal") StarXStatusTone.WARNING else StarXStatusTone.INFO)
                            StarXStatusBadge(doc.status.replaceFirstChar { it.uppercase() }, StarXStatusTone.SUCCESS)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun PlaygroundScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    var prompt by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("AI Playground", "Simulation-mode sandbox — zero customer messages sent")
        OutlinedTextField(
            value = prompt,
            onValueChange = { prompt = it },
            label = { Text("Test customer message") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 3
        )
        Button(
            onClick = { if (prompt.isNotBlank()) actions.onRunPlayground(prompt) },
            enabled = !snapshot.sandboxBusy && prompt.isNotBlank(),
            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
            modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
        ) {
            Text(if (snapshot.sandboxBusy) "Generating Preview…" else "Run Simulation")
        }
        if (!snapshot.sandboxReply.isNullOrBlank()) {
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                    .border(1.dp, colors.accent.copy(alpha = 0.4f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                StarXStatusBadge("Simulation Preview", StarXStatusTone.INFO)
                Text(snapshot.sandboxReply, color = colors.textPrimary, fontSize = 13.sp)
            }
        }
    }
}

@Composable
fun AutomationScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("Automation & Workflows", "Event-driven customer journeys across connected channels")
        when (val st = snapshot.workflows) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading workflows…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.AUTOMATION) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                st.data.forEach { wf ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(wf.name, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text(wf.description ?: "${wf.trigger} → ${wf.action}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("${wf.executionsCount} runs • ${wf.successRate}% success • ${wf.savedHours}h saved", color = colors.textMuted, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                        }
                        StarXStatusBadge(if (wf.isActive) "Active" else "Paused", if (wf.isActive) StarXStatusTone.SUCCESS else StarXStatusTone.NEUTRAL, Icons.Default.Bolt)
                    }
                }
            }
        }
    }
}

@Composable
fun ConnectScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            "StarX Connect",
            "External AI assistant OAuth grants (distinct from your first-party StarX sign-in)"
        )
        when (val st = snapshot.connectGrants) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading OAuth grants…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.CONNECT) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner("No connected AI clients", "Authorized MCP clients using PKCE S256 appear here.")
            is StarXViewState.Populated -> {
                st.data.forEach { grant ->
                    val active = grant.revokedAt == null
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(grant.clientId, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("Scopes: ${grant.approvedScopes.joinToString(", ")}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("Last used: ${grant.lastUsedAt ?: "Never"}", color = colors.textMuted, fontSize = 11.sp)
                        }
                        StarXStatusBadge(if (active) "Active Grant" else "Revoked", if (active) StarXStatusTone.SUCCESS else StarXStatusTone.ERROR, Icons.Default.Hub)
                    }
                }
            }
        }
    }
}

@Composable
fun AnalyticsScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("Analytics & Reporting", "Verified multi-currency metrics with tabular numerals")
        when (val st = snapshot.dashboard) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading analytics…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.ANALYTICS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val d = st.data
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Paid Revenue", "${d.revenueCurrency ?: "Mixed"} ${formatDecimal(d.totalRevenue, 0)}", modifier = Modifier.weight(1f))
                    StarXKpiTile("Active Leads", d.activeLeadsCount.toString(), modifier = Modifier.weight(1f))
                    StarXKpiTile("Conversion Rate", "${formatDecimal(d.conversionRate, 1)}%", deltaLabel = "Verified", deltaPositive = true, modifier = Modifier.weight(1f))
                }
                StarXAccessibleBarChart(
                    title = "7-Day Revenue Trend",
                    values = d.revenueTrend.map { it.label to it.value },
                    summaryDescription = "${d.revenueCurrency ?: "EUR"} ${formatDecimal(d.revenueTrend.sumOf { it.value }, 0)} total across ${d.revenueTrend.size} days"
                )
                StarXAccessibleBarChart(
                    title = "Channel Mix",
                    values = d.channelDistribution.map { it.channel to it.count.toDouble() },
                    summaryDescription = d.channelDistribution.joinToString(" · ") { "${it.channel} ${it.percentage}" }
                )
            }
        }
    }
}

@Composable
fun NotificationsScreen(snapshot: StarXWorkspaceSnapshot) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Notifications Center", "${snapshot.unreadNotifications} unread alerts across active workspace")
        if (snapshot.unreadNotifications == 0 && snapshot.autopilotApprovals.isEmpty()) {
            StarXEmptyBanner("All caught up", "No new escalations or device alerts.")
        } else {
            snapshot.autopilotApprovals.forEach { ap ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Default.Notifications, contentDescription = null, tint = colors.accentOnSurface)
                    Column(Modifier.weight(1f)) {
                        Text(ap.title ?: "Pending approval", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        Text("Risk class: ${ap.riskClass} • ${ap.createdAt ?: "just now"}", color = colors.textSecondary, fontSize = 11.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun SettingsDevicesScreen(
    snapshot: StarXWorkspaceSnapshot,
    themeMode: StarXLiquidThemeMode,
    actions: StarXShellActions,
    onChangeTheme: (StarXLiquidThemeMode) -> Unit,
    onToggleReducedTransparency: (Boolean) -> Unit,
    onToggleReducedMotion: (Boolean) -> Unit,
    onChangeQualityCap: (StarXQualityTier) -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    var pairingCode by remember { mutableStateOf("") }
    var showPairingConsent by remember { mutableStateOf(false) }
    var pendingRevokeDeviceId by remember { mutableStateOf<String?>(null) }

    val switchColors = SwitchDefaults.colors(
        checkedThumbColor = colors.onAccent,
        checkedTrackColor = colors.accent,
        uncheckedThumbColor = colors.textSecondary,
        uncheckedTrackColor = colors.elevatedSurface,
        uncheckedBorderColor = colors.hairline
    )

    if (pendingRevokeDeviceId != null) {
        AlertDialog(
            onDismissRequest = { pendingRevokeDeviceId = null },
            containerColor = colors.elevatedSurface,
            title = { Text("Revoke device access?", color = colors.textPrimary, fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    "Device ${pendingRevokeDeviceId} will immediately lose access to ${snapshot.activeWorkspaceName} and must re-authenticate to reconnect.",
                    color = colors.textSecondary,
                    fontSize = 13.sp
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        actions.onRevokeDevice(pendingRevokeDeviceId!!, false)
                        pendingRevokeDeviceId = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.statusError, contentColor = colors.onAccent)
                ) { Text("Revoke device") }
            },
            dismissButton = {
                TextButton(onClick = { pendingRevokeDeviceId = null }) {
                    Text("Cancel", color = colors.textSecondary)
                }
            }
        )
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            "Settings, Team & Devices",
            "${snapshot.activeWorkspaceName} • ${snapshot.userRole.replaceFirstChar { it.uppercase() }} • ${snapshot.planName.replaceFirstChar { it.uppercase() }} Plan"
        )

        // Appearance & Accessibility (persisted via DataStore)
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Appearance & Accessibility", color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Theme", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(88.dp))
                StarXLiquidThemeMode.entries.forEach { m ->
                    StarXChip(m.name.lowercase().replaceFirstChar { it.uppercase() }, themeMode == m, { onChangeTheme(m) })
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Visual quality", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(88.dp))
                StarXQualityTier.entries.forEach { t ->
                    StarXChip(t.label, env.qualityTier == t, { onChangeQualityCap(t) })
                }
            }
            HorizontalDivider(color = colors.hairline.copy(alpha = 0.6f))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Switch(checked = env.reducedTransparency, onCheckedChange = onToggleReducedTransparency, colors = switchColors)
                    Text("Reduced Transparency (opaque surfaces)", color = colors.textSecondary, fontSize = 13.sp)
                }
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Switch(checked = env.reducedMotion, onCheckedChange = onToggleReducedMotion, colors = switchColors)
                    Text("Reduced Motion (disable spring morphs)", color = colors.textSecondary, fontSize = 13.sp)
                }
            }
        }

        // TV / Watch Device Pairing with explicit consent preview (H2!)
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.Link, contentDescription = null, tint = colors.accentOnSurface)
                Text("Pair Display TV or Watch", color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            }
            Text("Admin or Owner approval required. TV displays receive read-only workspace totals.", color = colors.textSecondary, fontSize = 12.sp)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = pairingCode,
                    onValueChange = { pairingCode = it.uppercase().filter { c -> c.isLetterOrDigit() }.take(8) },
                    label = { Text("8-character pairing code") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = { if (pairingCode.length == 8) showPairingConsent = true },
                    enabled = pairingCode.length == 8,
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                ) { Text("Approve challenge") }
            }
            if (showPairingConsent) {
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                        .border(1.dp, colors.statusWarning, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("Confirm device pairing scope", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Text("Code $pairingCode will grant read-only telemetry access to ${snapshot.activeWorkspaceName}. You can revoke access at any time below.", color = colors.textSecondary, fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                actions.onApprovePairingCode(pairingCode)
                                showPairingConsent = false
                                pairingCode = ""
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                        ) { Text("Confirm pair") }
                        OutlinedButton(onClick = { showPairingConsent = false }) { Text("Cancel") }
                    }
                }
            }
        }

        // Team Members (real snapshot.teamMembers section matching heading!)
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("Team Members", color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            when (val tm = snapshot.teamMembers) {
                StarXViewState.Loading -> StarXStateLoadingBanner("Loading team…")
                is StarXViewState.Error -> StarXErrorBanner(tm.message)
                is StarXViewState.Empty -> Text("No additional team members.", color = colors.textMuted, fontSize = 12.sp)
                is StarXViewState.Gated -> StarXGatedBanner(tm.title, tm.reason)
                is StarXViewState.Populated -> tm.data.forEach { m ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(m.fullName ?: m.email.orEmpty(), color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(m.email.orEmpty(), color = colors.textSecondary, fontSize = 11.sp)
                        }
                        StarXStatusBadge(m.role.replaceFirstChar { it.uppercase() }, StarXStatusTone.INFO)
                    }
                }
            }
        }

        // Active Native Devices & Remote Revocation
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.Devices, contentDescription = null, tint = colors.accentOnSurface)
                Text("Active Devices & Remote Revocation", color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            }
            when (val st = snapshot.devices) {
                StarXViewState.Loading -> StarXStateLoadingBanner("Loading paired devices…")
                is StarXViewState.Error -> StarXErrorBanner(st.message)
                is StarXViewState.Empty -> Text("No registered devices.", color = colors.textMuted, fontSize = 12.sp)
                is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason)
                is StarXViewState.Populated -> st.data.forEach { dev ->
                    val friendlyScope = when (dev.scope) {
                        "full_os" -> "Full access"
                        "tv_display_readonly" -> "Read-only TV"
                        "watch_companion" -> "Watch companion"
                        else -> dev.scope
                    }
                    val friendlyPlatform = when (dev.platform) {
                        "android_tv" -> "Android TV"
                        "wear_os" -> "Wear OS"
                        else -> dev.platform.replaceFirstChar { it.uppercase() }
                    }
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(dev.deviceLabel ?: dev.deviceId, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text("$friendlyPlatform • $friendlyScope • Last seen: ${dev.lastSeenAt ?: "—"}", color = colors.textMuted, fontSize = 11.sp)
                        }
                        if (dev.revokedAt == null) {
                            OutlinedButton(onClick = { pendingRevokeDeviceId = dev.deviceId }) {
                                Text("Revoke device", color = colors.statusError, fontSize = 12.sp)
                            }
                        } else {
                            StarXStatusBadge("Revoked", StarXStatusTone.ERROR)
                        }
                    }
                }
            }
        }

        // Billing (Creem external browser ONLY) & Privacy / GDPR
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedButton(onClick = { actions.onOpenBillingPortal() }, modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minDesktopTarget)) {
                Icon(Icons.Default.OpenInBrowser, contentDescription = null, tint = colors.accentOnSurface)
                Spacer(Modifier.width(6.dp))
                Text("Open Creem Billing Portal", color = colors.textPrimary, fontSize = 12.sp)
            }
            OutlinedButton(onClick = { actions.onRequestGdprExport() }, modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minDesktopTarget)) {
                Icon(Icons.Default.Download, contentDescription = null, tint = colors.accentOnSurface)
                Spacer(Modifier.width(6.dp))
                Text("Export Workspace Data (GDPR)", color = colors.textPrimary, fontSize = 12.sp)
            }
            OutlinedButton(onClick = { actions.onSignOut() }, modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minDesktopTarget)) {
                Icon(Icons.Default.Security, contentDescription = null, tint = colors.statusError)
                Spacer(Modifier.width(6.dp))
                Text("Sign Out & Purge Cache", color = colors.statusError, fontSize = 12.sp)
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}
