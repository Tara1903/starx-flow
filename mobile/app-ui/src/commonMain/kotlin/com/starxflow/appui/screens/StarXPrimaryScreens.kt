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
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.appui.StarXDestination
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXWorkspaceSnapshot
import com.starxflow.appui.formatDecimal
import com.starxflow.appui.formatEnumLabel
import com.starxflow.appui.formatGroupedInt
import com.starxflow.appui.formatInvoiceCode
import com.starxflow.appui.planRank
import com.starxflow.designsystem.components.StarXAccessibleBarChart
import com.starxflow.designsystem.components.starXPrimaryButtonColors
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
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .background(
                Brush.radialGradient(
                    colors = listOf(
                        colors.accent.copy(alpha = if (colors.isDark) 0.16f else 0.10f),
                        Color.Transparent
                    ),
                    radius = 900f
                )
            )
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 440.dp)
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
                    Text("Sign in to your workspace", color = colors.textMuted, fontSize = 12.sp)
                }
            }
            if (!errorMessage.isNullOrBlank()) StarXErrorBanner(errorMessage)
            if (!statusMessage.isNullOrBlank()) {
                Text(statusMessage, color = colors.textSecondary, fontSize = 13.sp)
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
                    colors = starXPrimaryButtonColors(),
                    modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minTouchTarget)
                ) {
                    Text(if (codeSent) "Verify Code" else "Send 8-Character Code", maxLines = 1, overflow = TextOverflow.Ellipsis)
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
                Text("Continue in Browser", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            Text(
                "Browser sign-in opens your default browser securely without embedded web views.",
                color = colors.textMuted,
                fontSize = 11.sp
            )
        }
    }
}

@Composable
fun BusinessOsDashboardScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    onNavigate: (StarXDestination) -> Unit,
    useTwoByTwoKpi: Boolean
) {
    val colors = LocalStarXLiquidColors.current
    val isLoading = snapshot.dashboard is StarXViewState.Loading
    val headerStatus = when {
        snapshot.isOffline -> "Offline Cache" to StarXStatusTone.WARNING
        isLoading -> "Syncing" to StarXStatusTone.INFO
        else -> "Live" to StarXStatusTone.SUCCESS
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader(
            title = "Business OS",
            subtitle = "${snapshot.activeWorkspaceName} • ${formatEnumLabel(snapshot.userRole)} • ${formatEnumLabel(snapshot.planName)} Plan",
            trailing = {
                StarXStatusBadge(
                    label = headerStatus.first,
                    tone = headerStatus.second
                )
            }
        )
        if (snapshot.isOffline || (snapshot.queuedOutboxCount > 0 && !isLoading)) {
            StarXOfflineBanner(
                cachedLabel = if (snapshot.isOffline) "Offline — cached snapshot (last synced 2m ago)" else "Updates queued",
                queuedMutations = snapshot.queuedOutboxCount,
                isOffline = snapshot.isOffline,
                actionLabel = if (snapshot.isOffline) "Retry sync" else "Sync now",
                onAction = { actions.onRefresh(StarXDestination.DASHBOARD) }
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
                if (useTwoByTwoKpi) {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StarXKpiTile(
                            label = "Paid Revenue",
                            value = "$cur ${formatDecimal(d.totalRevenue, 0)}",
                            deltaLabel = "Verified",
                            deltaIsTrend = false,
                            statusTone = StarXStatusTone.SUCCESS,
                            statusIcon = Icons.Default.CheckCircle,
                            compact = true,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                        StarXKpiTile(
                            label = "Active Leads",
                            value = formatGroupedInt(d.activeLeadsCount.toLong()),
                            subtitle = "CRM pipeline",
                            compact = true,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                    }
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StarXKpiTile(
                            label = "Upcoming Bookings",
                            value = formatGroupedInt(d.upcomingBookingsCount.toLong()),
                            subtitle = "Next 7 days",
                            compact = true,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                        StarXKpiTile(
                            label = "AI Fleet Active",
                            value = d.activeAgentsCount.toString(),
                            subtitle = "${formatDecimal(d.conversionRate, 1)}% conv.",
                            deltaLabel = "Online",
                            deltaIsTrend = false,
                            statusTone = StarXStatusTone.SUCCESS,
                            statusIcon = null,
                            compact = true,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                    }
                } else {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        StarXKpiTile(
                            label = "Paid Revenue",
                            value = "$cur ${formatDecimal(d.totalRevenue, 0)}",
                            subtitle = "Settled orders",
                            deltaLabel = "Verified",
                            deltaIsTrend = false,
                            statusTone = StarXStatusTone.SUCCESS,
                            statusIcon = Icons.Default.CheckCircle,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                        StarXKpiTile(
                            label = "Active Leads",
                            value = formatGroupedInt(d.activeLeadsCount.toLong()),
                            subtitle = "CRM pipeline",
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                        StarXKpiTile(
                            label = "Upcoming Bookings",
                            value = formatGroupedInt(d.upcomingBookingsCount.toLong()),
                            subtitle = "Next 7 days",
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                        StarXKpiTile(
                            label = "AI Fleet Active",
                            value = d.activeAgentsCount.toString(),
                            subtitle = "${formatDecimal(d.conversionRate, 1)}% conv.",
                            deltaLabel = "Online",
                            deltaIsTrend = false,
                            statusTone = StarXStatusTone.SUCCESS,
                            statusIcon = null,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                    }
                }

                // Charts & Channel Breakdown (equal-height balanced row with distribution bars)
                if (useTwoByTwoKpi) {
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
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
fun UnifiedInboxScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean, isTouchTarget: Boolean = false) {
    val colors = LocalStarXLiquidColors.current
    var channelFilter by remember { mutableStateOf("All") }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var draftText by remember { mutableStateOf("") }

    // Dual-pane keeps composer pinned at bottom so Save draft & Send reply never scroll off-screen at 840x900!
    Column(
        modifier = if (isDualPane) Modifier.fillMaxSize() else Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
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
                Row(
                    modifier = if (isDualPane) Modifier.fillMaxWidth().weight(1f) else Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Column(
                        modifier = if (isDualPane) Modifier.weight(0.95f).fillMaxHeight().verticalScroll(rememberScrollState()) else Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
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
                            modifier = Modifier.weight(1.25f).fillMaxHeight().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg)).padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            // Pinned 2-row header prevents name/pill collision on 840px dual-pane tablets!
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(active.customerName, color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                    Spacer(Modifier.width(8.dp))
                                    StarXStatusBadge(formatEnumLabel(active.channel), StarXStatusTone.INFO)
                                }
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    StarXStatusBadge(
                                        if (active.controlMode == "human") "Human Control" else "AI Active",
                                        if (active.controlMode == "human") StarXStatusTone.WARNING else StarXStatusTone.SUCCESS
                                    )
                                    OutlinedButton(
                                        onClick = {
                                            val next = if (active.controlMode == "human") "ai" else "human"
                                            actions.onUpdateControlMode(active.id, next)
                                        },
                                        modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
                                    ) {
                                        Text(if (active.controlMode == "human") "Hand back to AI" else "Take Over", fontSize = 11.sp)
                                    }
                                }
                            }
                            // Scrollable message thread ONLY — composer stays permanently visible!
                            Column(
                                modifier = Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                snapshot.selectedConversationMessages.forEach { msg ->
                                    Box(
                                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md))
                                            .background(if (msg.isInternal) colors.statusWarning.copy(alpha = 0.14f) else colors.contentSurface)
                                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(12.dp)
                                    ) {
                                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Text("${formatEnumLabel(msg.role)} • ${msg.createdAt}", color = colors.textMuted, fontSize = 11.sp)
                                            Text(msg.content, color = colors.textPrimary, fontSize = 13.sp)
                                        }
                                    }
                                }
                            }
                            // Pinned full-width composer keeps Save draft & Send reply ALWAYS visible at 840x900!
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = draftText,
                                    onValueChange = { draftText = it },
                                    placeholder = { Text("Write a reply…", color = colors.textMuted, fontSize = 13.sp) },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    OutlinedButton(
                                        onClick = {
                                            if (draftText.isNotBlank()) {
                                                actions.onSaveInboxDraft(active.id, draftText)
                                                draftText = ""
                                            }
                                        },
                                        enabled = draftText.isNotBlank(),
                                        modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
                                    ) {
                                        Icon(Icons.Default.Save, contentDescription = null, modifier = Modifier.size(14.dp), tint = if (draftText.isNotBlank()) colors.textPrimary else colors.textMuted)
                                        Spacer(Modifier.width(6.dp))
                                        Text("Save draft", fontSize = 12.sp, color = if (draftText.isNotBlank()) colors.textPrimary else colors.textMuted)
                                    }
                                    Button(
                                        onClick = {
                                            if (draftText.isNotBlank()) {
                                                actions.onSendMessage(active.id, draftText.trim())
                                                draftText = ""
                                            }
                                        },
                                        enabled = draftText.isNotBlank() && !snapshot.isOffline,
                                        colors = starXPrimaryButtonColors(),
                                        modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
                                    ) {
                                        Text("Send reply", fontSize = 12.sp)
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

@Composable
fun CrmScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    var selectedLeadId by remember { mutableStateOf<String?>(null) }
    var newLeadName by remember { mutableStateOf("") }
    var newLeadEmail by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Intelligent CRM", "Scoped leads pipeline with qualification scoring")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = newLeadName,
                onValueChange = { newLeadName = it },
                label = { Text("New lead name") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = newLeadEmail,
                onValueChange = { newLeadEmail = it },
                label = { Text("Email (optional)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = {
                    if (newLeadName.isNotBlank()) {
                        actions.onCreateLead(newLeadName.trim(), newLeadEmail.trim().ifBlank { null }, null)
                        newLeadName = ""
                        newLeadEmail = ""
                    }
                },
                enabled = newLeadName.trim().length >= 2,
                colors = starXPrimaryButtonColors(),
                modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
            ) { Text("Add Lead", fontSize = 12.sp) }
        }
        when (val st = snapshot.leads) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading CRM leads…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CRM) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Add first lead") {
                if (newLeadName.isBlank()) newLeadName = "New Prospect"
            }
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
                                    Text("${formatEnumLabel(lead.source)} • ${lead.email ?: lead.phone ?: "No contact"}", color = colors.textSecondary, fontSize = 12.sp)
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
                            Text("Update Stage", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("new", "contacted", "qualified", "converted").forEach { stage ->
                                    StarXChip(
                                        label = stage.replaceFirstChar { it.uppercase() },
                                        selected = active.status.equals(stage, ignoreCase = true),
                                        onClick = { actions.onUpdateLeadStatus(active.id, stage) }
                                    )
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
fun CalendarScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            title = "Calendar & Appointments",
            subtitle = "Confirmed bookings require an active connection.",
            trailing = {
                OutlinedButton(onClick = { actions.onRefresh(StarXDestination.CALENDAR) }) {
                    Text("Refresh schedule", fontSize = 12.sp, color = colors.textPrimary)
                }
            }
        )
        when (val st = snapshot.appointments) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading appointments…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CALENDAR) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh schedule") { actions.onRefresh(StarXDestination.CALENDAR) }
            is StarXViewState.Populated -> {
                val confirmedCount = st.data.count { it.status.equals("confirmed", ignoreCase = true) }
                val pendingCount = st.data.size - confirmedCount
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StarXKpiTile("Scheduled", st.data.size.toString(), subtitle = "Upcoming window", modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Confirmed", confirmedCount.toString(), deltaLabel = "Active", deltaIsTrend = false, statusTone = StarXStatusTone.SUCCESS, modifier = Modifier.weight(1f).fillMaxHeight())
                    StarXKpiTile("Awaiting Confirmation", pendingCount.toString(), subtitle = "Pending action", modifier = Modifier.weight(1f).fillMaxHeight())
                }
                st.data.forEach { appt ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("${appt.serviceName} — ${appt.customerName}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("${appt.startTime} → ${appt.endTime} (${appt.timezone})", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                            if (!appt.notes.isNullOrBlank()) Text(appt.notes!!, color = colors.textMuted, fontSize = 11.sp)
                        }
                        StarXStatusBadge(formatEnumLabel(appt.status), if (appt.status == "confirmed") StarXStatusTone.SUCCESS else StarXStatusTone.INFO, Icons.Default.CalendarToday)
                    }
                }
            }
        }
    }
}

@Composable
fun OrdersAndBillingScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    val currentRank = planRank(snapshot.planName)
    val hasHigherTier = listOf("starter", "growth", "pro").any { planRank(it) > currentRank }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader(
            "Orders & Billing",
            "Current plan: ${formatEnumLabel(snapshot.planName)} • Billing via Creem opens securely in your browser.",
            trailing = {
                if (hasHigherTier) {
                    OutlinedButton(onClick = { actions.onOpenBillingPortal() }) {
                        Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(15.dp), tint = colors.accentOnSurface)
                        Spacer(Modifier.width(6.dp))
                        Text("Open Billing Portal", fontSize = 12.sp, color = colors.textPrimary)
                    }
                } else {
                    Button(
                        onClick = { actions.onOpenBillingPortal() },
                        colors = starXPrimaryButtonColors()
                    ) {
                        Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Open Billing Portal", fontSize = 12.sp)
                    }
                }
            }
        )
        when (val st = snapshot.orders) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading orders…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.ORDERS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh orders") { actions.onRefresh(StarXDestination.ORDERS) }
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
                        label = formatEnumLabel(order.paymentStatus),
                        tone = if (order.paymentStatus == "paid") StarXStatusTone.SUCCESS else StarXStatusTone.WARNING
                    )
                }
            }
        }
        StarXSectionHeader("Subscription Plans & Invoices")
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            listOf("starter" to "Starter", "growth" to "Growth", "pro" to "Pro").forEach { (planId, display) ->
                val tierRank = planRank(planId)
                when {
                    tierRank == currentRank -> StarXStatusBadge("Current plan: $display", StarXStatusTone.SUCCESS, Icons.Default.CheckCircle)
                    tierRank > currentRank -> Button(
                        onClick = { actions.onOpenCreemCheckout(planId, "monthly") },
                        colors = starXPrimaryButtonColors(),
                        modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
                    ) {
                        Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Upgrade to $display", fontSize = 12.sp)
                    }
                    else -> OutlinedButton(
                        onClick = { actions.onOpenBillingPortal() },
                        modifier = Modifier.heightIn(min = StarXSpacing.minDesktopTarget)
                    ) {
                        Text("Manage downgrade in portal", color = colors.textSecondary, fontSize = 12.sp)
                    }
                }
            }
        }
        if (snapshot.invoices.isEmpty()) {
            StarXEmptyBanner("No invoices yet", "Completed billing cycles appear here.")
        } else {
            snapshot.invoices.forEach { inv ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                        .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("${formatInvoiceCode(inv.id)} • ${inv.createdAt ?: "—"}", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${inv.currency} ${formatDecimal(inv.amount, 2)}", color = colors.textPrimary, fontSize = 13.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                        StarXStatusBadge(formatEnumLabel(inv.status), if (inv.status.equals("paid", true)) StarXStatusTone.SUCCESS else StarXStatusTone.WARNING)
                    }
                }
            }
        }
    }
}

@Composable
fun TasksScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    var newTaskTitle by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Tasks", "Changes save offline and sync automatically when reconnected.")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = newTaskTitle,
                onValueChange = { newTaskTitle = it },
                label = { Text("Add follow-up task…") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = {
                    if (newTaskTitle.isNotBlank()) {
                        actions.onCreateTask(newTaskTitle.trim(), "medium")
                        newTaskTitle = ""
                    }
                },
                enabled = newTaskTitle.trim().length >= 2,
                colors = starXPrimaryButtonColors(),
                modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
            ) { Text("Add Task", fontSize = 12.sp) }
        }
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
                        Text(
                            task.title,
                            color = if (done) colors.textMuted else colors.textPrimary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Medium,
                            textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None
                        )
                        Text("Due: ${task.dueDate ?: "No deadline"}", color = colors.textMuted, fontSize = 11.sp)
                    }
                    val prioTone = when (task.priority.lowercase()) {
                        "high", "urgent" -> StarXStatusTone.ERROR
                        "medium" -> StarXStatusTone.WARNING
                        else -> StarXStatusTone.NEUTRAL
                    }
                    StarXStatusBadge(task.priority.replaceFirstChar { it.uppercase() }, prioTone)
                }
            }
        }
    }
}
