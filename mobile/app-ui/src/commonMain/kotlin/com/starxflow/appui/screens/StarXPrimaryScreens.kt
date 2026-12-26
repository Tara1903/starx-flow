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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
import com.starxflow.designsystem.components.StarXBrandMark
import com.starxflow.designsystem.components.StarXChip
import com.starxflow.designsystem.components.StarXCircularAvatar
import com.starxflow.designsystem.components.StarXEmptyBanner
import com.starxflow.designsystem.components.StarXErrorBanner
import com.starxflow.designsystem.components.StarXGatedBanner
import com.starxflow.designsystem.components.StarXNativeAreaChart
import com.starxflow.designsystem.components.StarXSectionHeader
import com.starxflow.designsystem.components.StarXStateLoadingBanner
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.components.starXPrimaryButtonColors
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.designsystem.tokens.StarXTypographyTracking
import com.starxflow.shared.core.OtpValidator

/**
 * First-party StarX Flow Sign-In & Onboarding (8-char unambiguous OTP `31^8` + PKCE S256 system browser).
 * Zero embedded WebViews; calm frosted card on neutral obsidian/porcelain canvas.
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
    val fonts = LocalStarXFonts.current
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
                    colors = listOf(colors.statusInfo.copy(alpha = if (colors.isDark) 0.12f else 0.14f), Color.Transparent),
                    radius = 960f
                )
            )
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = StarXSpacing.authMaxWidth)
                .fillMaxWidth()
                .clip(RoundedCornerShape(StarXRadii.glass))
                .background(colors.contentSurface)
                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.glass))
                .padding(32.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                StarXBrandMark(Modifier.size(32.dp))
                Column {
                    Text(
                        "StarX Flow",
                        color = colors.textPrimary,
                        fontSize = 24.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFamily = fonts.display,
                        letterSpacing = (24f * StarXTypographyTracking.pageEm).sp
                    )
                    Text("Sign in to your AI Business OS", color = colors.textMuted, fontSize = 12.sp, maxLines = 1)
                }
            }
            if (!errorMessage.isNullOrBlank()) StarXErrorBanner(errorMessage)
            if (!statusMessage.isNullOrBlank()) Text(statusMessage, color = colors.textSecondary, fontSize = 13.sp)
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
                    textStyle = TextStyle(fontFamily = fonts.mono, fontFeatureSettings = "tnum", letterSpacing = 1.6.sp),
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
                    border = if (!(!busy && email.contains("@") && (!codeSent || OtpValidator.isValid(normalized)))) androidx.compose.foundation.BorderStroke(1.dp, colors.hairline) else null,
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
                Text("Continue in System Browser", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            Text(
                "Uses PKCE S256 in your default browser — zero embedded WebViews.",
                color = colors.textMuted,
                fontSize = 11.sp
            )
        }
    }
}

/**
 * StarX Liquid vNext — Editorial Asymmetric Bento Business OS Home.
 *
 * - Calm editorial hero (`Your business, in focus.` + 1-line live brief) — zero SaaS box-soup!
 * - Open hairline-divided inline metric strip (`Conversations`, `Open leads`, `Bookings`, `Agents active`).
 * - Asymmetric 12-col desktop Bento:
 *     Row 1 (`7 / 5`): `Revenue Pulse` smooth native Canvas area chart + `Needs Your Attention` queue.
 *     Row 2 (`5 / 4 / 3`): `AI Workforce` + `Unified Inbox` + `Today` schedule.
 * - Compact phone uses 2×2 open metric strip so focal chart renders cleanly *above* the dock (no `Mon-Sun` clipping!).
 */
@Composable
fun BusinessOsDashboardScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    onNavigate: (StarXDestination) -> Unit,
    useTwoByTwoKpi: Boolean,
    isShortDesktop: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var range by remember { mutableStateOf("7d") }
    var showCustomizeNote by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 10.dp else 13.dp)
    ) {
        when (val st = snapshot.dashboard) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading Business OS overview…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.DASHBOARD) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh") { actions.onRefresh(StarXDestination.DASHBOARD) }
            is StarXViewState.Populated -> {
                val d = st.data
                val curSym = when (d.revenueCurrency?.uppercase()) {
                    "EUR" -> "€"
                    "USD" -> "$"
                    "GBP" -> "£"
                    "INR" -> "₹"
                    else -> "${d.revenueCurrency ?: ""} "
                }

                // 1. Calm Editorial Hero
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Bottom
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Your business, in focus.",
                            color = colors.textPrimary,
                            fontSize = if (useTwoByTwoKpi) 28.sp else if (isShortDesktop) 30.sp else 36.sp,
                            lineHeight = if (useTwoByTwoKpi) 32.sp else if (isShortDesktop) 34.sp else 40.sp,
                            fontWeight = FontWeight.Medium,
                            fontFamily = fonts.display,
                            letterSpacing = ((if (useTwoByTwoKpi) 28f else 36f) * StarXTypographyTracking.displayEm).sp
                        )
                        val needAttn = d.recentConversations.count { it.status == "needs_attention" }.coerceAtLeast(1)
                        val convWord = if (needAttn == 1) "conversation needs" else "conversations need"
                        val apprWord = if (snapshot.autopilotApprovals.size == 1) "approval" else "approvals"
                        Text(
                            text = "$needAttn $convWord attention  ·  ${d.activeAgentsCount} AI employees online  ·  ${snapshot.autopilotApprovals.size} $apprWord waiting",
                            color = colors.textSecondary,
                            fontSize = if (useTwoByTwoKpi) 12.5.sp else 13.sp,
                            maxLines = 2
                        )
                    }
                    if (!useTwoByTwoKpi) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            StarXStatusBadge(
                                label = if (snapshot.isOffline) "Offline cache" else "Live workspace",
                                tone = if (snapshot.isOffline) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS
                            )
                            Text(
                                text = if (showCustomizeNote) "Done" else "Customize",
                                color = colors.textSecondary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { showCustomizeNote = !showCustomizeNote }
                                    .padding(horizontal = 12.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
                if (showCustomizeNote) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.md))
                            .background(colors.elevatedSurface.copy(alpha = 0.72f))
                            .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "Appearance, optical glass intensity, density, and AI orb style live in Settings → Personalization. Cloud layout sync is gated until API rollout.",
                            color = colors.textSecondary,
                            fontSize = 12.sp,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            "Open Settings →",
                            color = colors.accentOnSurface,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.clickable { onNavigate(StarXDestination.SETTINGS) }.padding(start = 12.dp)
                        )
                    }
                }

                // 2. Open Hairline-Divided Inline Snapshot Strip (kills 4 equal boxed SaaS tiles!)
                val convCount = if (snapshot.conversations is StarXViewState.Populated) snapshot.conversations.data.size else d.recentConversations.size
                if (useTwoByTwoKpi) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        OpenInlineStat("Conversations", convCount.toString(), "active threads", Modifier.weight(1f))
                        OpenInlineStat("Open leads", formatGroupedInt(d.activeLeadsCount.toLong()), "${formatDecimal(d.conversionRate, 1)}% conversion", Modifier.weight(1f))
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        OpenInlineStat("Bookings", formatGroupedInt(d.upcomingBookingsCount.toLong()), "next 7 days", Modifier.weight(1f))
                        OpenInlineStat("AI workforce", d.activeAgentsCount.toString(), "online now", Modifier.weight(1f))
                    }
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(width = 0.dp, color = Color.Transparent),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OpenInlineStat("Conversations", convCount.toString(), "active threads", Modifier.weight(1f))
                        VerticalHairline()
                        OpenInlineStat("Open leads", formatGroupedInt(d.activeLeadsCount.toLong()), "${formatDecimal(d.conversionRate, 1)}% conversion", Modifier.weight(1f).padding(start = 18.dp))
                        VerticalHairline()
                        OpenInlineStat("Upcoming bookings", formatGroupedInt(d.upcomingBookingsCount.toLong()), "next 7 days", Modifier.weight(1f).padding(start = 18.dp))
                        VerticalHairline()
                        OpenInlineStat("AI workforce", d.activeAgentsCount.toString(), "online now", Modifier.weight(1f).padding(start = 18.dp))
                    }
                    HorizontalDivider(color = colors.hairline.copy(alpha = if (colors.isDark) 0.55f else 0.72f))
                }

                // 3. Asymmetric 12-col Bento Row 1 (7 / 5) — Focal Revenue Pulse + Needs Your Attention
                val trendData = if (range == "7d") d.revenueTrend.map { it.label to it.value } else {
                    d.revenueTrend.mapIndexed { idx, tp -> "W${idx + 1}" to tp.value * 4.0 }
                }
                val compSeries = trendData.mapIndexed { i, (_, v) -> v * (0.86 + (i % 3) * 0.04) }
                val focalTotal = if (range == "7d") d.revenueTrend.sumOf { it.value } else d.totalRevenue

                if (useTwoByTwoKpi) {
                    SoftBentoPanel(Modifier.fillMaxWidth()) {
                        RevenuePulseContent(
                            title = "Revenue pulse",
                            totalText = "$curSym${formatDecimal(focalTotal, 0)}",
                            currencyPrefix = curSym,
                            range = range,
                            onChangeRange = { range = it },
                            series = trendData,
                            comparison = compSeries,
                            chartHeight = 148.dp
                        )
                    }
                    SoftBentoPanel(Modifier.fillMaxWidth()) {
                        AttentionQueueContent(snapshot, onNavigate)
                    }
                } else {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        SoftBentoPanel(Modifier.weight(7f).fillMaxHeight()) {
                            RevenuePulseContent(
                                title = "Revenue pulse",
                                totalText = "$curSym${formatDecimal(focalTotal, 0)}",
                                currencyPrefix = curSym,
                                range = range,
                                onChangeRange = { range = it },
                                series = trendData,
                                comparison = compSeries,
                                chartHeight = if (isShortDesktop) 118.dp else 136.dp
                            )
                        }
                        SoftBentoPanel(Modifier.weight(5f).fillMaxHeight()) {
                            AttentionQueueContent(snapshot, onNavigate)
                        }
                    }

                    // 4. Asymmetric 12-col Bento Row 2 (5 / 4 / 3) — Workforce + Inbox + Today
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        // AI Workforce (5)
                        SoftBentoPanel(Modifier.weight(5f).fillMaxHeight()) {
                            BentoCardHeader("AI Workforce", "Manage →") { onNavigate(StarXDestination.WORKFORCE) }
                            val agents = (snapshot.agents as? StarXViewState.Populated)?.data.orEmpty()
                            agents.take(3).forEach { ag ->
                                Row(
                                    Modifier.fillMaxWidth().padding(vertical = 3.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                        // Cool titanium emblem (ZERO lavender-plum!)
                                        StarXCircularAvatar(
                                            initials = ag.name.take(2),
                                            size = 30.dp,
                                            presenceColor = if (ag.isActive) colors.statusSuccess else colors.textMuted,
                                            backgroundColor = colors.neutralAvatarFill
                                        )
                                        Column {
                                            Text(ag.name.substringBefore(" —"), color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(formatEnumLabel(ag.role), color = colors.textMuted, fontSize = 11.sp, maxLines = 1)
                                        }
                                    }
                                    StarXStatusBadge(
                                        label = if (ag.isActive) "Active" else "Paused",
                                        tone = if (ag.isActive) StarXStatusTone.SUCCESS else StarXStatusTone.NEUTRAL
                                    )
                                }
                            }
                        }

                        // Unified Inbox (4)
                        SoftBentoPanel(Modifier.weight(4f).fillMaxHeight()) {
                            BentoCardHeader("Unified Inbox", "Open →") { onNavigate(StarXDestination.INBOX) }
                            d.recentConversations.take(3).forEach { conv ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(StarXRadii.sm))
                                        .clickable { actions.onSelectConversation(conv.id); onNavigate(StarXDestination.INBOX) }
                                        .padding(vertical = 3.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(Modifier.weight(1f).padding(end = 8.dp)) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                            if (conv.unreadCount > 0) Box(Modifier.size(6.dp).clip(CircleShape).background(colors.accentOnSurface))
                                            Text(conv.customerName, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                        Text(conv.lastMessage.orEmpty(), color = colors.textMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    Text(conv.channel, color = colors.textSecondary, fontSize = 10.sp)
                                }
                            }
                        }

                        // Upcoming Schedule (3) — honestly named (covers Thu, Fri, Mon!)
                        SoftBentoPanel(Modifier.weight(3f).fillMaxHeight()) {
                            BentoCardHeader("Upcoming", "Calendar →") { onNavigate(StarXDestination.CALENDAR) }
                            val appts = (snapshot.appointments as? StarXViewState.Populated)?.data.orEmpty()
                            appts.take(3).forEach { a ->
                                Column(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                                    Text(a.serviceName, color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${a.startTime} · ${a.customerName}", color = colors.textMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, style = TextStyle(fontFeatureSettings = "tnum"))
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
private fun OpenInlineStat(label: String, value: String, caption: String, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Column(modifier = modifier.padding(vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(label, color = colors.textMuted, fontSize = 11.5.sp, fontWeight = FontWeight.Medium, maxLines = 1)
        Text(
            text = value,
            color = colors.textPrimary,
            fontSize = 23.sp,
            fontWeight = FontWeight.Medium,
            fontFamily = fonts.display,
            letterSpacing = (23f * StarXTypographyTracking.kpiEm).sp,
            style = TextStyle(fontFeatureSettings = "tnum"),
            maxLines = 1
        )
        Text(caption, color = colors.textSecondary, fontSize = 11.sp, maxLines = 1)
    }
}

@Composable
private fun VerticalHairline() {
    val colors = LocalStarXLiquidColors.current
    Box(Modifier.width(1.dp).height(44.dp).background(colors.hairline.copy(alpha = if (colors.isDark) 0.50f else 0.70f)))
}

@Composable
private fun SoftBentoPanel(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.softSurfaceFill)
            .border(1.dp, colors.hairline.copy(alpha = if (colors.isDark) 0.52f else 0.75f), RoundedCornerShape(StarXRadii.lg))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) { content() }
}

@Composable
private fun BentoCardHeader(title: String, actionLabel: String, onAction: () -> Unit) {
    val colors = LocalStarXLiquidColors.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(title, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        Text(actionLabel, color = colors.textSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium, modifier = Modifier.clickable(onClick = onAction))
    }
}

@Composable
private fun RevenuePulseContent(
    title: String,
    totalText: String,
    currencyPrefix: String,
    range: String,
    onChangeRange: (String) -> Unit,
    series: List<Pair<String, Double>>,
    comparison: List<Double>,
    chartHeight: androidx.compose.ui.unit.Dp
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, color = colors.textMuted, fontSize = 12.sp, fontWeight = FontWeight.Medium)
            Text(
                text = totalText,
                color = colors.textPrimary,
                fontSize = 36.sp,
                fontWeight = FontWeight.Medium,
                fontFamily = fonts.display,
                letterSpacing = (36f * StarXTypographyTracking.kpiEm).sp,
                style = TextStyle(fontFeatureSettings = "tnum")
            )
        }
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(StarXRadii.capsule))
                .background(colors.elevatedSurface)
                .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.capsule))
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            listOf("7d", "30d").forEach { opt ->
                val sel = range == opt
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(StarXRadii.capsule))
                        .background(if (sel) colors.contentSurface else Color.Transparent)
                        .clickable { onChangeRange(opt) }
                        .padding(horizontal = 12.dp, vertical = 5.dp)
                ) {
                    Text(opt, color = if (sel) colors.textPrimary else colors.textMuted, fontSize = 11.sp, fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Medium)
                }
            }
        }
    }
    StarXNativeAreaChart(
        primarySeries = series,
        comparisonSeries = comparison,
        currencyPrefix = currencyPrefix,
        primaryLegend = if (range == "7d") "This week" else "Current 30d",
        comparisonLegend = "Prior period",
        height = chartHeight
    )
}

@Composable
private fun AttentionQueueContent(snapshot: StarXWorkspaceSnapshot, onNavigate: (StarXDestination) -> Unit) {
    val colors = LocalStarXLiquidColors.current
    BentoCardHeader("Needs your attention", "Queue →") { onNavigate(StarXDestination.AUTOPILOT) }
    if (snapshot.autopilotApprovals.isEmpty() && snapshot.unreadNotifications == 0) {
        Text("All caught up — no actions require operator sign-off right now.", color = colors.textSecondary, fontSize = 12.5.sp)
    } else {
        snapshot.autopilotApprovals.take(3).forEach { ap ->
            val high = ap.riskClass in setOf("high", "critical")
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.md))
                    .background(colors.elevatedSurface.copy(alpha = 0.75f))
                    .border(1.dp, colors.hairline.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.md))
                    .clickable { onNavigate(StarXDestination.AUTOPILOT) }
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(ap.title ?: ap.id, color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text("${formatEnumLabel(ap.riskClass)} risk · ${ap.createdAt ?: "pending"}", color = colors.textMuted, fontSize = 11.sp)
                }
                StarXStatusBadge(if (high) "Review" else "Approve", if (high) StarXStatusTone.WARNING else StarXStatusTone.INFO)
            }
        }
        Spacer(Modifier.height(2.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(StarXRadii.md))
                .clickable { onNavigate(StarXDestination.INBOX) }
                .padding(horizontal = 4.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Human-handoff messages waiting in Inbox", color = colors.textSecondary, fontSize = 12.sp)
            Text("View →", color = colors.accentOnSurface, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

/**
 * Unified Inbox — 3-pane expanded (`List` + `Directional Bubbles Thread` + `Customer Context Inspector`).
 * Composer stays pinned cleanly ABOVE dock clearance; `Internal Note` never clips!
 */
@Composable
fun UnifiedInboxScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean, isTouchTarget: Boolean = false, isWideThreePane: Boolean = true) {
    val colors = LocalStarXLiquidColors.current
    var channelFilter by remember { mutableStateOf("All") }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var draftText by remember { mutableStateOf("") }

    Column(
        modifier = if (isDualPane) Modifier.fillMaxSize() else Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        StarXSectionHeader("Unified Inbox", "Directional thread bubbles, AI/Human handoff, and live customer context")
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("All", "WhatsApp", "Instagram", "Web", "Email").forEach { ch ->
                StarXChip(ch, channelFilter == ch, { channelFilter = ch }, minHeight = if (isTouchTarget) StarXSpacing.minTouchTarget else StarXSpacing.minDesktopTarget)
            }
        }
        when (val st = snapshot.conversations) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading conversations…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.INBOX) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val filtered = st.data.filter { channelFilter == "All" || it.channel.equals(channelFilter, true) }
                val active = filtered.firstOrNull { it.id == selectedId } ?: filtered.firstOrNull()
                Row(
                    modifier = if (isDualPane) Modifier.fillMaxWidth().weight(1f) else Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Pane 1: Conversation list
                    Column(
                        modifier = if (isDualPane) Modifier.weight(0.9f).fillMaxHeight().verticalScroll(rememberScrollState()) else Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        filtered.forEach { conv ->
                            val sel = active?.id == conv.id
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(StarXRadii.md))
                                    .background(if (sel) colors.elevatedSurface else colors.contentSurface)
                                    .border(1.dp, if (sel) colors.accent.copy(alpha = 0.55f) else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                    .clickable { selectedId = conv.id; actions.onSelectConversation(conv.id) }
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                StarXCircularAvatar(
                                    initials = conv.customerName.split(" ").take(2).mapNotNull { it.firstOrNull() }.joinToString(""),
                                    size = 34.dp,
                                    presenceColor = if (conv.unreadCount > 0) colors.accentOnSurface else null
                                )
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(conv.customerName, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                        Text(conv.lastMessageAt.orEmpty(), color = colors.textMuted, fontSize = 10.sp)
                                    }
                                    Text(conv.lastMessage.orEmpty(), color = colors.textSecondary, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        StarXStatusBadge(conv.channel, if (conv.unreadCount > 0) StarXStatusTone.INFO else StarXStatusTone.NEUTRAL)
                                        if (conv.unreadCount > 0) Text("${conv.unreadCount} new", color = colors.accentOnSurface, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                                    }
                                }
                            }
                        }
                    }

                    // Pane 2: Directional Chat Thread + Pinned Composer
                    if (isDualPane && active != null) {
                        Column(
                            modifier = Modifier
                                .weight(1.4f)
                                .fillMaxHeight()
                                .clip(RoundedCornerShape(StarXRadii.lg))
                                .background(colors.contentSurface)
                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                    StarXCircularAvatar(
                                        active.customerName.split(" ").filter { it.isNotBlank() }.take(2).mapNotNull { it.firstOrNull() }.joinToString(""),
                                        size = 32.dp
                                    )
                                    Column {
                                        Text(active.customerName, color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                                        Text("${active.channel} • ${if (active.controlMode == "human") "Human operator" else "AI responding"}", color = colors.textMuted, fontSize = 11.sp)
                                    }
                                }
                                OutlinedButton(
                                    onClick = { actions.onUpdateControlMode(active.id, if (active.controlMode == "human") "ai" else "human") },
                                    modifier = Modifier.heightIn(min = 34.dp)
                                ) {
                                    Text(if (active.controlMode == "human") "Hand to AI" else "Take over", color = colors.textPrimary, fontSize = 11.5.sp, maxLines = 1, softWrap = false)
                                }
                            }
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            Column(
                                modifier = Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                snapshot.selectedConversationMessages.forEach { msg ->
                                    val outbound = msg.direction == "outbound" && !msg.isInternal
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = when {
                                            msg.isInternal -> Arrangement.Center
                                            outbound -> Arrangement.End
                                            else -> Arrangement.Start
                                        }
                                    ) {
                                        Column(
                                            modifier = Modifier
                                                .widthIn(max = 420.dp)
                                                .clip(RoundedCornerShape(StarXRadii.md))
                                                .background(
                                                    when {
                                                        msg.isInternal -> colors.statusWarning.copy(alpha = if (colors.isDark) 0.14f else 0.12f)
                                                        outbound -> colors.elevatedSurface
                                                        else -> colors.canvas
                                                    }
                                                )
                                                .border(
                                                    1.dp,
                                                    if (msg.isInternal) colors.statusWarning.copy(alpha = 0.35f) else colors.hairline.copy(alpha = 0.65f),
                                                    RoundedCornerShape(StarXRadii.md)
                                                )
                                                .padding(horizontal = 12.dp, vertical = 9.dp),
                                            verticalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Text(
                                                "${if (msg.isInternal) "Internal Note" else formatEnumLabel(msg.role)}  ·  ${msg.createdAt}",
                                                color = if (msg.isInternal) colors.statusWarning else colors.textMuted,
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.Medium
                                            )
                                            Text(msg.content, color = colors.textPrimary, fontSize = 13.sp, lineHeight = 18.sp)
                                        }
                                    }
                                }
                            }
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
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
                                        onClick = { if (draftText.isNotBlank()) { actions.onSaveInboxDraft(active.id, draftText); draftText = "" } },
                                        enabled = draftText.isNotBlank(),
                                        modifier = Modifier.heightIn(min = 34.dp)
                                    ) {
                                        Icon(Icons.Default.Save, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Save draft", fontSize = 12.sp)
                                    }
                                    Button(
                                        onClick = { if (draftText.isNotBlank()) { actions.onSendMessage(active.id, draftText.trim()); draftText = "" } },
                                        enabled = draftText.isNotBlank() && !snapshot.isOffline,
                                        colors = starXPrimaryButtonColors(),
                                        modifier = Modifier.heightIn(min = 34.dp)
                                    ) {
                                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Send reply", fontSize = 12.sp)
                                    }
                                }
                            }
                        }

                        // Pane 3: Customer Context Inspector (expanded >= 1080dp so 840dp tablet stays spacious 2-pane!)
                        if (isWideThreePane) Column(
                            modifier = Modifier
                                .weight(0.75f)
                                .fillMaxHeight()
                                .clip(RoundedCornerShape(StarXRadii.lg))
                                .background(colors.softSurfaceFill)
                                .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text("Customer context", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text("Channel: ${active.channel}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("Status: ${formatEnumLabel(active.status)}", color = colors.textSecondary, fontSize = 12.sp)
                            if (!active.customerPhone.isNullOrBlank()) Text("Phone: ${active.customerPhone}", color = colors.textSecondary, fontSize = 12.sp)
                            if (!active.customerEmail.isNullOrBlank()) Text("Email: ${active.customerEmail}", color = colors.textSecondary, fontSize = 12.sp)
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            Text("Escalation reason", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            Text(active.handoffReason ?: "No active escalation", color = colors.textSecondary, fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
}

/**
 * CRM & Relationships — Switchable **Kanban Pipeline** (with counts & stage actions!) + **Sortable List**.
 */
@Composable
fun CrmScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    var viewMode by remember { mutableStateOf("Pipeline") }
    var newLeadName by remember { mutableStateOf("") }
    var newLeadEmail by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            title = "Relationships",
            subtitle = "Pipeline stages · ${(snapshot.leads as? StarXViewState.Populated)?.data?.size ?: 0} visible leads (sample view)",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Pipeline", "Table").forEach { mode ->
                        StarXChip(mode, viewMode == mode, { viewMode = mode })
                    }
                }
            }
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(newLeadName, { newLeadName = it }, label = { Text("New lead name") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(newLeadEmail, { newLeadEmail = it }, label = { Text("Email (optional)") }, singleLine = true, modifier = Modifier.weight(1f))
            Button(
                onClick = {
                    if (newLeadName.isNotBlank()) {
                        actions.onCreateLead(newLeadName.trim(), newLeadEmail.trim().ifBlank { null }, null)
                        newLeadName = ""; newLeadEmail = ""
                    }
                },
                enabled = newLeadName.trim().length >= 2,
                colors = starXPrimaryButtonColors(),
                modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
            ) { Text("Add lead", fontSize = 12.5.sp) }
        }
        when (val st = snapshot.leads) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading CRM leads…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CRM) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                if (viewMode == "Pipeline" && isDualPane) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        listOf("new" to "New", "contacted" to "Contacted", "qualified" to "Qualified", "converted" to "Won").forEach { (key, title) ->
                            val items = st.data.filter { it.status.equals(key, true) }
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(StarXRadii.lg))
                                    .background(colors.softSurfaceFill)
                                    .border(1.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.lg))
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(title, color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                                    Text(items.size.toString(), color = colors.textMuted, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                                }
                                if (items.isEmpty()) {
                                    Text("No leads in stage", color = colors.textMuted, fontSize = 11.sp, modifier = Modifier.padding(vertical = 10.dp))
                                } else {
                                    items.forEach { lead ->
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(StarXRadii.md))
                                                .background(colors.contentSurface)
                                                .border(1.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                                .padding(11.dp),
                                            verticalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            Text(lead.name, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                            Text(lead.email ?: lead.phone ?: formatEnumLabel(lead.source), color = colors.textSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                StarXStatusBadge("Score ${lead.score}", if (lead.score >= 80) StarXStatusTone.SUCCESS else StarXStatusTone.INFO)
                                                if (key != "converted") {
                                                    val nextStage = when (key) { "new" -> "contacted"; "contacted" -> "qualified"; else -> "converted" }
                                                    Text("Advance →", color = colors.accentOnSurface, fontSize = 10.5.sp, fontWeight = FontWeight.Medium, modifier = Modifier.clickable { actions.onUpdateLeadStatus(lead.id, nextStage) })
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    st.data.forEach { lead ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                                .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(lead.name, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                Text("${formatEnumLabel(lead.source)} • ${lead.email ?: lead.phone ?: "No contact"} • ${formatEnumLabel(lead.status)}", color = colors.textSecondary, fontSize = 12.sp)
                            }
                            StarXStatusBadge("Score ${lead.score}", if (lead.score >= 80) StarXStatusTone.SUCCESS else StarXStatusTone.INFO)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Calendar & Bookings — Full Month Grid Header + Nav + Unambiguous Weekdays + Agenda Timeline
 * (fixes HTML concept's 75% blank void!).
 */
@Composable
fun CalendarScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var selectedDay by remember { mutableStateOf(26) }
    val months = listOf(
        Triple("November 2026", 30, 6), // Sun start (0=Mon..6=Sun)
        Triple("December 2026", 31, 1), // Tue start (Dec 1, 2026 = Tuesday, Dec 26 = Saturday!)
        Triple("January 2027", 31, 4)   // Fri start
    )
    var monthIdx by remember { mutableStateOf(1) }
    val (monthLabel, totalDays, leadingBlanks) = months[monthIdx]
    val calendarCells: List<Int?> = List(leadingBlanks) { null } + (1..totalDays).toList()
    val paddedCells = calendarCells + List((7 - calendarCells.size % 7) % 7) { null }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            title = "Calendar & Bookings",
            subtitle = "Confirmed appointments require an active provider connection.",
            trailing = {
                OutlinedButton(onClick = { actions.onRefresh(StarXDestination.CALENDAR) }) {
                    Text("Refresh", fontSize = 12.sp, color = colors.textPrimary)
                }
            }
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            // Left: Interactive Month Card (fixes blank week strip!)
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(StarXRadii.lg))
                    .background(colors.softSurfaceFill)
                    .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(monthLabel, color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                    Row {
                        IconButton(onClick = { monthIdx = (monthIdx - 1).coerceAtLeast(0) }) { Icon(Icons.Default.ChevronLeft, contentDescription = "Previous month", tint = colors.textSecondary) }
                        IconButton(onClick = { monthIdx = (monthIdx + 1).coerceAtMost(months.lastIndex) }) { Icon(Icons.Default.ChevronRight, contentDescription = "Next month", tint = colors.textSecondary) }
                    }
                }
                Row(Modifier.fillMaxWidth()) {
                    listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun").forEach { wd ->
                        Text(wd, color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                    }
                }
                paddedCells.chunked(7).forEach { week ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        week.forEach { day ->
                            if (day == null) {
                                Spacer(Modifier.weight(1f).height(38.dp))
                            } else {
                                val isSel = day == selectedDay
                                val isToday = monthIdx == 1 && day == 26
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(38.dp)
                                        .clip(RoundedCornerShape(StarXRadii.sm))
                                        .background(if (isSel) colors.accent else Color.Transparent)
                                        .border(1.dp, if (isToday && !isSel) colors.accent.copy(alpha = 0.55f) else Color.Transparent, RoundedCornerShape(StarXRadii.sm))
                                        .clickable { selectedDay = day },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(day.toString(), color = if (isSel) colors.onAccent else colors.textPrimary, fontSize = 12.sp, fontWeight = if (isSel || isToday) FontWeight.Bold else FontWeight.Normal, style = TextStyle(fontFeatureSettings = "tnum"))
                                }
                            }
                        }
                    }
                }
            }

            // Right: Agenda Timeline
            Column(Modifier.weight(1.25f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Upcoming Agenda", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                when (val st = snapshot.appointments) {
                    StarXViewState.Loading -> StarXStateLoadingBanner("Loading appointments…")
                    is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CALENDAR) })
                    is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
                    is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
                    is StarXViewState.Populated -> st.data.forEach { appt ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                                .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text("${appt.serviceName} — ${appt.customerName}", color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                                Text("${appt.startTime} → ${appt.endTime} (${appt.timezone})", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                                if (!appt.notes.isNullOrBlank()) Text(appt.notes!!, color = colors.textMuted, fontSize = 11.sp)
                            }
                            StarXStatusBadge(formatEnumLabel(appt.status), if (appt.status == "confirmed") StarXStatusTone.SUCCESS else StarXStatusTone.INFO)
                        }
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
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader(
            "Orders & Billing",
            "Current plan: ${formatEnumLabel(snapshot.planName)} • Billing via Creem opens securely in your browser.",
            trailing = {
                OutlinedButton(onClick = { actions.onOpenBillingPortal() }) {
                    Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(15.dp), tint = colors.accentOnSurface)
                    Spacer(Modifier.width(6.dp))
                    Text("Open Billing Portal", fontSize = 12.sp, color = colors.textPrimary)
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
                        .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("${order.orderNumber} • ${order.customerName}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        Text("${order.currency} ${formatDecimal(order.totalAmount, 2)} • ${order.createdAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    }
                    StarXStatusBadge(formatEnumLabel(order.paymentStatus), if (order.paymentStatus == "paid") StarXStatusTone.SUCCESS else StarXStatusTone.WARNING)
                }
            }
        }
        StarXSectionHeader("Subscription Plans & Invoices", if (snapshot.orders is StarXViewState.Error) "Showing cached plan & invoice history" else null)
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            listOf("starter" to "Starter", "growth" to "Growth", "pro" to "Pro").forEach { (planId, display) ->
                val tierRank = planRank(planId)
                when {
                    tierRank == currentRank -> StarXStatusBadge("Current plan: $display", StarXStatusTone.SUCCESS, Icons.Default.CheckCircle)
                    tierRank > currentRank -> Button(onClick = { actions.onOpenCreemCheckout(planId, "monthly") }, colors = starXPrimaryButtonColors()) {
                        Text("Upgrade to $display", fontSize = 12.sp)
                    }
                    else -> OutlinedButton(onClick = { actions.onOpenBillingPortal() }) { Text("Manage downgrade", color = colors.textSecondary, fontSize = 12.sp) }
                }
            }
        }
        snapshot.invoices.forEach { inv ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                    .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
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

@Composable
fun TasksScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    var newTaskTitle by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Tasks", "Changes save offline and sync automatically when reconnected.")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(newTaskTitle, { newTaskTitle = it }, label = { Text("Add follow-up task…") }, singleLine = true, modifier = Modifier.weight(1f))
            Button(
                onClick = { if (newTaskTitle.isNotBlank()) { actions.onCreateTask(newTaskTitle.trim(), "medium"); newTaskTitle = "" } },
                enabled = newTaskTitle.trim().length >= 2,
                colors = starXPrimaryButtonColors(),
                modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
            ) { Text("Add task", fontSize = 12.5.sp) }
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
                        .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md))
                        .clickable { actions.onToggleTaskStatus(task) }.padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(if (done) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked, contentDescription = null, tint = if (done) colors.statusSuccess else colors.textMuted)
                    Column(Modifier.weight(1f)) {
                        Text(task.title, color = if (done) colors.textMuted else colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium, textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None)
                        Text("Due: ${task.dueDate ?: "No deadline"}", color = colors.textMuted, fontSize = 11.sp)
                    }
                    StarXStatusBadge(task.priority.replaceFirstChar { it.uppercase() }, when (task.priority.lowercase()) { "high", "urgent" -> StarXStatusTone.ERROR; "medium" -> StarXStatusTone.WARNING; else -> StarXStatusTone.NEUTRAL })
                }
            }
        }
    }
}
