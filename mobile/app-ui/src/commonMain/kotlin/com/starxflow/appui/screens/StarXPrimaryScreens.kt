package com.starxflow.appui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.appui.StarXDestination
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXWorkspaceSnapshot
import com.starxflow.appui.formatDecimal
import com.starxflow.designsystem.components.StarXAccessibleBarChart
import com.starxflow.designsystem.components.StarXBrandMark
import com.starxflow.designsystem.components.StarXChip
import com.starxflow.designsystem.components.StarXEmptyBanner
import com.starxflow.designsystem.components.StarXErrorBanner
import com.starxflow.designsystem.components.StarXGatedBanner
import com.starxflow.designsystem.components.StarXKpiTile
import com.starxflow.designsystem.components.StarXOfflineBanner
import com.starxflow.designsystem.components.StarXSectionHeader
import com.starxflow.designsystem.components.StarXStateLoadingBanner
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.shared.core.OtpValidator

/**
 * First-party StarX Flow Sign-In & Onboarding (distinct from external StarX Connect OAuth).
 * Uses authoritative 8-character unambiguous alphanumeric OTP (`31^8`) + PKCE S256 system-browser sign-in.
 */
@Composable
fun StarXAuthScreen(
    onSendOtp: (String) -> Unit,
    onVerifyOtp: (String, String) -> Unit,
    onStartBrowserPkce: () -> Unit,
    statusMessage: String? = null,
    errorMessage: String? = null,
    cooldownSeconds: Int = 0,
    busy: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    var email by remember { mutableStateOf("") }
    var otpCode by remember { mutableStateOf("") }
    var codeSent by remember { mutableStateOf(false) }
    val normalized = OtpValidator.normalize(otpCode)
    val otpInvalid = otpCode.isNotEmpty() && OtpValidator.rejectionReason(normalized) != null

    Box(
        modifier = Modifier.fillMaxSize().background(colors.canvas).padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(StarXRadii.xl))
                .background(colors.contentSurface)
                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.xl))
                .padding(28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StarXBrandMark(Modifier.size(30.dp))
                Column {
                    Text("StarX Flow", color = colors.textPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Text("First-party Business OS sign-in", color = colors.textMuted, fontSize = 12.sp)
                }
            }
            if (!errorMessage.isNullOrBlank()) StarXErrorBanner(errorMessage)
            if (!statusMessage.isNullOrBlank()) {
                StarXStatusBadge(statusMessage, StarXStatusTone.INFO)
            }
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Work email") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            if (codeSent) {
                OutlinedTextField(
                    value = otpCode,
                    onValueChange = { otpCode = it.uppercase().take(9) },
                    label = { Text("8-character verification code") },
                    supportingText = {
                        Text(
                            if (otpInvalid) OtpValidator.rejectionReason(normalized).orEmpty()
                            else "Excludes ambiguous characters (0, O, 1, I, L)"
                        )
                    },
                    isError = otpInvalid,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = {
                        if (!codeSent) {
                            onSendOtp(email.trim())
                            codeSent = true
                        } else {
                            onVerifyOtp(email.trim(), normalized)
                        }
                    },
                    enabled = !busy && email.contains("@") && (!codeSent || OtpValidator.isValid(normalized)),
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                    modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minTouchTarget)
                ) {
                    Text(if (codeSent) "Verify Code" else "Send 8-Char Code")
                }
                if (codeSent) {
                    OutlinedButton(
                        onClick = { onSendOtp(email.trim()) },
                        enabled = !busy && cooldownSeconds <= 0,
                        modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
                    ) {
                        Text(if (cooldownSeconds > 0) "Resend (${cooldownSeconds}s)" else "Resend")
                    }
                }
            }
            OutlinedButton(
                onClick = onStartBrowserPkce,
                modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
            ) {
                Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(16.dp), tint = colors.accentOnSurface)
                Spacer(Modifier.width(8.dp))
                Text("Sign in via System Browser (PKCE S256)", color = colors.textPrimary, fontSize = 13.sp)
            }
        }
    }
}

@Composable
fun BusinessOsDashboardScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    onNavigate: (StarXDestination) -> Unit,
    isCompact: Boolean
) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader(
            title = "Business OS",
            subtitle = "${snapshot.activeWorkspaceName} • ${snapshot.userRole.replaceFirstChar { it.uppercase() }} • ${snapshot.planName.replaceFirstChar { it.uppercase() }} Plan",
            trailing = {
                StarXStatusBadge(
                    label = if (snapshot.isOffline) "Offline Cache" else "Live",
                    tone = if (snapshot.isOffline) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS
                )
            }
        )
        if (snapshot.isOffline || snapshot.queuedOutboxCount > 0) {
            StarXOfflineBanner(
                cachedLabel = if (snapshot.isOffline) "Offline — cached workspace active" else "Online",
                queuedMutations = snapshot.queuedOutboxCount,
                isOffline = snapshot.isOffline
            )
        }
        when (val st = snapshot.dashboard) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading Business OS overview…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.DASHBOARD) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh") { actions.onRefresh(StarXDestination.DASHBOARD) }
            is StarXViewState.Populated -> {
                val d = st.data
                val cur = d.revenueCurrency ?: "Mixed"
                if (isCompact) {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StarXKpiTile("Paid Revenue", "$cur ${formatDecimal(d.totalRevenue, 0)}", deltaLabel = "Verified", deltaPositive = true, compact = true, modifier = Modifier.weight(1f).fillMaxHeight())
                        StarXKpiTile("Active Leads", d.activeLeadsCount.toString(), subtitle = "CRM pipeline", compact = true, modifier = Modifier.weight(1f).fillMaxHeight())
                    }
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StarXKpiTile("Bookings", d.upcomingBookingsCount.toString(), subtitle = "Next 7 days", compact = true, modifier = Modifier.weight(1f).fillMaxHeight())
                        StarXKpiTile("AI Fleet", "${d.activeAgentsCount} active", deltaLabel = "${formatDecimal(d.conversionRate, 1)}%", deltaPositive = true, compact = true, modifier = Modifier.weight(1f).fillMaxHeight())
                    }
                } else {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        StarXKpiTile("Paid Revenue", "$cur ${formatDecimal(d.totalRevenue, 0)}", subtitle = "Verified total", deltaLabel = "Verified", deltaPositive = true, modifier = Modifier.weight(1f).fillMaxHeight())
                        StarXKpiTile("Active Leads", d.activeLeadsCount.toString(), subtitle = "CRM pipeline", modifier = Modifier.weight(1f).fillMaxHeight())
                        StarXKpiTile("Upcoming Bookings", d.upcomingBookingsCount.toString(), subtitle = "Next 7 days", modifier = Modifier.weight(1f).fillMaxHeight())
                        StarXKpiTile("AI Fleet Active", d.activeAgentsCount.toString(), subtitle = "${formatDecimal(d.conversionRate, 1)}% conv.", deltaLabel = "Online", deltaPositive = true, modifier = Modifier.weight(1f).fillMaxHeight())
                    }
                }

                // Charts & Channel Breakdown (equal-height balanced row with distribution bars)
                if (isCompact) {
                    StarXAccessibleBarChart(
                        title = "7-Day Revenue Trend",
                        values = d.revenueTrend.map { it.label to it.value },
                        summaryDescription = "$cur ${formatDecimal(d.revenueTrend.sumOf { it.value }, 0)}",
                        height = 132.dp
                    )
                } else {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        StarXAccessibleBarChart(
                            title = "7-Day Revenue Trend",
                            values = d.revenueTrend.map { it.label to it.value },
                            summaryDescription = "$cur ${formatDecimal(d.revenueTrend.sumOf { it.value }, 0)}",
                            height = 136.dp,
                            modifier = Modifier.weight(1.4f).fillMaxHeight()
                        )
                        val maxChCount = (d.channelDistribution.maxOfOrNull { it.count } ?: 1).coerceAtLeast(1)
                        Column(
                            modifier = Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                            verticalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Channel Mix", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                d.channelDistribution.forEachIndexed { idx, ch ->
                                    val barFrac = (ch.count.toFloat() / maxChCount.toFloat()).coerceIn(0.06f, 1f)
                                    val barColor = when (idx) {
                                        0 -> colors.accent
                                        1 -> colors.accent.copy(alpha = 0.84f)
                                        2 -> colors.accent.copy(alpha = 0.68f)
                                        else -> colors.accent.copy(alpha = 0.54f)
                                    }
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text(ch.channel, color = colors.textSecondary, fontSize = 12.sp)
                                            Text("${ch.count} (${ch.percentage})", color = colors.textPrimary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                                        }
                                        Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(999.dp)).background(colors.hairline.copy(alpha = 0.55f))) {
                                            Box(Modifier.fillMaxWidth(barFrac).height(6.dp).clip(RoundedCornerShape(999.dp)).background(barColor))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Recent Conversations requiring attention
                StarXSectionHeader(
                    title = "Recent Conversations",
                    trailing = {
                        OutlinedButton(onClick = { onNavigate(StarXDestination.INBOX) }) { Text("Open Inbox", fontSize = 12.sp) }
                    }
                )
                d.recentConversations.forEach { conv ->
                    Row(
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
                            .clickable {
                                actions.onSelectConversation(conv.id)
                                onNavigate(StarXDestination.INBOX)
                            }
                            .padding(horizontal = 14.dp, vertical = 11.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("${conv.customerName} • ${conv.channel}", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(conv.lastMessage.orEmpty(), color = colors.textSecondary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        StarXStatusBadge(
                            label = if (conv.controlMode == "human") "Human" else "AI",
                            tone = if (conv.controlMode == "human") StarXStatusTone.WARNING else StarXStatusTone.SUCCESS,
                            icon = if (conv.controlMode == "human") Icons.Default.Person else Icons.Default.SupportAgent
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
fun UnifiedInboxScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean, isTouchTarget: Boolean = false) {
    val colors = LocalStarXLiquidColors.current
    var channelFilter by remember { mutableStateOf("All") }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var draftText by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Unified Inbox", "WhatsApp, Instagram, Web Chat & Email with AI/Human handoff")
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("All", "WhatsApp", "Instagram", "Web", "Email").forEach { ch ->
                StarXChip(
                    label = ch,
                    selected = channelFilter == ch,
                    onClick = { channelFilter = ch },
                    minHeight = if (isTouchTarget) StarXSpacing.minTouchTarget else StarXSpacing.minDesktopTarget
                )
            }
        }
        when (val st = snapshot.conversations) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading conversations…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.INBOX) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val filtered = st.data.filter { channelFilter == "All" || it.channel.equals(channelFilter, ignoreCase = true) }
                val active = filtered.firstOrNull { it.id == selectedId } ?: filtered.firstOrNull()
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        filtered.forEach { conv ->
                            Column(
                                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md))
                                    .background(if (active?.id == conv.id) colors.accent.copy(alpha = 0.12f) else colors.elevatedSurface)
                                    .border(1.dp, if (active?.id == conv.id) colors.accent else colors.hairline, RoundedCornerShape(StarXRadii.md))
                                    .clickable {
                                        selectedId = conv.id
                                        actions.onSelectConversation(conv.id)
                                    }
                                    .padding(horizontal = 14.dp, vertical = 11.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(conv.customerName, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                    StarXStatusBadge(conv.channel, if (conv.unreadCount > 0) StarXStatusTone.INFO else StarXStatusTone.NEUTRAL)
                                }
                                Text(conv.lastMessage.orEmpty(), color = colors.textSecondary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                    if (isDualPane && active != null) {
                        Column(
                            modifier = Modifier.weight(1.25f).clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(active.customerName, color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                StarXStatusBadge(if (active.controlMode == "human") "Human Control" else "AI Active", if (active.controlMode == "human") StarXStatusTone.WARNING else StarXStatusTone.SUCCESS)
                            }
                            snapshot.selectedConversationMessages.forEach { msg ->
                                Box(
                                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md))
                                        .background(if (msg.isInternal) colors.statusWarning.copy(alpha = 0.14f) else colors.contentSurface)
                                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp)
                                ) {
                                    Column {
                                        Text("${msg.role.uppercase()} • ${msg.createdAt}", color = colors.textMuted, fontSize = 11.sp)
                                        Text(msg.content, color = colors.textPrimary, fontSize = 13.sp)
                                    }
                                }
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = draftText,
                                    onValueChange = { draftText = it },
                                    label = { Text("Write a reply draft…") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = {
                                        if (draftText.isNotBlank()) {
                                            actions.onSaveInboxDraft(active.id, draftText)
                                            draftText = ""
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                                ) {
                                    Icon(Icons.Default.Save, contentDescription = "Save reply draft", modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CrmScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    var selectedLeadId by remember { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Intelligent CRM", "Scoped leads pipeline with qualification scoring")
        when (val st = snapshot.leads) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading CRM leads…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CRM) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val active = st.data.firstOrNull { it.id == selectedLeadId } ?: st.data.firstOrNull()
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        st.data.forEach { lead ->
                            Row(
                                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md))
                                    .background(if (active?.id == lead.id && isDualPane) colors.accent.copy(alpha = 0.12f) else colors.elevatedSurface)
                                    .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
                                    .clickable { selectedLeadId = lead.id }
                                    .padding(horizontal = 14.dp, vertical = 11.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(lead.name, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                    Text("${lead.source} • ${lead.email ?: lead.phone ?: "No contact"}", color = colors.textSecondary, fontSize = 12.sp)
                                }
                                StarXStatusBadge("Score ${lead.score}", if (lead.score >= 80) StarXStatusTone.SUCCESS else StarXStatusTone.INFO)
                            }
                        }
                    }
                    if (isDualPane && active != null) {
                        Column(
                            Modifier.weight(0.9f).clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(active.name, color = colors.textPrimary, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                            StarXStatusBadge(active.status.replaceFirstChar { it.uppercase() }, StarXStatusTone.INFO)
                            Text("Email: ${active.email ?: "—"}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("Phone: ${active.phone ?: "—"}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("Notes: ${active.notes ?: "None"}", color = colors.textSecondary, fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CalendarScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Calendar & Appointments", "Live server confirmation required for new bookings (never silently queued offline)")
        when (val st = snapshot.appointments) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading appointments…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CALENDAR) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> st.data.forEach { appt ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("${appt.serviceName} — ${appt.customerName}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        Text("${appt.startTime} → ${appt.endTime} (${appt.timezone})", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    }
                    StarXStatusBadge(appt.status.replaceFirstChar { it.uppercase() }, if (appt.status == "confirmed") StarXStatusTone.SUCCESS else StarXStatusTone.INFO, Icons.Default.CalendarToday)
                }
            }
        }
    }
}

@Composable
fun OrdersAndBillingScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader(
            "Orders & Creem Billing",
            "Creem is the sole Merchant of Record. Checkout & portal open strictly in the system browser.",
            trailing = {
                Button(
                    onClick = { actions.onOpenBillingPortal() },
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                ) {
                    Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Open Billing Portal", fontSize = 12.sp)
                }
            }
        )
        when (val st = snapshot.orders) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading orders…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.ORDERS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> st.data.forEach { order ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("${order.orderNumber} • ${order.customerName}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        Text("${order.currency} ${formatDecimal(order.totalAmount, 2)} • ${order.createdAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    }
                    StarXStatusBadge(
                        label = order.paymentStatus.replaceFirstChar { it.uppercase() },
                        tone = if (order.paymentStatus == "paid") StarXStatusTone.SUCCESS else StarXStatusTone.WARNING
                    )
                }
            }
        }
        StarXSectionHeader("Subscription Invoices (Creem)")
        if (snapshot.invoices.isEmpty()) {
            StarXEmptyBanner("No invoices yet", "Completed Creem billing cycles appear here.")
        } else {
            snapshot.invoices.forEach { inv ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${inv.id} • ${inv.createdAt ?: "—"}", color = colors.textPrimary, fontSize = 13.sp)
                    Text("${inv.currency} ${formatDecimal(inv.amount, 2)} • ${inv.status.uppercase()}", color = colors.textSecondary, fontSize = 13.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                }
            }
        }
    }
}

@Composable
fun TasksScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Tasks", "Allowlisted for offline edits — queued safely in Room KMP outbox with idempotency keys")
        when (val st = snapshot.tasks) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading tasks…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.TASKS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> st.data.forEach { task ->
                val done = task.status == "completed"
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
                        .clickable { actions.onToggleTaskStatus(task) }
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        if (done) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked,
                        contentDescription = if (done) "Completed" else "Mark completed",
                        tint = if (done) colors.statusSuccess else colors.textMuted
                    )
                    Column(Modifier.weight(1f)) {
                        Text(task.title, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        Text("Due: ${task.dueDate ?: "No deadline"}", color = colors.textMuted, fontSize = 11.sp)
                    }
                    StarXStatusBadge(task.priority.replaceFirstChar { it.uppercase() }, if (task.priority in setOf("high", "urgent")) StarXStatusTone.ERROR else StarXStatusTone.INFO)
                }
            }
        }
    }
}
