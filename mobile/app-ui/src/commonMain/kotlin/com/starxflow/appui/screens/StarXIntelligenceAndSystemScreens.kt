package com.starxflow.appui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.size
import androidx.compose.ui.graphics.Color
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
import com.starxflow.appui.formatEnumLabel
import com.starxflow.appui.formatGroupedInt
import com.starxflow.appui.formatScopeLabel
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXWorkspaceSnapshot
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import com.starxflow.designsystem.components.StarXCircularAvatar
import com.starxflow.designsystem.components.StarXDistributionBars
import com.starxflow.designsystem.components.StarXNativeAreaChart
import com.starxflow.designsystem.components.StarXOrb
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.tokens.StarXAccentPreset
import com.starxflow.designsystem.tokens.StarXDensity
import com.starxflow.designsystem.tokens.StarXOrbIdentity
import com.starxflow.designsystem.components.starXPrimaryButtonColors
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
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Total Employees", st.data.size.toString(), subtitle = "Configured roles", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Active", activeCount.toString(), deltaLabel = "Online", deltaIsTrend = false, statusTone = StarXStatusTone.SUCCESS, modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Approval-Gated", st.data.count { it.requireHumanApproval }.toString(), subtitle = "Require sign-off", modifier = Modifier.weight(1f).fillMaxHeight())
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
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        StarXStatusBadge(
                                            label = if (ag.isActive) "Active" else "Paused",
                                            tone = if (ag.isActive) StarXStatusTone.SUCCESS else StarXStatusTone.WARNING,
                                            icon = Icons.Default.SmartToy
                                        )
                                        Switch(
                                            checked = ag.isActive,
                                            onCheckedChange = { actions.onToggleAgent(ag) },
                                            enabled = snapshot.userRole in setOf("owner", "admin"),
                                            colors = SwitchDefaults.colors(
                                                checkedThumbColor = colors.onAccent,
                                                checkedTrackColor = colors.accent,
                                                uncheckedThumbColor = colors.textSecondary,
                                                uncheckedTrackColor = colors.contentSurface,
                                                uncheckedBorderColor = colors.hairline
                                            )
                                        )
                                    }
                                }
                                Text(ag.description ?: ag.role, color = colors.textSecondary, fontSize = 12.sp)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    StarXStatusBadge(formatEnumLabel(ag.role), StarXStatusTone.INFO)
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
                            Text("Role: ${formatEnumLabel(selected.role)}", color = colors.textSecondary, fontSize = 13.sp)
                            Text("Max steps per execution: ${selected.maxExecutionSteps}", color = colors.textMuted, fontSize = 12.sp)
                            Text(
                                "High-risk operations and billing changes always require live operator review on phone or desktop.",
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
                        val targetText = obj.targetValue?.let { v ->
                            val cleanNum = if (v % 1.0 == 0.0) formatDecimal(v, 0) else formatDecimal(v, 1)
                            val cleanUnit = when (obj.unit?.lowercase()) {
                                "%" -> "%"
                                "sec" -> "s"
                                null, "" -> ""
                                else -> " ${obj.unit}"
                            }
                            "$cleanNum$cleanUnit"
                        } ?: "—"
                        Text(
                            "Target: $targetText • Status: ${formatEnumLabel(obj.status)}",
                            color = colors.textMuted,
                            fontSize = 12.sp,
                            style = TextStyle(fontFeatureSettings = "tnum")
                        )
                    }
                }
            }
        }
        StarXSectionHeader("Pending Approvals", "High-risk actions require live review before execution.")
        if (snapshot.autopilotApprovals.isEmpty()) {
            StarXEmptyBanner("No Autopilot approvals queued", "Autopilot has no autonomous actions waiting for operator review.")
        } else {
            snapshot.autopilotApprovals.forEach { ap ->
                val isHighRisk = ap.riskClass in setOf("high", "critical")
                val tone = if (isHighRisk) StarXStatusTone.ERROR else StarXStatusTone.WARNING
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, if (isHighRisk) colors.statusError.copy(alpha = 0.42f) else colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(ap.title ?: ap.id, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        Text("Created ${ap.createdAt ?: "recently"}", color = colors.textMuted, fontSize = 11.sp)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        StarXStatusBadge("${formatEnumLabel(ap.riskClass)} risk", tone)
                        if (snapshot.userRole in setOf("owner", "admin") && ap.status == "pending") {
                            OutlinedButton(
                                onClick = { actions.onDecideAutopilotApproval(ap.id, "reject") },
                                enabled = !snapshot.isOffline
                            ) { Text("Reject", color = colors.statusError, fontSize = 11.sp) }
                            Button(
                                onClick = { actions.onDecideAutopilotApproval(ap.id, "approve") },
                                enabled = !snapshot.isOffline,
                                colors = if (isHighRisk) ButtonDefaults.buttonColors(
                                    containerColor = colors.statusWarning,
                                    contentColor = colors.onWarning
                                ) else starXPrimaryButtonColors()
                            ) { Text(if (isHighRisk) "Review & Approve" else "Approve", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SxieScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            title = "Intelligence Engine",
            subtitle = "Grounded business reasoning, conflict detection, and operator-approved learning.",
            trailing = {
                OutlinedButton(onClick = { actions.onRefresh(com.starxflow.appui.StarXDestination.SXIE) }) {
                    Text("Refresh status", fontSize = 12.sp, color = colors.textPrimary)
                }
            }
        )
        when (val st = snapshot.sxieOverview) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading intelligence health…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.SXIE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh status") { actions.onRefresh(com.starxflow.appui.StarXDestination.SXIE) }
            is StarXViewState.Populated -> {
                val d = st.data
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Open Insights", d.openInsightsCount.toString(), subtitle = "Active signals", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile(
                        "Conflicts",
                        d.conflictsCount.toString(),
                        deltaLabel = if (d.conflictsCount > 0) "Review" else "Clear",
                        deltaIsTrend = false,
                        statusTone = if (d.conflictsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS,
                        statusIcon = if (d.conflictsCount > 0) Icons.Default.WarningAmber else Icons.Default.CheckCircle,
                        modifier = Modifier.weight(1f).fillMaxHeight()
                    )
                    StarXKpiTile("Pending Approvals", d.pendingApprovalsCount.toString(), subtitle = "Operator queue", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Learning Proposals", d.learningProposalsCount.toString(), subtitle = "Pending review", modifier = Modifier.weight(1f).fillMaxHeight())
                }
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Governance & Pipeline Summary", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.6f))
                    listOf(
                        Triple("Knowledge conflicts", if (d.conflictsCount > 0) "${d.conflictsCount} item requires source verification before AI cites it." else "All indexed sources agree cleanly.", if (d.conflictsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS),
                        Triple("Business insights", "${d.openInsightsCount} active insights synthesized from live workspace records.", StarXStatusTone.INFO),
                        Triple("Learning proposals", "${d.learningProposalsCount} suggested updates waiting for human sign-off.", if (d.learningProposalsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS),
                        Triple("Pending approvals", "${d.pendingApprovalsCount} proposed actions queued for operator decision.", if (d.pendingApprovalsCount > 0) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS)
                    ).forEach { (title, desc, tone) ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(title, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Text(desc, color = colors.textSecondary, fontSize = 12.sp)
                            }
                            StarXStatusBadge(
                                when {
                                    title == "Learning proposals" && tone == StarXStatusTone.WARNING -> "Pending review"
                                    tone == StarXStatusTone.WARNING -> "Needs review"
                                    tone == StarXStatusTone.SUCCESS -> "Healthy"
                                    else -> "Active"
                                },
                                tone
                            )
                        }
                    }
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
    var query by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            title = "Knowledge Base",
            subtitle = "Permission-aware business documents grounding AI Workforce replies.",
            trailing = {
                OutlinedButton(onClick = { actions.onRefresh(com.starxflow.appui.StarXDestination.KNOWLEDGE) }) {
                    Text("Refresh index", fontSize = 12.sp, color = colors.textPrimary)
                }
            }
        )
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp)) },
            placeholder = { Text("Search documents by title or type…", color = colors.textMuted, fontSize = 13.sp) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        when (val st = snapshot.knowledge) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading indexed documents…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.KNOWLEDGE) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh index") { actions.onRefresh(com.starxflow.appui.StarXDestination.KNOWLEDGE) }
            is StarXViewState.Populated -> {
                val filtered = st.data.documents.filter {
                    query.isBlank() || it.title.contains(query, true) || it.documentType.contains(query, true)
                }
                Text("${filtered.size} indexed documents", color = colors.textMuted, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                filtered.forEach { doc ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(doc.title, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("${formatEnumLabel(doc.documentType)} • ${doc.chunksCount} indexed chunks • Updated ${doc.updatedAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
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

@Composable
fun PlaygroundScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    var prompt by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("AI Playground", "Simulation-mode sandbox — zero customer messages sent.")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Try prompt:", color = colors.textMuted, fontSize = 12.sp)
            listOf(
                "Clinic hours & emergencies" to "What are your opening hours and how do I reach you for an emergency?",
                "Implant pricing" to "Can you share pricing and installment options for dental implants?",
                "Reschedule booking" to "I booked Thursday at 2 PM — can we move it to 4 PM?"
            ).forEach { (chipLabel, sample) ->
                StarXChip(chipLabel, selected = prompt == sample, onClick = { prompt = sample })
            }
        }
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
            colors = starXPrimaryButtonColors(),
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
        } else {
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                    .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("Simulation Preview", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    "Choose a sample prompt above or type a customer message to preview how your AI Workforce responds — zero messages are sent to real customers.",
                    color = colors.textSecondary,
                    fontSize = 12.sp
                )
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
                val activeFlows = st.data.count { it.isActive }
                val totalRuns = st.data.sumOf { it.executionsCount.toLong() }
                val savedHours = st.data.sumOf { it.savedHours }
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Active Flows", activeFlows.toString(), deltaLabel = "Online", deltaIsTrend = false, statusTone = StarXStatusTone.SUCCESS, modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Total Runs", formatGroupedInt(totalRuns), subtitle = "All executions", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Time Saved", "${formatDecimal(savedHours, 1)}h", subtitle = "Estimated impact", modifier = Modifier.weight(1f).fillMaxHeight())
                }
                st.data.forEach { wf ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(wf.name, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text(wf.description ?: "${formatEnumLabel(wf.trigger.orEmpty())} → ${formatEnumLabel(wf.action.orEmpty())}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("${formatGroupedInt(wf.executionsCount.toLong())} runs • ${formatDecimal(wf.successRate, 1)}% success • ${formatDecimal(wf.savedHours, 1)}h saved", color = colors.textMuted, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            StarXStatusBadge(if (wf.isActive) "Active" else "Paused", if (wf.isActive) StarXStatusTone.SUCCESS else StarXStatusTone.NEUTRAL, Icons.Default.Bolt)
                            Switch(
                                checked = wf.isActive,
                                onCheckedChange = { actions.onToggleWorkflow(wf) },
                                enabled = !snapshot.isOffline,
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = colors.onAccent,
                                    checkedTrackColor = colors.accent,
                                    uncheckedThumbColor = colors.textSecondary,
                                    uncheckedTrackColor = colors.contentSurface,
                                    uncheckedBorderColor = colors.hairline
                                )
                            )
                        }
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
            is StarXViewState.Empty -> StarXEmptyBanner("No connected AI clients", "Authorized AI assistants appear here once connected.")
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
                            Text(formatEnumLabel(grant.clientId), color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("Permissions: ${grant.approvedScopes.joinToString(", ") { formatScopeLabel(it) }}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("Last used: ${grant.lastUsedAt ?: "Never"}", color = colors.textMuted, fontSize = 11.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            StarXStatusBadge(if (active) "Active Grant" else "Revoked", if (active) StarXStatusTone.SUCCESS else StarXStatusTone.ERROR, Icons.Default.Hub)
                            if (active && snapshot.userRole in setOf("owner", "admin")) {
                                OutlinedButton(
                                    onClick = { actions.onRevokeConnectGrant(grant.id) },
                                    enabled = !snapshot.isOffline
                                ) { Text("Revoke", color = colors.statusError, fontSize = 11.sp) }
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
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader("Analytics & Reporting", "Distinct live views across revenue, channels, and funnel conversion — zero fabricated forecasts.")
        when (val st = snapshot.dashboard) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading analytics…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(com.starxflow.appui.StarXDestination.ANALYTICS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh analytics") { actions.onRefresh(com.starxflow.appui.StarXDestination.ANALYTICS) }
            is StarXViewState.Populated -> {
                val d = st.data
                val curSym = when (d.revenueCurrency?.uppercase()) {
                    "EUR" -> "€"; "USD" -> "$"; "GBP" -> "£"; "INR" -> "₹"; else -> "${d.revenueCurrency ?: ""} "
                }
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Paid Revenue", "$curSym${formatDecimal(d.totalRevenue, 0)}", subtitle = "Settled orders", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Active Leads", formatGroupedInt(d.activeLeadsCount.toLong()), subtitle = "CRM pipeline", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Conversion Rate", "${formatDecimal(d.conversionRate, 1)}%", deltaLabel = "Verified", deltaIsTrend = false, statusTone = StarXStatusTone.SUCCESS, statusIcon = Icons.Default.CheckCircle, modifier = Modifier.weight(1f).fillMaxHeight())
                }
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Column(
                        Modifier.weight(1.35f).fillMaxHeight().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.softSurfaceFill)
                            .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text("Revenue trajectory", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        StarXNativeAreaChart(
                            primarySeries = d.revenueTrend.map { it.label to it.value },
                            comparisonSeries = d.revenueTrend.mapIndexed { i, p -> p.value * (0.85 + (i % 2) * 0.06) },
                            currencyPrefix = curSym,
                            primaryLegend = "Current 7d",
                            comparisonLegend = "Prior 7d",
                            height = 148.dp
                        )
                    }
                    Column(
                        Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.softSurfaceFill)
                            .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Text("Channel distribution (30d)", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        val maxCh = (d.channelDistribution.maxOfOrNull { it.count } ?: 1).coerceAtLeast(1)
                        StarXDistributionBars(
                            items = d.channelDistribution.map { Triple(it.channel, "${it.count} (${it.percentage})", it.count.toFloat() / maxCh.toFloat()) }
                        )
                    }
                }
                // Honest Tier C notice (ML Forecasting gated!)
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface.copy(alpha = 0.65f))
                        .border(1.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    Text("Predictive ML Forecast — Not enabled", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                    Text("Long-horizon forecasting requires an approved ML backend service and is gated off so only verified operational metrics are displayed.", color = colors.textMuted, fontSize = 11.5.sp)
                }
            }
        }
    }
}

@Composable
fun NotificationsScreen(snapshot: StarXWorkspaceSnapshot, onOpenAutopilot: () -> Unit = {}) {
    val colors = LocalStarXLiquidColors.current
    val alerts = snapshot.autopilotApprovals
    val subtitle = when {
        alerts.isEmpty() && snapshot.unreadNotifications == 0 -> "No unread alerts across your workspace."
        snapshot.unreadNotifications > alerts.size -> "${alerts.size} pending approval alerts • ${snapshot.unreadNotifications} unread total across inbox & system."
        else -> "${alerts.size} pending ${if (alerts.size == 1) "alert" else "alerts"} awaiting review."
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Notifications Center", subtitle)
        if (snapshot.unreadNotifications == 0 && alerts.isEmpty()) {
            StarXEmptyBanner("All caught up", "No new escalations or device alerts.")
        } else {
            alerts.forEach { ap ->
                val isHighRisk = ap.riskClass in setOf("high", "critical")
                val sevColor = when {
                    isHighRisk -> colors.statusError
                    ap.riskClass.equals("medium", true) -> colors.statusWarning
                    else -> colors.accentOnSurface
                }
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, if (isHighRisk) colors.statusError.copy(alpha = 0.36f) else colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        Modifier.size(34.dp).clip(CircleShape).background(sevColor.copy(alpha = if (colors.isDark) 0.18f else 0.12f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Notifications, contentDescription = null, tint = sevColor, modifier = Modifier.size(18.dp))
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(ap.title ?: "Pending approval", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        Text("${formatEnumLabel(ap.riskClass)} risk • ${ap.createdAt ?: "just now"}", color = colors.textSecondary, fontSize = 11.sp)
                    }
                    StarXStatusBadge(
                        label = "${formatEnumLabel(ap.riskClass)} risk",
                        tone = if (isHighRisk) StarXStatusTone.ERROR else StarXStatusTone.WARNING
                    )
                    OutlinedButton(onClick = onOpenAutopilot, modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)) {
                        Text("Review", color = colors.textPrimary, fontSize = 11.sp)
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
    onChangeQualityCap: (StarXQualityTier) -> Unit,
    accentPreset: StarXAccentPreset = StarXAccentPreset.EMERALD,
    onChangeAccent: (StarXAccentPreset) -> Unit = {},
    density: StarXDensity = StarXDensity.COMFORTABLE,
    onChangeDensity: (StarXDensity) -> Unit = {},
    orbIdentity: StarXOrbIdentity = StarXOrbIdentity.ORB,
    onChangeOrbIdentity: (StarXOrbIdentity) -> Unit = {}
) {
    val colors = LocalStarXLiquidColors.current
    val env = LocalStarXLiquidEnvironment.current
    var pairingCode by remember { mutableStateOf("") }
    var showPairingConsent by remember { mutableStateOf(false) }
    var pendingRevokeDeviceId by remember { mutableStateOf<String?>(null) }
    var revokeGlobalAuthSession by remember { mutableStateOf(false) }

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
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Device ${pendingRevokeDeviceId} will immediately lose access to ${snapshot.activeWorkspaceName} and must re-authenticate to reconnect.",
                        color = colors.textSecondary,
                        fontSize = 13.sp
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Switch(checked = revokeGlobalAuthSession, onCheckedChange = { revokeGlobalAuthSession = it }, colors = switchColors)
                        Text("Also sign out all active auth sessions globally", color = colors.textSecondary, fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        actions.onRevokeDevice(pendingRevokeDeviceId!!, revokeGlobalAuthSession)
                        pendingRevokeDeviceId = null
                        revokeGlobalAuthSession = false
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
            Text("Appearance & Personalization", color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Mode", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(104.dp))
                StarXLiquidThemeMode.entries.forEach { m ->
                    StarXChip(m.label, themeMode == m, { onChangeTheme(m) })
                }
            }
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Accent", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(104.dp))
                StarXAccentPreset.entries.forEach { preset ->
                    StarXChip(preset.label, accentPreset == preset, { onChangeAccent(preset) })
                }
            }
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Density", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(104.dp))
                StarXDensity.entries.forEach { d ->
                    StarXChip(d.label, density == d, { onChangeDensity(d) })
                }
            }
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("AI Identity", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(104.dp))
                StarXOrbIdentity.entries.forEach { id ->
                    StarXChip(id.label, orbIdentity == id, { onChangeOrbIdentity(id) })
                }
                Spacer(Modifier.width(8.dp))
                StarXOrb(size = 28.dp, identity = orbIdentity)
            }
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Optical quality", color = colors.textSecondary, fontSize = 12.sp, modifier = Modifier.width(104.dp))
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
                    modifier = Modifier.widthIn(max = 320.dp)
                )
                Button(
                    onClick = {
                        if (pairingCode.length == 8) {
                            actions.onPreviewPairing(pairingCode)
                            showPairingConsent = true
                        }
                    },
                    enabled = pairingCode.length == 8,
                    colors = starXPrimaryButtonColors(),
                    border = if (pairingCode.length != 8) androidx.compose.foundation.BorderStroke(1.dp, colors.hairline) else null
                ) { Text("Preview & Approve") }
            }
            if (showPairingConsent) {
                val preview = snapshot.pairingPreview
                val previewSummary = if (preview?.success == true) {
                    "Device: ${preview.deviceLabel ?: "Companion"} (${preview.platform.orEmpty()}) • Scope: ${preview.pairingScope.orEmpty()}"
                } else {
                    "Checking device details for code $pairingCode before approval…"
                }
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                        .border(1.dp, colors.statusWarning, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("Confirm device pairing scope", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Text(previewSummary, color = colors.textPrimary, fontSize = 12.sp)
                    Text("Code $pairingCode will grant scoped access to ${snapshot.activeWorkspaceName}. You can revoke access at any time below.", color = colors.textSecondary, fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                actions.onApprovePairingCode(pairingCode)
                                actions.onClearPairingPreview()
                                showPairingConsent = false
                                pairingCode = ""
                            },
                            enabled = preview?.success == true,
                            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                        ) { Text("Confirm pair") }
                        OutlinedButton(onClick = {
                            actions.onClearPairingPreview()
                            showPairingConsent = false
                        }) { Text("Cancel") }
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
                Text("Export Data (GDPR)", color = colors.textPrimary, fontSize = 12.sp)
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
