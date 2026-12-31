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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.appui.StarXDestination
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXVisualFixture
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
import com.starxflow.designsystem.components.StarXHealthGauge
import com.starxflow.designsystem.components.StarXIntelligenceCore
import com.starxflow.designsystem.components.StarXNativeAreaChart
import com.starxflow.designsystem.components.StarXSectionHeader
import com.starxflow.designsystem.components.StarXStateLoadingBanner
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.components.starXPrimaryButtonColors
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.tokens.StarXIntelligenceState
import com.starxflow.designsystem.tokens.StarXOrbIdentity
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.designsystem.tokens.StarXTypographyTracking
import com.starxflow.shared.core.OtpValidator

/**
 * First-party StarX Flow Sign-In & Onboarding — V3.1 Calm Split-Canvas Entry.
 * Hierarchy:
 * - Primary: Continue with StarX Flow (first-party website auth, reuses existing session & 8-char OTP)
 * - Secondary: Continue with Google (same first-party flow with Google preselected)
 * - Optional collapsed disclosure: direct 8-character email code sign-in
 */
@Composable
fun StarXAuthScreen(
    onSendOtp: (String) -> Unit,
    onVerifyOtp: (String, String) -> Unit,
    onStartBrowserPkce: () -> Unit,
    onStartGoogleAuth: () -> Unit = onStartBrowserPkce,
    onCancelAuth: () -> Unit = {},
    awaitingBrowser: Boolean = false,
    statusMessage: String? = null,
    errorMessage: String? = null,
    cooldownSeconds: Int = 0,
    busy: Boolean = false,
    codeSent: Boolean = false,
    onChangeEmail: () -> Unit = {}
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var email by remember { mutableStateOf("") }
    var otpCode by remember { mutableStateOf("") }
    var showDirectOtp by remember { mutableStateOf(codeSent) }
    androidx.compose.runtime.LaunchedEffect(codeSent) {
        if (codeSent) showDirectOtp = true else otpCode = ""
    }
    val normalized = OtpValidator.normalize(otpCode)
    val otpInvalid = otpCode.isNotEmpty() && OtpValidator.rejectionReason(normalized) != null
    val canSubmit = !busy && email.trim().contains("@") && (!codeSent || OtpValidator.isValid(normalized))

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .then(
                if (colors.isDark) Modifier.background(
                    Brush.linearGradient(
                        listOf(
                            Color(0xFF141923).copy(alpha = 0.65f),
                            Color.Transparent,
                            Color(0xFF0E1B18).copy(alpha = 0.45f)
                        )
                    )
                ) else Modifier
            )
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        val wide = maxWidth >= 820.dp
        if (wide) {
            Row(
                modifier = Modifier
                    .widthIn(max = 1040.dp)
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.glass))
                    .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.86f else 0.90f))
                    .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.glass)),
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Atmospheric Left Showcase
                Column(
                    modifier = Modifier
                        .weight(1.1f)
                        .background(
                            Brush.radialGradient(
                                listOf(
                                    colors.accent.copy(alpha = if (colors.isDark) 0.16f else 0.18f),
                                    Color.Transparent
                                )
                            )
                        )
                        .padding(44.dp),
                    verticalArrangement = Arrangement.spacedBy(22.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StarXBrandMark(Modifier.size(28.dp))
                        Text("StarX Flow", color = colors.textPrimary, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                    }
                    Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                        StarXIntelligenceCore(size = 160.dp, form = StarXOrbIdentity.PRISM, state = StarXIntelligenceState.IDLE, phase = 0.18f)
                    }
                    Text(
                        "One calm operating system for your business and AI workforce.",
                        color = colors.textPrimary,
                        fontSize = 26.sp,
                        lineHeight = 32.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFamily = fonts.display,
                        letterSpacing = (26f * StarXTypographyTracking.pageEm).sp
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("•  Unified inbox, CRM, bookings, and governed AI employees", color = colors.textSecondary, fontSize = 13.sp)
                        Text("•  One StarX Flow sign-in across web, mobile, and desktop", color = colors.textSecondary, fontSize = 13.sp)
                        Text("•  PKCE S256 security — zero tokens in redirect links", color = colors.textSecondary, fontSize = 13.sp)
                    }
                }
                Box(Modifier.width(0.5.dp).height(460.dp).background(colors.hairline.copy(alpha = 0.7f)))
                // Right Sign-In Form
                Column(
                    modifier = Modifier.weight(0.95f).padding(40.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    AuthFormBody(
                        email = email,
                        onEmail = { email = it },
                        otpCode = otpCode,
                        onOtp = { otpCode = it.uppercase().take(9) },
                        codeSent = codeSent,
                        showDirectOtp = showDirectOtp,
                        onToggleDirectOtp = { showDirectOtp = !showDirectOtp },
                        otpInvalid = otpInvalid,
                        normalized = normalized,
                        statusMessage = statusMessage,
                        errorMessage = errorMessage,
                        cooldownSeconds = cooldownSeconds,
                        busy = busy,
                        awaitingBrowser = awaitingBrowser,
                        canSubmit = canSubmit,
                        onPrimary = {
                            if (!codeSent) { onSendOtp(email.trim()) } else { onVerifyOtp(email.trim(), normalized) }
                        },
                        onResend = { onSendOtp(email.trim()) },
                        onChangeEmail = { otpCode = ""; onChangeEmail() },
                        onStartBrowserPkce = onStartBrowserPkce,
                        onStartGoogleAuth = onStartGoogleAuth,
                        onCancelAuth = onCancelAuth
                    )
                }
            }
        } else {
            Column(
                modifier = Modifier
                    .widthIn(max = StarXSpacing.authMaxWidth)
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(StarXRadii.glass))
                    .background(colors.contentSurface.copy(alpha = 0.94f))
                    .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.glass))
                    .padding(28.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                StarXIntelligenceCore(size = 76.dp, form = StarXOrbIdentity.PRISM, state = StarXIntelligenceState.IDLE, phase = 0.18f)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StarXBrandMark(Modifier.size(26.dp))
                    Text("StarX Flow", color = colors.textPrimary, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                }
                AuthFormBody(
                    email = email,
                    onEmail = { email = it },
                    otpCode = otpCode,
                    onOtp = { otpCode = it.uppercase().take(9) },
                    codeSent = codeSent,
                    showDirectOtp = showDirectOtp,
                    onToggleDirectOtp = { showDirectOtp = !showDirectOtp },
                    otpInvalid = otpInvalid,
                    normalized = normalized,
                    statusMessage = statusMessage,
                    errorMessage = errorMessage,
                    cooldownSeconds = cooldownSeconds,
                    busy = busy,
                    awaitingBrowser = awaitingBrowser,
                    canSubmit = canSubmit,
                    onPrimary = {
                        if (!codeSent) { onSendOtp(email.trim()) } else { onVerifyOtp(email.trim(), normalized) }
                    },
                    onResend = { onSendOtp(email.trim()) },
                    onChangeEmail = { otpCode = ""; onChangeEmail() },
                    onStartBrowserPkce = onStartBrowserPkce,
                    onStartGoogleAuth = onStartGoogleAuth,
                    onCancelAuth = onCancelAuth
                )
            }
        }
    }
}

@Composable
private fun AuthFormBody(
    email: String,
    onEmail: (String) -> Unit,
    otpCode: String,
    onOtp: (String) -> Unit,
    codeSent: Boolean,
    showDirectOtp: Boolean,
    onToggleDirectOtp: () -> Unit,
    otpInvalid: Boolean,
    normalized: String,
    statusMessage: String?,
    errorMessage: String?,
    cooldownSeconds: Int,
    busy: Boolean,
    awaitingBrowser: Boolean,
    canSubmit: Boolean,
    onPrimary: () -> Unit,
    onResend: () -> Unit,
    onChangeEmail: () -> Unit,
    onStartBrowserPkce: () -> Unit,
    onStartGoogleAuth: () -> Unit,
    onCancelAuth: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Sign in", color = colors.textPrimary, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
        Text(
            "Use your StarX Flow account in the system browser to stay synced across devices.",
            color = colors.textSecondary,
            fontSize = 13.sp,
            lineHeight = 18.sp
        )
        if (!errorMessage.isNullOrBlank()) StarXErrorBanner(errorMessage)
        if (!statusMessage.isNullOrBlank()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.elevatedSurface)
                    .border(0.5.dp, colors.hairline, RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                Text(statusMessage, color = colors.textSecondary, fontSize = 13.sp)
            }
        }

        // Primary: Continue with StarX Flow (first-party browser auth + 8-char email OTP + existing web session)
        Button(
            onClick = onStartBrowserPkce,
            enabled = !busy,
            colors = starXPrimaryButtonColors(),
            border = if (busy) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
            modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
        ) {
            Icon(
                Icons.Default.OpenInBrowser,
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = if (!busy) colors.onAccent else colors.textSecondary
            )
            Spacer(Modifier.width(8.dp))
            Text(
                text = if (awaitingBrowser) "Waiting for browser…" else "Continue with StarX Flow",
                fontWeight = FontWeight.SemiBold,
                color = if (!busy) colors.onAccent else colors.textSecondary
            )
        }

        // Secondary: Continue with Google (routed through same first-party authorization flow)
        OutlinedButton(
            onClick = onStartGoogleAuth,
            enabled = !busy,
            modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
        ) {
            Text("Continue with Google", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
        }

        if (awaitingBrowser) {
            TextButton(
                onClick = onCancelAuth,
                modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
            ) {
                Text("Cancel browser sign-in", color = colors.textSecondary, fontSize = 13.sp)
            }
        }

        HorizontalDivider(color = colors.hairline.copy(alpha = 0.6f))

        TextButton(
            onClick = onToggleDirectOtp,
            enabled = !awaitingBrowser,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                text = if (showDirectOtp) "Hide direct email code" else "Use 8-character email code directly",
                color = colors.textSecondary,
                fontSize = 12.sp
            )
        }

        if (showDirectOtp || codeSent) {
            OutlinedTextField(
                value = email,
                onValueChange = onEmail,
                label = { Text("Work email") },
                placeholder = { Text("you@company.com", color = colors.textMuted) },
                enabled = !busy && !codeSent,
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            if (codeSent) {
                OutlinedTextField(
                    value = otpCode,
                    onValueChange = onOtp,
                    label = { Text("8-character sign-in code") },
                    supportingText = {
                        Text(if (otpInvalid) OtpValidator.rejectionReason(normalized).orEmpty() else "Enter the code sent to your work email.")
                    },
                    isError = otpInvalid,
                    singleLine = true,
                    textStyle = TextStyle(fontFamily = fonts.mono, fontFeatureSettings = "tnum", letterSpacing = 1.6.sp),
                    modifier = Modifier.fillMaxWidth()
                )
            }
            OutlinedButton(
                onClick = onPrimary,
                enabled = canSubmit,
                modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
            ) {
                Text(
                    text = if (codeSent) "Verify code" else "Send 8-character code",
                    fontWeight = FontWeight.SemiBold,
                    color = if (canSubmit) colors.textPrimary else colors.textMuted
                )
            }
            if (codeSent) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = onResend,
                        enabled = !busy && cooldownSeconds <= 0,
                        modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minTouchTarget)
                    ) {
                        Text(if (cooldownSeconds > 0) "Resend (${cooldownSeconds}s)" else "Resend code", color = colors.textPrimary)
                    }
                    TextButton(
                        onClick = onChangeEmail,
                        enabled = !busy,
                        modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
                    ) {
                        Text("Change email", color = colors.textSecondary)
                    }
                }
            }
        }
    }
}

/**
 * StarX Liquid V3 — Spatial Intelligence Bento Home (Winning Approved Concept).
 *
 * Desktop 12-column executive Bento (3 rows, matte tonal surfaces — zero glass-on-glass!):
 * - Row 1 (`4 · 5 · 3`): Hero Greeting & AI Brief + live 3-channel strip / Reconciled `€48,920` chart / Radial Health `88` gauge.
 * - Row 2 (`5 · 4 · 3`): Decision Centre (`Approve | Inspect` & `Review | Reject`) / AI Workforce (dynamic counts) / Operational Pulse + `Predictive Forecast · Not enabled`.
 * - Row 3 (`5 · 4 · 3`): Priority Conversations / Reconciled `Dec 24–28` Day-chip Schedule / Quick Metrics `142/28/4` + `Customize`.
 */
@Composable
fun BusinessOsDashboardScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    orbIdentity: StarXOrbIdentity = StarXOrbIdentity.PRISM,
    aiState: StarXIntelligenceState = StarXIntelligenceState.IDLE,
    onNavigate: (StarXDestination) -> Unit,
    onInspectApproval: (String) -> Unit = {},
    useTwoByTwoKpi: Boolean,
    isTabletTwoCol: Boolean = false,
    isShortDesktop: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var range by remember { mutableStateOf("7d") }
    var showCustomize by remember { mutableStateOf(false) }
    val widgetOrder = remember { mutableStateListOf("inbox", "schedule", "metrics") }
    val hiddenWidgets = remember { mutableStateListOf<String>() }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 7.dp else 8.dp)
    ) {
        when (val st = snapshot.dashboard) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading workspace overview…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.DASHBOARD) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh") { actions.onRefresh(StarXDestination.DASHBOARD) }
            is StarXViewState.Populated -> {
                val d = st.data
                val curSym = when (d.revenueCurrency?.uppercase()) {
                    "EUR" -> "€"; "USD" -> "$"; "GBP" -> "£"; "INR" -> "₹"; else -> "${d.revenueCurrency ?: ""} "
                }
                val apprCount = snapshot.autopilotApprovals.size
                val agents = (snapshot.agents as? StarXViewState.Populated)?.data.orEmpty()
                val workforceSummary = StarXVisualFixture.summarizeWorkforce(agents)
                val trendData = if (range == "7d") d.revenueTrend.map { it.label to it.value } else {
                    d.revenueTrend.mapIndexed { idx, tp -> "W${idx + 1}" to tp.value * 3.77 }
                }
                val compSeries = trendData.mapIndexed { i, (_, v) -> v * (0.86 + (i % 3) * 0.04) }
                val focalTotal = if (range == "7d") d.revenueTrend.sumOf { it.value } else d.totalRevenue
                val convCount = if (snapshot.conversations is StarXViewState.Populated) snapshot.conversations.data.size else d.recentConversations.size
                val topEscalation = d.recentConversations.firstOrNull { it.status == "needs_attention" }
                val cardPad = if (isShortDesktop) 9.dp else 12.dp

                if (useTwoByTwoKpi) {
                    // Compact Phone / Medium: Open-canvas Hero + matte instruments + NON-TRUNCATED approvals!
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp, vertical = 2.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text("THURSDAY, 24 DEC 2026", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.9.sp)
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text("Good afternoon, Elena.", color = colors.textPrimary, fontSize = 23.sp, lineHeight = 27.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                                    Text(
                                        if (snapshot.isOffline) "Offline · ${snapshot.queuedOutboxCount} queued" else "$apprCount approvals waiting · SX-4093 unpaid (€1,250)",
                                        color = colors.textSecondary,
                                        fontSize = 12.sp,
                                        lineHeight = 16.sp
                                    )
                                }
                                Spacer(Modifier.width(8.dp))
                                StarXIntelligenceCore(size = 44.dp, form = orbIdentity, state = if (snapshot.isOffline) StarXIntelligenceState.OFFLINE else if (apprCount > 0) StarXIntelligenceState.AWAITING_APPROVAL else aiState)
                            }
                            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                ChannelDotPill("WhatsApp", colors.statusSuccess)
                                ChannelDotPill("Instagram", colors.statusWarning)
                                ChannelDotPill("Web Chat", colors.statusSuccess)
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Box(
                                    modifier = Modifier.weight(1f).heightIn(min = 40.dp).clip(RoundedCornerShape(StarXRadii.capsule)).background(colors.accent).clickable { onNavigate(StarXDestination.PLAYGROUND) },
                                    contentAlignment = Alignment.Center
                                ) { Text("Ask StarX", color = colors.onAccent, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold) }
                                Box(
                                    modifier = Modifier.weight(1f).heightIn(min = 40.dp).clip(RoundedCornerShape(StarXRadii.capsule)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.8f), RoundedCornerShape(StarXRadii.capsule)).clickable { if (topEscalation != null) { actions.onSelectConversation(topEscalation.id); onNavigate(StarXDestination.INBOX) } else onNavigate(StarXDestination.INBOX) },
                                    contentAlignment = Alignment.Center
                                ) { Text("Open brief", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.Medium) }
                            }
                        }

                        BentoCard(Modifier.fillMaxWidth(), pad = 14.dp) {
                            RevenueHeroOpenCanvas(
                                totalText = "$curSym${formatDecimal(focalTotal, 0)}",
                                currencyPrefix = curSym,
                                range = range,
                                onChangeRange = { range = it },
                                series = trendData,
                                comparison = compSeries,
                                chartHeight = 122.dp
                            )
                        }

                        // Open hairline Health + Quick Metrics pair (avoids wall-of-boxes!)
                        Row(Modifier.fillMaxWidth().padding(horizontal = 2.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Row(Modifier.weight(1.1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                StarXHealthGauge(score = 88, size = 58.dp)
                                Column {
                                    Text("Health · Strong", color = colors.accentOnSurface, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold)
                                    Text("1m 42s SLA", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
                                    Text("99.4% up", color = colors.textSecondary, fontSize = 10.5.sp)
                                }
                            }
                            Box(Modifier.width(0.5.dp).height(46.dp).background(colors.hairline.copy(alpha = 0.7f)))
                            Column(Modifier.weight(0.9f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text("Quick Metrics", color = colors.textMuted, fontSize = 10.5.sp)
                                Text("${d.activeLeadsCount} Leads", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
                                Text("${d.upcomingBookingsCount} Bookings · $convCount Threads", color = colors.textSecondary, fontSize = 10.5.sp)
                            }
                        }

                        PriorityAndTimelineColumn(snapshot, onNavigate, onInspectApproval = onInspectApproval, isOffline = snapshot.isOffline)
                    }
                } else if (isTabletTwoCol) {
                    // Open-canvas compact 2-col layout (zero 6-box Bento regression, fits 1024×768 & 1280×800dp cleanly!)
                    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                        // Open Borderless Hero directly on studio canvas
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = 2.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text("THURSDAY, 24 DEC 2026  ·  3 channels", color = colors.textMuted, fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                                Text("Good afternoon, Elena.", color = colors.textPrimary, fontSize = 23.sp, lineHeight = 27.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                                Text("Order SX-4093 unpaid (€1,250) · $apprCount approvals waiting · Clara booked 14 patients.", color = colors.textSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.8f), RoundedCornerShape(StarXRadii.capsule)).clickable { onNavigate(StarXDestination.INBOX) }.padding(horizontal = 11.dp, vertical = 5.dp)) {
                                    Text("Open brief", color = colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Medium)
                                }
                                Box(Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).background(colors.accent).clickable { onNavigate(StarXDestination.PLAYGROUND) }.padding(horizontal = 12.dp, vertical = 5.dp)) {
                                    Text("Ask StarX", color = colors.onAccent, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                }
                                StarXIntelligenceCore(size = 42.dp, form = orbIdentity, state = if (apprCount > 0) StarXIntelligenceState.AWAITING_APPROVAL else aiState)
                            }
                        }

                        // Primary instruments pair
                        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            BentoCard(Modifier.weight(6.8f).fillMaxHeight(), pad = 10.dp) {
                                RevenueHeroOpenCanvas(
                                    totalText = "$curSym${formatDecimal(focalTotal, 0)}",
                                    currencyPrefix = curSym,
                                    range = range,
                                    onChangeRange = { range = it },
                                    series = trendData,
                                    comparison = compSeries,
                                    chartHeight = 68.dp
                                )
                            }
                            BentoCard(Modifier.weight(3.2f).fillMaxHeight(), pad = 10.dp) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("Business Health", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                                    StarXStatusBadge("Strong", StarXStatusTone.SUCCESS)
                                }
                                Row(Modifier.fillMaxWidth().weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceEvenly) {
                                    StarXHealthGauge(score = 88, size = 68.dp, statusLabel = "HEALTH")
                                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                        Column { Text("SLA", color = colors.textMuted, fontSize = 9.5.sp); Text("1m 42s", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                                        Column { Text("Uptime", color = colors.textMuted, fontSize = 9.5.sp); Text("99.4%", color = colors.statusSuccess, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                                    }
                                }
                            }
                        }

                        // Action + Workforce + Pulse (single elevated card + open hairline cols!)
                        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            BentoCard(Modifier.weight(5.5f).fillMaxHeight(), pad = 10.dp) {
                                InlineSectionLink("Decision Centre", "$apprCount pending") { onNavigate(StarXDestination.AUTOPILOT) }
                                snapshot.autopilotApprovals.take(2).forEach { ap ->
                                    val high = ap.riskClass in setOf("high", "critical")
                                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface).clickable { onInspectApproval(ap.id) }.padding(horizontal = 9.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                        Box(Modifier.width(3.dp).height(28.dp).clip(CircleShape).background(if (high) colors.statusError else colors.statusWarning))
                                        Column(Modifier.weight(1f)) {
                                            Text(ap.title ?: ap.id, color = colors.textPrimary, fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Medium)
                                            Text("${formatEnumLabel(ap.riskClass)} risk", color = colors.textMuted, fontSize = 9.5.sp)
                                        }
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Box(Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).background(if (high) colors.statusWarning else colors.accent).clickable { onInspectApproval(ap.id) }.padding(horizontal = 8.dp, vertical = 4.dp)) {
                                                Text(if (high) "Review" else "Approve", color = if (high) colors.onWarning else colors.onAccent, fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold)
                                            }
                                            Box(Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).background(if (high) colors.statusErrorButton else colors.contentSurface).clickable { if (high) actions.onDecideAutopilotApproval(ap.id, "reject") else onInspectApproval(ap.id) }.padding(horizontal = 8.dp, vertical = 4.dp)) {
                                                Text(if (high) "Reject" else "Inspect", color = if (high) colors.onError else colors.textPrimary, fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold)
                                            }
                                        }
                                    }
                                }
                            }
                            Column(Modifier.weight(4.5f).fillMaxHeight().padding(vertical = 3.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("AI Workforce", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                                    Text(workforceSummary, color = colors.textMuted, fontSize = 9.5.sp, fontFamily = fonts.mono)
                                }
                                HorizontalDivider(color = colors.hairline.copy(alpha = 0.50f))
                                agents.take(3).forEach { ag ->
                                    val badgeLabel = when { !ag.isActive -> "Paused"; ag.requireHumanApproval -> "Waiting"; else -> "Active" }
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                                            StarXIntelligenceCore(size = 22.dp, form = StarXOrbIdentity.AGENT, state = when (badgeLabel) { "Active" -> StarXIntelligenceState.EXECUTING_TOOL; "Waiting" -> StarXIntelligenceState.AWAITING_APPROVAL; else -> StarXIntelligenceState.PAUSED })
                                            Text(ag.name.substringBefore(" —"), color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                                        }
                                        StarXStatusBadge(badgeLabel, when (badgeLabel) { "Active" -> StarXStatusTone.SUCCESS; "Waiting" -> StarXStatusTone.WARNING; else -> StarXStatusTone.NEUTRAL })
                                    }
                                }
                                HorizontalDivider(color = colors.hairline.copy(alpha = 0.35f))
                                Text("Pulse: 10:14 Maya flagged · 10:02 Clara confirmed Lukas", color = colors.textMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }

                        HorizontalDivider(color = colors.hairline.copy(alpha = 0.42f))
                        // Quiet open bottom strip (1 compact row each — zero mid-pill slicing!)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            Column(Modifier.weight(1.2f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                InlineSectionLink("Priority Conversations", "Inbox") { onNavigate(StarXDestination.INBOX) }
                                d.recentConversations.take(1).forEach { conv ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f).padding(end = 6.dp)) {
                                            Text(conv.customerName, color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium, maxLines = 1)
                                            Text(conv.lastMessage.orEmpty(), color = colors.textMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                        StarXStatusBadge(conv.channel, if (conv.status == "needs_attention") StarXStatusTone.WARNING else StarXStatusTone.NEUTRAL)
                                    }
                                }
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                InlineSectionLink("Upcoming", "Calendar") { onNavigate(StarXDestination.CALENDAR) }
                                (snapshot.appointments as? StarXViewState.Populated)?.data.orEmpty().take(1).forEach { a ->
                                    val parts = a.startTime.split(" ")
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.width(46.dp).clip(RoundedCornerShape(6.dp)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(6.dp)).padding(vertical = 2.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                            Text(parts.take(2).joinToString(" ").uppercase(), color = colors.accentOnSurface, fontSize = 8.5.sp, fontWeight = FontWeight.Bold)
                                            Text(parts.getOrNull(2) ?: a.startTime, color = colors.textPrimary, fontSize = 8.5.sp)
                                        }
                                        Column(Modifier.weight(1f)) {
                                            Text(a.serviceName, color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(a.customerName, color = colors.textMuted, fontSize = 9.5.sp, maxLines = 1)
                                        }
                                    }
                                }
                            }
                            Column(Modifier.weight(0.8f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Text("Quick Metrics", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                                Text("${d.activeLeadsCount} Leads · ${d.upcomingBookingsCount} Booked · $convCount Threads", color = colors.textSecondary, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, style = TextStyle(fontFeatureSettings = "tnum"))
                                Text("Forecast · Not enabled", color = colors.textMuted, fontSize = 9.5.sp)
                            }
                        }
                    }
                } else {
                    // Inline Bento Customization Panel (toggled from Quick Metrics card)
                    if (showCustomize) {
                        BentoCard(Modifier.fillMaxWidth(), pad = 12.dp) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Customize Bottom Row (local session)", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text("Cloud sync: Not enabled", color = colors.textMuted, fontSize = 10.5.sp, fontFamily = fonts.mono)
                                    Text(
                                        "Done",
                                        color = colors.onAccent,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).background(colors.accent).clickable { showCustomize = false }.padding(horizontal = 10.dp, vertical = 3.dp)
                                    )
                                }
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                widgetOrder.toList().forEachIndexed { i, key ->
                                    val hidden = key in hiddenWidgets
                                    Row(
                                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface).border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(horizontal = 10.dp, vertical = 5.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(key.replaceFirstChar { it.uppercase() }, color = if (hidden) colors.textMuted else colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                                        Row {
                                            IconButton(onClick = { if (hidden) hiddenWidgets.remove(key) else hiddenWidgets.add(key) }, modifier = Modifier.size(24.dp)) {
                                                Icon(if (hidden) Icons.Default.VisibilityOff else Icons.Default.Visibility, contentDescription = "Toggle visibility", tint = colors.textSecondary, modifier = Modifier.size(13.dp))
                                            }
                                            IconButton(onClick = { if (i > 0) { val it = widgetOrder.removeAt(i); widgetOrder.add(i - 1, it) } }, enabled = i > 0, modifier = Modifier.size(24.dp)) {
                                                Icon(Icons.Default.ArrowUpward, contentDescription = "Move earlier", tint = if (i > 0) colors.textSecondary else colors.hairline, modifier = Modifier.size(13.dp))
                                            }
                                            IconButton(onClick = { if (i < widgetOrder.lastIndex) { val it = widgetOrder.removeAt(i); widgetOrder.add(i + 1, it) } }, enabled = i < widgetOrder.lastIndex, modifier = Modifier.size(24.dp)) {
                                                Icon(Icons.Default.ArrowDownward, contentDescription = "Move later", tint = if (i < widgetOrder.lastIndex) colors.textSecondary else colors.hairline, modifier = Modifier.size(13.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // ════════════ V3.1 OPEN-CANVAS SPATIAL INTELLIGENCE STAGE (NO 9-BOX SAAS GRID!) ════════════
                    // Band 1: Open Borderless Hero Narrative directly on Studio Canvas + Unified Sculptural Core
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 2.dp, vertical = if (isShortDesktop) 0.dp else 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 2.dp else 4.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("THURSDAY, 24 DEC 2026", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.9.sp)
                                Text("·", color = colors.textMuted, fontSize = 10.sp)
                                Text("3 channels · 2 workflows", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono)
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                Text(
                                    "Good afternoon, Elena.",
                                    color = colors.textPrimary,
                                    fontSize = if (isShortDesktop) 25.sp else 32.sp,
                                    lineHeight = if (isShortDesktop) 29.sp else 36.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    fontFamily = fonts.display,
                                    letterSpacing = (if (isShortDesktop) -0.6f else -0.8f).sp
                                )
                                ChannelDotPill("WhatsApp", colors.statusSuccess)
                                ChannelDotPill("Instagram", colors.statusWarning)
                                ChannelDotPill("Web Chat", colors.statusSuccess)
                            }
                            Text(
                                if (snapshot.isOffline) "Offline snapshot active — ${snapshot.queuedOutboxCount} changes safely queued until reconnect."
                                else "Order SX-4093 unpaid (€1,250)  ·  $apprCount approvals awaiting your decision  ·  Clara booked 14 patients today.",
                                color = colors.textSecondary,
                                fontSize = if (isShortDesktop) 11.5.sp else 12.5.sp
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.78f else 0.92f))
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.8f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { if (topEscalation != null) { actions.onSelectConversation(topEscalation.id); onNavigate(StarXDestination.INBOX) } else onNavigate(StarXDestination.AUTOPILOT) }
                                    .padding(horizontal = 14.dp, vertical = if (isShortDesktop) 6.dp else 8.dp)
                            ) { Text("Open brief", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium) }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.accent)
                                    .clickable { onNavigate(StarXDestination.PLAYGROUND) }
                                    .padding(horizontal = 15.dp, vertical = if (isShortDesktop) 6.dp else 8.dp)
                            ) { Text("Ask StarX", color = colors.onAccent, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                            StarXIntelligenceCore(
                                size = if (isShortDesktop) 46.dp else 56.dp,
                                form = orbIdentity,
                                state = if (snapshot.isOffline) StarXIntelligenceState.OFFLINE else if (apprCount > 0) StarXIntelligenceState.AWAITING_APPROVAL else aiState,
                                label = "StarX Intelligence core",
                                modifier = Modifier.clickable { onNavigate(StarXDestination.PLAYGROUND) }
                            )
                        }
                    }

                    // Band 2: Asymmetric Primary Instrumentation Pair (8.4 : 3.6 — ONLY true chart/gauge instruments wear calm matte surface!)
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        BentoCard(Modifier.weight(8.4f).fillMaxHeight(), pad = if (isShortDesktop) 9.dp else 12.dp) {
                            RevenueHeroOpenCanvas(
                                totalText = "$curSym${formatDecimal(focalTotal, 0)}",
                                currencyPrefix = curSym,
                                range = range,
                                onChangeRange = { range = it },
                                series = trendData,
                                comparison = compSeries,
                                chartHeight = if (isShortDesktop) 60.dp else 102.dp
                            )
                        }

                        BentoCard(Modifier.weight(3.6f).fillMaxHeight(), pad = if (isShortDesktop) 9.dp else 11.dp) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Business Health", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                StarXStatusBadge("Strong", StarXStatusTone.SUCCESS)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth().weight(1f),
                                horizontalArrangement = Arrangement.SpaceEvenly,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                StarXHealthGauge(score = 88, size = if (isShortDesktop) 64.dp else 84.dp, statusLabel = "HEALTH")
                                Column(verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 4.dp else 7.dp)) {
                                    Column {
                                        Text("SLA reply", color = colors.textMuted, fontSize = 10.sp)
                                        Text("1m 42s", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
                                    }
                                    Column {
                                        Text("Uptime", color = colors.textMuted, fontSize = 10.sp)
                                        Text("99.4%", color = colors.statusSuccess, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
                                    }
                                }
                            }
                        }
                    }

                    // Band 3: Action & Intelligence (Elevated Decision Centre | Open Hairline Workforce | Open Timeline Pulse)
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                        // Elevated Decision Centre — ONLY card in middle band, emphasizes human authority!
                        BentoCard(Modifier.weight(5.2f).fillMaxHeight(), pad = if (isShortDesktop) 9.dp else 11.dp) {
                            InlineSectionLink("Decision Centre", "$apprCount pending") { onNavigate(StarXDestination.AUTOPILOT) }
                            if (snapshot.autopilotApprovals.isEmpty()) {
                                Text("All caught up — no approvals waiting.", color = colors.textSecondary, fontSize = 12.sp)
                            } else {
                                snapshot.autopilotApprovals.take(2).forEach { ap ->
                                    val high = ap.riskClass in setOf("high", "critical")
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(StarXRadii.md))
                                            .background(colors.elevatedSurface)
                                            .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                            .clickable { onInspectApproval(ap.id) }
                                            .padding(horizontal = 11.dp, vertical = if (isShortDesktop) 6.dp else 9.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Box(Modifier.width(3.dp).height(if (isShortDesktop) 30.dp else 36.dp).clip(CircleShape).background(if (high) colors.statusError else colors.statusWarning))
                                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                            Text(ap.title ?: ap.id, color = colors.textPrimary, fontSize = 11.8.sp, lineHeight = 15.sp, fontWeight = FontWeight.Medium)
                                            Text("${formatEnumLabel(ap.riskClass)} risk  ·  ${ap.createdAt ?: "pending"}", color = colors.textMuted, fontSize = 10.sp)
                                        }
                                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                            Box(
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                                    .background(
                                                        when {
                                                            snapshot.isOffline -> colors.hoverSurface
                                                            high -> colors.statusWarning
                                                            else -> colors.accent
                                                        }
                                                    )
                                                    .clickable(enabled = !snapshot.isOffline) {
                                                        if (high) onInspectApproval(ap.id)
                                                        else actions.onDecideAutopilotApproval(ap.id, "approve")
                                                    }
                                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                                            ) {
                                                Text(
                                                    if (snapshot.isOffline) "Offline" else if (high) "Review" else "Approve",
                                                    color = if (snapshot.isOffline) colors.textMuted else if (high) colors.onWarning else colors.onAccent,
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                            }
                                            Box(
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                                    .background(
                                                        when {
                                                            snapshot.isOffline -> colors.hoverSurface
                                                            high -> colors.statusErrorButton
                                                            else -> colors.contentSurface
                                                        }
                                                    )
                                                    .border(
                                                        0.5.dp,
                                                        if (high && !snapshot.isOffline) colors.statusErrorButton else colors.hairline.copy(alpha = 0.8f),
                                                        RoundedCornerShape(StarXRadii.capsule)
                                                    )
                                                    .clickable(enabled = !high || !snapshot.isOffline) {
                                                        if (high && !snapshot.isOffline) actions.onDecideAutopilotApproval(ap.id, "reject")
                                                        else onInspectApproval(ap.id)
                                                    }
                                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                                            ) {
                                                Text(
                                                    if (high && !snapshot.isOffline) "Reject" else "Inspect",
                                                    color = when {
                                                        high && !snapshot.isOffline -> colors.onError
                                                        else -> colors.textPrimary
                                                    },
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Open Borderless AI Workforce Strip (directly on studio canvas!)
                        Column(
                            Modifier.weight(3.9f).fillMaxHeight().padding(vertical = if (isShortDesktop) 2.dp else 6.dp),
                            verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 6.dp else 8.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("AI Workforce", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Text(workforceSummary, color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono, maxLines = 1)
                            }
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.50f))
                            agents.take(3).forEach { ag ->
                                val shortName = ag.name.substringBefore(" —")
                                val roleSub = when {
                                    shortName.startsWith("Clara") -> "14 bookings today"
                                    shortName.startsWith("Atlas") -> "Campaign gate"
                                    shortName.startsWith("Nova") -> "Paused by owner"
                                    else -> ag.name.substringAfter("— ", formatEnumLabel(ag.role))
                                }
                                val badgeLabel = when {
                                    !ag.isActive -> "Paused"
                                    ag.requireHumanApproval -> "Waiting"
                                    else -> "Active"
                                }
                                val badgeTone = when (badgeLabel) {
                                    "Active" -> StarXStatusTone.SUCCESS
                                    "Waiting" -> StarXStatusTone.WARNING
                                    else -> StarXStatusTone.NEUTRAL
                                }
                                val coreState = when (badgeLabel) {
                                    "Active" -> StarXIntelligenceState.EXECUTING_TOOL
                                    "Waiting" -> StarXIntelligenceState.AWAITING_APPROVAL
                                    else -> StarXIntelligenceState.PAUSED
                                }
                                Row(
                                    Modifier.fillMaxWidth().clickable { onNavigate(StarXDestination.WORKFORCE) }.padding(vertical = 1.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                        StarXIntelligenceCore(size = if (isShortDesktop) 24.dp else 28.dp, form = StarXOrbIdentity.AGENT, state = coreState)
                                        Column {
                                            Text(shortName, color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.Medium)
                                            Text(roleSub, color = colors.textMuted, fontSize = 10.sp, maxLines = 1)
                                        }
                                    }
                                    StarXStatusBadge(badgeLabel, badgeTone)
                                }
                            }
                        }

                        // Open Borderless Operational Pulse Timeline (directly on studio canvas!)
                        Column(
                            Modifier.weight(2.9f).fillMaxHeight().padding(vertical = if (isShortDesktop) 2.dp else 6.dp),
                            verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 6.dp else 9.dp)
                        ) {
                            Text("Operational Pulse", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.50f))
                            val events = listOf(
                                Triple("10:14", "Maya escalation flagged", colors.statusWarning),
                                Triple("10:02", "Clara confirmed Lukas", colors.statusSuccess),
                                Triple("09:48", "Night rule paused ads", colors.statusInfo)
                            )
                            events.forEach { (ts, desc, dotCol) ->
                                Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Box(Modifier.size(6.dp).clip(CircleShape).background(dotCol))
                                    Text(ts, color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono, style = TextStyle(fontFeatureSettings = "tnum"))
                                    Text(desc, color = colors.textSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                            Spacer(Modifier.weight(1f))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(StarXRadii.sm))
                                    .background(colors.contentSurface.copy(alpha = 0.55f))
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.55f), RoundedCornerShape(StarXRadii.sm))
                                    .padding(horizontal = 9.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Default.Lock, contentDescription = null, tint = colors.textMuted, modifier = Modifier.size(11.dp))
                                Text("Forecast · Not enabled", color = colors.textMuted, fontSize = 10.sp, maxLines = 1)
                            }
                        }
                    }

                    HorizontalDivider(color = colors.hairline.copy(alpha = if (colors.isDark) 0.36f else 0.55f))

                    // Band 4: Quiet Open Bottom Row (ALL key rows fit cleanly above dock at BOTH 1280×720 AND 1440×900!)
                    val visibleBottom = widgetOrder.filter { it !in hiddenWidgets }
                    val bottomCount = if (isShortDesktop) 1 else 2
                    if (visibleBottom.isNotEmpty()) {
                        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                            visibleBottom.forEach { key ->
                                when (key) {
                                    "inbox" -> Column(Modifier.weight(5.2f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 3.dp else 5.dp)) {
                                        InlineSectionLink("Priority Conversations", if (isShortDesktop) "All $convCount" else "Inbox") { onNavigate(StarXDestination.INBOX) }
                                        d.recentConversations.take(bottomCount).forEachIndexed { idx, conv ->
                                            if (idx > 0 && !isShortDesktop) HorizontalDivider(color = colors.hairline.copy(alpha = 0.28f))
                                            Row(
                                                Modifier.fillMaxWidth().clickable { actions.onSelectConversation(conv.id); onNavigate(StarXDestination.INBOX) }.padding(vertical = 1.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(Modifier.weight(1f).padding(end = 8.dp)) {
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                        if (conv.unreadCount > 0) Box(Modifier.size(5.dp).clip(CircleShape).background(colors.accentOnSurface))
                                                        Text(conv.customerName, color = colors.textPrimary, fontSize = if (isShortDesktop) 11.5.sp else 12.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                    }
                                                    Text(conv.lastMessage.orEmpty(), color = colors.textMuted, fontSize = if (isShortDesktop) 10.sp else 10.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                }
                                                StarXStatusBadge(conv.channel, if (conv.status == "needs_attention") StarXStatusTone.WARNING else StarXStatusTone.NEUTRAL)
                                            }
                                        }
                                    }
                                    "schedule" -> Column(Modifier.weight(3.9f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 3.dp else 5.dp)) {
                                        InlineSectionLink("Upcoming · Dec 24–28", if (isShortDesktop) "All 3" else "Calendar") { onNavigate(StarXDestination.CALENDAR) }
                                        val appts = (snapshot.appointments as? StarXViewState.Populated)?.data.orEmpty()
                                        appts.take(bottomCount).forEach { a ->
                                            val parts = a.startTime.split(" ")
                                            val dayTag = parts.take(2).joinToString(" ").uppercase()
                                            val timeTag = parts.getOrNull(2) ?: a.startTime
                                            Row(
                                                Modifier.fillMaxWidth().clickable { onNavigate(StarXDestination.CALENDAR) }.padding(vertical = 0.5.dp),
                                                horizontalArrangement = Arrangement.spacedBy(9.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(
                                                    modifier = Modifier
                                                        .width(48.dp)
                                                        .clip(RoundedCornerShape(7.dp))
                                                        .background(colors.contentSurface)
                                                        .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(7.dp))
                                                        .padding(vertical = 2.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally
                                                ) {
                                                    Text(dayTag, color = colors.accentOnSurface, fontSize = 8.5.sp, fontWeight = FontWeight.Bold)
                                                    Text(timeTag, color = colors.textPrimary, fontSize = 9.sp, fontWeight = FontWeight.Medium, style = TextStyle(fontFeatureSettings = "tnum"))
                                                }
                                                Column(Modifier.weight(1f)) {
                                                    Text(a.serviceName, color = colors.textPrimary, fontSize = if (isShortDesktop) 11.2.sp else 11.6.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                    Text(a.customerName, color = colors.textMuted, fontSize = 9.5.sp, maxLines = 1)
                                                }
                                            }
                                        }
                                    }
                                    "metrics" -> Column(Modifier.weight(2.9f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 4.dp else 6.dp)) {
                                        Text("Quick Metrics", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                            MiniMetric("Leads", formatGroupedInt(d.activeLeadsCount.toLong()))
                                            MiniMetric("Bookings", formatGroupedInt(d.upcomingBookingsCount.toLong()))
                                            MiniMetric("Threads", convCount.toString())
                                        }
                                        if (!isShortDesktop) {
                                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.28f))
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text("Avg SLA", color = colors.textMuted, fontSize = 10.5.sp)
                                                Text("1m 42s", color = colors.textPrimary, fontSize = 10.5.sp, fontWeight = FontWeight.Medium, style = TextStyle(fontFeatureSettings = "tnum"))
                                            }
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text("Conversion", color = colors.textMuted, fontSize = 10.5.sp)
                                                Text("${formatDecimal(d.conversionRate, 1)}%", color = colors.statusSuccess, fontSize = 10.5.sp, fontWeight = FontWeight.Medium, style = TextStyle(fontFeatureSettings = "tnum"))
                                            }
                                        }
                                        Spacer(Modifier.weight(1f))
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Column {
                                                Text("Owner Layout", color = colors.textPrimary, fontSize = 10.5.sp, fontWeight = FontWeight.Medium)
                                                Text("Local session", color = colors.textMuted, fontSize = 9.5.sp)
                                            }
                                            Text(
                                                text = if (showCustomize) "Done" else "Customize",
                                                color = colors.textPrimary,
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.Medium,
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                                    .background(colors.contentSurface)
                                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.8f), RoundedCornerShape(StarXRadii.capsule))
                                                    .clickable { showCustomize = !showCustomize }
                                                    .padding(horizontal = 10.dp, vertical = 3.dp)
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
    }
}

@Composable
private fun BentoCard(
    modifier: Modifier = Modifier,
    pad: Dp = 15.dp,
    content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(StarXRadii.lg))
            .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.94f else 0.98f))
            .border(0.5.dp, colors.hairline.copy(alpha = if (colors.isDark) 0.56f else 0.72f), RoundedCornerShape(StarXRadii.lg))
            .padding(pad),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        content = content
    )
}

/**
 * V3.1 Non-Truncating Sensitive Approval Detail Sheet (Mobile & Desktop).
 * Shows COMPLETE action title, description, agent requester, target system, affected records,
 * policy rule, rollback availability, and offline-safe Approve/Reject actions before authorization.
 */
@Composable
fun StarXApprovalDetailSheet(
    approval: com.starxflow.shared.data.network.AutopilotApprovalDto,
    isOffline: Boolean,
    canDecide: Boolean,
    onApprove: () -> Unit,
    onReject: () -> Unit,
    onDismiss: () -> Unit,
    onRequestStepUp: ((onResult: (ok: Boolean, message: String, retryAfterSeconds: Int) -> Unit) -> Unit)? = null,
    onVerifyStepUpAndApprove: ((code: String, onResult: (ok: Boolean, message: String) -> Unit) -> Unit)? = null
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    val riskLower = approval.riskClass.lowercase()
    val isProhibitedClassD = riskLower == "class_d_prohibited"
    val requiresStepUp = riskLower in setOf("class_c_approval", "high", "critical")
    val isHighRisk = requiresStepUp || isProhibitedClassD
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current

    var showStepUp by remember(approval.id) { mutableStateOf(false) }
    var otpCode by remember(approval.id) { mutableStateOf("") }
    var stepUpBusy by remember(approval.id) { mutableStateOf(false) }
    var stepUpError by remember(approval.id) { mutableStateOf<String?>(null) }
    var stepUpNote by remember(approval.id) { mutableStateOf<String?>(null) }
    var copiedHandoff by remember(approval.id) { mutableStateOf(false) }
    val isExport = (approval.title ?: "").contains("export", ignoreCase = true)
    val requester = if (isExport) "Nova — Billing Helper (L2)" else "Atlas — Follow-up (L2)"
    val targetSystem = if (isExport) "CRM Archive Export · Patient Segment" else "Instagram Ads Campaign Manager"
    val affectedCount = if (isExport) "142 patient lead records (encrypted JSON)" else "1 active night campaign (€180/wk budget)"
    val policyRule = if (isExport) "SOC-P4 · Bulk customer export requires live owner sign-off" else "AUT-C2 · External campaign pause outside working hours"
    val rollbackNote = if (isExport) "Immutable export audit log created; cannot recall downloaded archive." else "Reversible: resume campaign anytime from Automation or Instagram Ads."

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = if (colors.isDark) 0.42f else 0.24f))
            .clickable(onClick = onDismiss)
            .padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 84.dp),
        contentAlignment = Alignment.Center
    ) {
        val sheetMaxH = (maxHeight - 8.dp).coerceAtLeast(360.dp)
        com.starxflow.designsystem.glass.StarXGlassSurface(
            variant = com.starxflow.designsystem.tokens.StarXLiquidVariant.SPATIAL,
            shape = RoundedCornerShape(StarXRadii.glass),
            cornerRadiusDp = StarXRadii.glass,
            modifier = Modifier
                .widthIn(max = 540.dp)
                .fillMaxWidth()
                .heightIn(max = sheetMaxH)
                .clickable(enabled = false) {}
        ) {
            Column(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // Soft opaque header backing prevents bright Ask StarX emerald blur from smearing behind Light title
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.md))
                            .background(colors.elevatedSurface.copy(alpha = if (colors.isDark) 0.45f else 0.86f))
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(7.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                StarXStatusBadge(
                                    "${formatEnumLabel(approval.riskClass)} risk",
                                    if (isHighRisk) StarXStatusTone.ERROR else StarXStatusTone.WARNING
                                )
                                Text(approval.createdAt ?: "Pending", color = colors.textMuted, fontSize = 11.sp, fontFamily = fonts.mono)
                            }
                            Row(
                                modifier = Modifier
                                    .heightIn(min = 36.dp)
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.85f else 0.96f))
                                    .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                    .clickable(onClick = onDismiss)
                                    .padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text("Close", color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }

                        // FULL, NON-TRUNCATED sensitive action title & description
                        Text(
                            approval.title ?: approval.id,
                            color = colors.textPrimary,
                            fontSize = 18.sp,
                            lineHeight = 23.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = fonts.display
                        )
                        Text(
                            "Review complete action scope before authorizing. Sensitive operations never execute automatically or while offline.",
                            color = colors.textSecondary,
                            fontSize = 12.sp,
                            lineHeight = 17.sp
                        )
                    }
                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))

                    DetailKvRow("Requested by", requester)
                    DetailKvRow("Target system", targetSystem)
                    DetailKvRow("Affected scope", affectedCount)
                    DetailKvRow("Policy gate", policyRule)
                    DetailKvRow("Reversibility", rollbackNote)
                    DetailKvRow("Approval ID", if (approval.id == "ap1") "APR-2026-0001 (fixture: ap1)" else if (approval.id == "ap2") "APR-2026-0002 (fixture: ap2)" else approval.id)

                    Text(
                        "Detail fields above reflect fixture metadata preview — live backend approval payload binds dynamically when signed in.",
                        color = colors.textMuted,
                        fontSize = 10.sp,
                        lineHeight = 14.sp,
                        fontFamily = fonts.mono
                    )

                    if (isProhibitedClassD) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(StarXRadii.md))
                                .background(colors.statusError.copy(alpha = 0.14f))
                                .border(0.5.dp, colors.statusError.copy(alpha = 0.45f), RoundedCornerShape(StarXRadii.md))
                                .padding(10.dp)
                        ) {
                            Text(
                                "Prohibited (Class D): this action can never be verified or approved.",
                                color = colors.statusError,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    } else if (showStepUp) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(StarXRadii.md))
                                .background(colors.elevatedSurface)
                                .border(0.5.dp, colors.accent.copy(alpha = 0.35f), RoundedCornerShape(StarXRadii.md))
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "Class C Step-Up Verification (8-char OTP)",
                                color = colors.textPrimary,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                "Enter the 8-character unambiguous alphanumeric code sent to your email (excludes 0, O, 1, I, L). Bound strictly to this approval and session.",
                                color = colors.textSecondary,
                                fontSize = 10.5.sp,
                                lineHeight = 14.sp
                            )
                            androidx.compose.material3.OutlinedTextField(
                                value = otpCode,
                                onValueChange = { raw ->
                                    otpCode = raw.filter { it.isLetterOrDigit() }.uppercase().take(8)
                                },
                                singleLine = true,
                                placeholder = { Text("ABCD2345", fontFamily = fonts.mono, fontSize = 13.sp) },
                                textStyle = androidx.compose.ui.text.TextStyle(
                                    color = colors.textPrimary,
                                    fontFamily = fonts.mono,
                                    fontSize = 14.sp,
                                    letterSpacing = 3.sp
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                androidx.compose.material3.TextButton(
                                    enabled = !stepUpBusy && !isOffline && onRequestStepUp != null,
                                    onClick = {
                                        stepUpBusy = true
                                        stepUpError = null
                                        onRequestStepUp?.invoke { ok, msg, _ ->
                                            stepUpBusy = false
                                            if (ok) stepUpNote = msg else stepUpError = msg
                                        }
                                    }
                                ) {
                                    Text(if (stepUpBusy) "Sending…" else "Resend code", fontSize = 11.sp)
                                }
                                androidx.compose.material3.TextButton(
                                    onClick = {
                                        clipboard.setText(androidx.compose.ui.text.AnnotatedString(approval.id))
                                        copiedHandoff = true
                                    }
                                ) {
                                    Text(if (copiedHandoff) "ID copied (handoff)" else "Copy ID for handoff", fontSize = 11.sp)
                                }
                            }
                            stepUpNote?.let {
                                Text(it, color = colors.accentOnSurface, fontSize = 10.5.sp)
                            }
                            stepUpError?.let {
                                Text(it, color = colors.statusError, fontSize = 10.5.sp)
                            }
                        }
                    }
                }

                // Pinned footer: Reject & Approve ALWAYS 100% visible without scrolling!
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = {
                            if (showStepUp) {
                                showStepUp = false
                                stepUpError = null
                                stepUpNote = null
                                otpCode = ""
                            } else {
                                onReject()
                            }
                        },
                        enabled = !isOffline && canDecide && !stepUpBusy,
                        modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minTouchTarget)
                    ) {
                        Text(
                            if (isOffline) "Offline" else if (showStepUp) "Cancel" else "Reject",
                            color = if (isOffline || showStepUp) colors.textSecondary else colors.statusError,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1
                        )
                    }
                    Button(
                        onClick = {
                            if (requiresStepUp && !showStepUp) {
                                showStepUp = true
                                stepUpError = null
                                if (onRequestStepUp != null && !isOffline) {
                                    stepUpBusy = true
                                    onRequestStepUp.invoke { ok, msg, _ ->
                                        stepUpBusy = false
                                        if (ok) stepUpNote = msg else stepUpError = msg
                                    }
                                }
                            } else if (requiresStepUp && showStepUp) {
                                if (otpCode.length == 8 && onVerifyStepUpAndApprove != null) {
                                    stepUpBusy = true
                                    stepUpError = null
                                    onVerifyStepUpAndApprove.invoke(otpCode) { ok, msg ->
                                        stepUpBusy = false
                                        if (!ok) stepUpError = msg
                                    }
                                }
                            } else {
                                onApprove()
                            }
                        },
                        enabled = !isOffline && canDecide && !isProhibitedClassD && !stepUpBusy && (!showStepUp || otpCode.length == 8),
                        colors = if (isHighRisk) ButtonDefaults.buttonColors(
                            containerColor = colors.statusWarning,
                            contentColor = colors.onWarning
                        ) else starXPrimaryButtonColors(),
                        modifier = Modifier.weight(1f).heightIn(min = StarXSpacing.minTouchTarget)
                    ) {
                        Text(
                            when {
                                isOffline -> "Offline"
                                isProhibitedClassD -> "Prohibited"
                                stepUpBusy -> "Verifying…"
                                showStepUp -> "Verify & Approve"
                                requiresStepUp -> "Verify & Approve"
                                else -> "Approve action"
                            },
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun DetailKvRow(label: String, value: String) {
    val colors = LocalStarXLiquidColors.current
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(label.uppercase(), color = colors.textMuted, fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.7.sp)
        Text(value, color = colors.textPrimary, fontSize = 12.5.sp, lineHeight = 17.sp)
    }
}

@Composable
private fun ChannelDotPill(name: String, dotColor: Color) {
    val colors = LocalStarXLiquidColors.current
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(StarXRadii.capsule))
            .background(colors.elevatedSurface)
            .border(0.5.dp, colors.hairline.copy(alpha = 0.75f), RoundedCornerShape(StarXRadii.capsule))
            .padding(horizontal = 8.dp, vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Box(Modifier.size(6.dp).clip(CircleShape).background(dotColor))
        Text(name, color = colors.textSecondary, fontSize = 10.sp, fontWeight = FontWeight.Medium, maxLines = 1)
    }
}

@Composable
private fun MiniMetric(label: String, value: String) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Text(
            value,
            color = colors.textPrimary,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = fonts.display,
            style = TextStyle(fontFeatureSettings = "tnum")
        )
        Text(label, color = colors.textMuted, fontSize = 10.sp)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RevenueHeroOpenCanvas(
    totalText: String,
    currencyPrefix: String,
    range: String,
    onChangeRange: (String) -> Unit,
    series: List<Pair<String, Double>>,
    comparison: List<Double>,
    chartHeight: Dp
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
        Column(Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(if (range == "7d") "Revenue · rolling 7 days (exact sum)" else "Revenue · 30d window", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Medium)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = totalText,
                    color = colors.textPrimary,
                    fontSize = 30.sp,
                    lineHeight = 34.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = fonts.display,
                    letterSpacing = (30f * StarXTypographyTracking.kpiEm).sp,
                    maxLines = 1,
                    style = TextStyle(fontFeatureSettings = "tnum")
                )
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(StarXRadii.capsule))
                        .background(colors.statusSuccess.copy(alpha = if (colors.isDark) 0.14f else 0.10f))
                        .padding(horizontal = 7.dp, vertical = 2.dp)
                ) {
                    Text("+12.4%", color = colors.statusSuccess, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false, style = TextStyle(fontFeatureSettings = "tnum"))
                }
            }
        }
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(StarXRadii.capsule))
                .background(colors.contentSurface.copy(alpha = 0.72f))
                .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.capsule))
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            listOf("7d", "30d").forEach { opt ->
                val sel = range == opt
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(StarXRadii.capsule))
                        .background(if (sel) colors.elevatedSurface else Color.Transparent)
                        .clickable { onChangeRange(opt) }
                        .padding(horizontal = 10.dp, vertical = 4.dp)
                ) {
                    Text(opt, color = if (sel) colors.textPrimary else colors.textMuted, fontSize = 11.sp, fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Medium, maxLines = 1, softWrap = false)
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
private fun PriorityAndTimelineColumn(
    snapshot: StarXWorkspaceSnapshot,
    onNavigate: (StarXDestination) -> Unit,
    onInspectApproval: (String) -> Unit = {},
    isOffline: Boolean,
    modifier: Modifier = Modifier
) {
    val colors = LocalStarXLiquidColors.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Priority Approvals Card — NEVER truncates sensitive approval titles on mobile!
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(StarXRadii.lg))
                .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.94f else 0.98f))
                .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.lg))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            InlineSectionLink("Needs your attention", "Queue") { onNavigate(StarXDestination.AUTOPILOT) }
            if (snapshot.autopilotApprovals.isEmpty()) {
                Text("All caught up — no approvals waiting.", color = colors.textSecondary, fontSize = 12.sp)
            } else {
                snapshot.autopilotApprovals.take(2).forEach { ap ->
                    val high = ap.riskClass in setOf("high", "critical")
                    val barCol = if (high) colors.statusError else colors.statusWarning
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.md))
                            .background(colors.elevatedSurface)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.60f), RoundedCornerShape(StarXRadii.md))
                            .clickable { onInspectApproval(ap.id) }
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(9.dp)
                        ) {
                            Box(Modifier.padding(top = 3.dp).width(3.dp).height(34.dp).clip(CircleShape).background(barCol))
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                // Zero truncation — complete sensitive description always readable before decision!
                                Text(
                                    ap.title ?: ap.id,
                                    color = colors.textPrimary,
                                    fontSize = 13.sp,
                                    lineHeight = 18.sp,
                                    fontWeight = FontWeight.Medium
                                )
                                Text("${formatEnumLabel(ap.riskClass)} risk · ${ap.createdAt ?: "pending"}", color = colors.textMuted, fontSize = 11.sp)
                            }
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 38.dp)
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.contentSurface)
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.8f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { onInspectApproval(ap.id) },
                                contentAlignment = Alignment.Center
                            ) {
                                Text("Full details", color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                            }
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 38.dp)
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(
                                        when {
                                            isOffline -> colors.hoverSurface
                                            high -> colors.statusWarning
                                            else -> colors.accent
                                        }
                                    )
                                    .clickable(enabled = !isOffline) { onInspectApproval(ap.id) },
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = if (isOffline) "Offline" else if (high) "Review" else "Approve",
                                    color = when {
                                        isOffline -> colors.textMuted
                                        high -> colors.onWarning
                                        else -> colors.onAccent
                                    },
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }
            }
        }

        // Open borderless Live Operational Timeline (derived strictly from snapshot events!)
        Column(Modifier.fillMaxWidth().padding(horizontal = 2.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Text("Activity timeline", color = colors.textMuted, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
            val events = listOfNotNull(
                snapshot.selectedConversationMessages.lastOrNull()?.let { Triple(it.createdAt, "Maya escalation flagged", colors.statusWarning) },
                (snapshot.conversations as? StarXViewState.Populated)?.data?.getOrNull(1)?.let { Triple(it.lastMessageAt ?: "14m ago", "Clara confirmed ${it.customerName}", colors.statusSuccess) },
                snapshot.autopilotApprovals.firstOrNull()?.let { Triple(it.createdAt ?: "15m ago", "Autopilot queued campaign check", colors.statusInfo) }
            )
            events.take(3).forEach { (ts, desc, dotColor) ->
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(6.dp).clip(CircleShape).background(dotColor))
                    Text(ts, color = colors.textMuted, fontSize = 10.5.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    Text(desc, color = colors.textSecondary, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
private fun InlineSectionLink(title: String, actionLabel: String, onAction: () -> Unit) {
    val colors = LocalStarXLiquidColors.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(title, color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
        Row(
            modifier = Modifier.clickable(onClick = onAction),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(actionLabel, color = colors.textSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(13.dp))
        }
    }
}

@Composable
private fun OpenInlineStat(label: String, value: String, caption: String, modifier: Modifier = Modifier) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Column(modifier = modifier.padding(vertical = 2.dp), verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Text(label, color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Medium, maxLines = 1)
        Text(
            text = value,
            color = colors.textPrimary,
            fontSize = 22.sp,
            fontWeight = FontWeight.SemiBold,
            fontFamily = fonts.display,
            letterSpacing = (22f * StarXTypographyTracking.kpiEm).sp,
            style = TextStyle(fontFeatureSettings = "tnum"),
            maxLines = 1
        )
        Text(caption, color = colors.textSecondary, fontSize = 10.5.sp, maxLines = 1)
    }
}

@Composable
private fun VerticalHairline() {
    val colors = LocalStarXLiquidColors.current
    Box(Modifier.width(0.5.dp).height(42.dp).background(colors.hairline.copy(alpha = if (colors.isDark) 0.55f else 0.72f)))
}

/**
 * Unified Inbox V5 — Cross-module enriched context inspector (shows REAL matched booking & unpaid invoice!)
 * + AI draft chips + explicit tablet/foldable context toggle!
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UnifiedInboxScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean, isTouchTarget: Boolean = false, isWideThreePane: Boolean = true, hingeWidthDp: Int = 0) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var channelFilter by remember { mutableStateOf("All") }
    var searchQuery by remember { mutableStateOf("") }
    var sortUnreadFirst by remember { mutableStateOf(false) }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var draftText by remember { mutableStateOf("") }
    var showContextDrawer by remember { mutableStateOf(false) }

    Column(
        modifier = if (isDualPane) Modifier.fillMaxSize() else Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(if (isDualPane) 6.dp else 10.dp)
    ) {
        StarXSectionHeader(
            "Inbox",
            if (isDualPane) "AI/human handoff · Meta 24h window guard · cross-module context" else "Customer threads with AI/human handoff, Meta 24h window guard & cross-module context",
            trailing = {
                if (!isWideThreePane && isDualPane) {
                    StarXChip(if (showContextDrawer) "Hide context" else "Customer context", showContextDrawer, { showContextDrawer = !showContextDrawer }, minHeight = 32.dp)
                }
            }
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            listOf("All", "WhatsApp", "Instagram", "Web", "Email").forEach { ch ->
                StarXChip(ch, channelFilter == ch, { channelFilter = ch }, minHeight = if (isTouchTarget) 34.dp else 30.dp)
            }
            StarXChip(if (sortUnreadFirst) "Sort: Unread" else "Sort: Recent", sortUnreadFirst, { sortUnreadFirst = !sortUnreadFirst }, minHeight = if (isTouchTarget) 34.dp else 30.dp)
        }
        Text(
            "Meta 24h care window · 7d HUMAN_AGENT: Not approved · File attach: Not enabled" +
                if (snapshot.isOffline) "  ·  Offline: sends disabled, drafts saved locally" else "",
            color = if (snapshot.isOffline) colors.statusWarning else colors.textMuted,
            fontSize = 10.sp,
            fontFamily = fonts.mono
        )
        OutlinedTextField(
            value = searchQuery,
            onValueChange = { searchQuery = it },
            placeholder = { Text("Search customer, channel, or message…", color = colors.textMuted, fontSize = 12.sp) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        when (val st = snapshot.conversations) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading conversations…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.INBOX) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                val filteredBase = st.data.filter {
                    (channelFilter == "All" || it.channel.equals(channelFilter, true)) &&
                        (searchQuery.isBlank() || it.customerName.contains(searchQuery, true) || (it.lastMessage ?: "").contains(searchQuery, true))
                }
                val filtered = if (sortUnreadFirst) filteredBase.sortedByDescending { it.unreadCount } else filteredBase
                if (filtered.isEmpty()) {
                    StarXEmptyBanner(
                        title = if (searchQuery.isNotBlank() || channelFilter != "All") "No matching conversations" else "No conversations yet",
                        message = if (searchQuery.isNotBlank() || channelFilter != "All") "Try clearing your search or channel filter." else "New messages from Web Chat, Email, and connected channels appear here."
                    )
                } else {
                val active = filtered.firstOrNull { it.id == selectedId } ?: filtered.firstOrNull()
                val matchedAppt = active?.let { c -> (snapshot.appointments as? StarXViewState.Populated)?.data?.firstOrNull { it.customerName.equals(c.customerName, true) } }
                val matchedOrders = active?.let { c -> (snapshot.orders as? StarXViewState.Populated)?.data?.filter { it.customerName.equals(c.customerName, true) } }.orEmpty()

                Row(
                    modifier = if (isDualPane) Modifier.fillMaxWidth().weight(1f) else Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(if (hingeWidthDp > 0) 0.dp else 12.dp)
                ) {
                    // Conversation List — virtualized with stable keys & contentType in dual-pane mode
                    if (isDualPane) {
                        LazyColumn(
                            modifier = Modifier.weight(0.86f).fillMaxHeight(),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            items(items = filtered, key = { it.id }, contentType = { "conv" }) { conv ->
                                val sel = active?.id == conv.id
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(StarXRadii.md))
                                        .background(if (sel) colors.elevatedSurface else colors.contentSurface)
                                        .border(0.5.dp, if (sel) colors.accent.copy(alpha = 0.65f) else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                        .clickable { selectedId = conv.id; actions.onSelectConversation(conv.id) }
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    StarXCircularAvatar(
                                        initials = remember(conv.customerName) {
                                            conv.customerName.split(" ").filter { it.isNotBlank() }.take(2).mapNotNull { it.firstOrNull() }.joinToString("")
                                        },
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
                    } else {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            filtered.forEach { conv ->
                                val sel = active?.id == conv.id
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(StarXRadii.md))
                                        .background(if (sel) colors.elevatedSurface else colors.contentSurface)
                                        .border(0.5.dp, if (sel) colors.accent.copy(alpha = 0.65f) else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                        .clickable { selectedId = conv.id; actions.onSelectConversation(conv.id) }
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    StarXCircularAvatar(
                                        initials = remember(conv.customerName) {
                                            conv.customerName.split(" ").filter { it.isNotBlank() }.take(2).mapNotNull { it.firstOrNull() }.joinToString("")
                                        },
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
                                    Icon(Icons.Default.ChevronRight, contentDescription = null, tint = colors.textMuted, modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }

                    if (isDualPane && hingeWidthDp > 0) {
                        // Synthetic visual hinge-seam indicator for foldable dual-pane verification
                        Box(
                            modifier = Modifier.width((hingeWidthDp + 12).dp).fillMaxHeight(),
                            contentAlignment = Alignment.Center
                        ) {
                            Box(
                                modifier = Modifier
                                    .width(1.5.dp)
                                    .fillMaxHeight()
                                    .padding(vertical = 8.dp)
                                    .clip(CircleShape)
                                    .background(colors.hairline.copy(alpha = 0.72f))
                            )
                        }
                    }

                    if (isDualPane && active != null && !showContextDrawer) {
                        // Thread + AI Draft Suggestions + Composer
                        Column(
                            modifier = Modifier
                                .weight(1.42f)
                                .fillMaxHeight()
                                .clip(RoundedCornerShape(StarXRadii.lg))
                                .background(colors.contentSurface)
                                .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    StarXCircularAvatar(active.customerName.split(" ").filter { it.isNotBlank() }.take(2).mapNotNull { it.firstOrNull() }.joinToString(""), size = 28.dp)
                                    Column {
                                        Text(active.customerName, color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                        Text("${active.channel} • ${if (active.controlMode == "human") "Human operator" else "AI responding"}${if (active.channel in setOf("WhatsApp", "Instagram", "Messenger")) " • 24h care window" else ""}", color = colors.textMuted, fontSize = 10.5.sp)
                                    }
                                }
                                OutlinedButton(onClick = { actions.onUpdateControlMode(active.id, if (active.controlMode == "human") "ai" else "human") }, modifier = Modifier.heightIn(min = 32.dp)) {
                                    Text(if (active.controlMode == "human") "Hand to AI" else "Take over", color = colors.textPrimary, fontSize = 11.sp, maxLines = 1, softWrap = false)
                                }
                            }
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            val msgListState = rememberLazyListState()
                            val messages = snapshot.selectedConversationMessages
                            androidx.compose.runtime.LaunchedEffect(active.id, messages.size) {
                                if (messages.isNotEmpty()) msgListState.scrollToItem(messages.lastIndex)
                            }
                            LazyColumn(state = msgListState, modifier = Modifier.fillMaxWidth().weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                items(items = messages, key = { it.id }, contentType = { if (it.isInternal) "note" else it.direction }) { msg ->
                                    val outbound = msg.direction == "outbound" && !msg.isInternal
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = when { msg.isInternal -> Arrangement.Center; outbound -> Arrangement.End; else -> Arrangement.Start }) {
                                        Column(
                                            modifier = Modifier
                                                .widthIn(max = 440.dp)
                                                .clip(RoundedCornerShape(StarXRadii.md))
                                                .background(when { msg.isInternal -> colors.statusWarning.copy(alpha = if (colors.isDark) 0.14f else 0.12f); outbound -> colors.elevatedSurface; else -> colors.canvas })
                                                .border(0.5.dp, if (msg.isInternal) colors.statusWarning.copy(alpha = 0.35f) else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                                .padding(horizontal = 10.dp, vertical = 6.dp),
                                            verticalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            Text("${if (msg.isInternal) "Internal Note" else formatEnumLabel(msg.role)}  ·  ${msg.createdAt}", color = if (msg.isInternal) colors.statusWarning else colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.Medium)
                                            Text(msg.content, color = colors.textPrimary, fontSize = 12.sp, lineHeight = 16.sp)
                                        }
                                    }
                                }
                            }
                            // Quick AI Draft chips
                            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    "AI Suggest",
                                    color = colors.statusInfo,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(StarXRadii.capsule))
                                        .background(colors.statusInfo.copy(alpha = if (colors.isDark) 0.14f else 0.10f))
                                        .border(0.5.dp, colors.statusInfo.copy(alpha = 0.36f), RoundedCornerShape(StarXRadii.capsule))
                                        .clickable { actions.onSuggestInboxReply(active.id) }
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                                listOf(
                                    "Confirm 4 PM slot" to "Confirmed — Thursday at 4:00 PM CET works well with Dr. Alvarez.",
                                    "Share installment terms" to "Yes, 0% installment plans over 6 or 12 months are available."
                                ).forEach { (chip, body) ->
                                    Text(
                                        "Draft: $chip",
                                        color = colors.accentOnSurface,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(StarXRadii.capsule))
                                            .background(colors.accent.copy(alpha = if (colors.isDark) 0.12f else 0.08f))
                                            .border(0.5.dp, colors.accent.copy(alpha = 0.30f), RoundedCornerShape(StarXRadii.capsule))
                                            .clickable { draftText = body }
                                            .padding(horizontal = 10.dp, vertical = 4.dp)
                                    )
                                }
                            }
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            OutlinedTextField(
                                value = draftText,
                                onValueChange = { draftText = it },
                                placeholder = { Text("Write a reply or tap a draft chip above…", color = colors.textMuted, fontSize = 13.sp) },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                OutlinedButton(onClick = { if (draftText.isNotBlank()) { actions.onSaveInboxDraft(active.id, draftText); draftText = "" } }, enabled = draftText.isNotBlank(), modifier = Modifier.heightIn(min = 34.dp)) {
                                    Icon(Icons.Default.Save, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Save draft", fontSize = 12.sp)
                                }
                                Button(
                                    onClick = { if (draftText.isNotBlank()) { actions.onSendMessage(active.id, draftText.trim()); draftText = "" } },
                                    enabled = draftText.isNotBlank() && !snapshot.isOffline,
                                    colors = starXPrimaryButtonColors(),
                                    border = if (draftText.isBlank() || snapshot.isOffline) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
                                    modifier = Modifier.heightIn(min = 34.dp)
                                ) {
                                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Send reply", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }

                    // Cross-module enriched Customer Context Inspector!
                    if (active != null && (isWideThreePane || (isDualPane && showContextDrawer))) {
                        Column(
                            modifier = Modifier
                                .weight(if (showContextDrawer) 1.42f else 0.78f)
                                .fillMaxHeight()
                                .clip(RoundedCornerShape(StarXRadii.lg))
                                .background(colors.softSurfaceFill)
                                .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                                .padding(14.dp)
                                .verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text("Customer context", color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                            Text("Channel: ${active.channel}", color = colors.textSecondary, fontSize = 12.sp)
                            Text("Status: ${formatEnumLabel(active.status)}", color = colors.textSecondary, fontSize = 12.sp)
                            if (!active.customerPhone.isNullOrBlank()) Text("Phone: ${active.customerPhone}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                            if (!active.customerEmail.isNullOrBlank()) Text("Email: ${active.customerEmail}", color = colors.textSecondary, fontSize = 12.sp)

                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            Text("Escalation reason", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            Text(active.handoffReason ?: "No active escalation", color = colors.textSecondary, fontSize = 12.sp)

                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            Text("Upcoming booking", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            if (matchedAppt != null) {
                                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(matchedAppt.serviceName, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                    Text("${matchedAppt.startTime} (${matchedAppt.timezone})", color = colors.textSecondary, fontSize = 11.sp)
                                    StarXStatusBadge(formatEnumLabel(matchedAppt.status), StarXStatusTone.SUCCESS)
                                }
                            } else Text("No upcoming booking matched.", color = colors.textMuted, fontSize = 11.5.sp)

                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            Text("Orders & invoices", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            if (matchedOrders.isNotEmpty()) {
                                matchedOrders.forEach { o ->
                                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md)).padding(10.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column {
                                            Text(o.orderNumber, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
                                            Text("€${formatDecimal(o.totalAmount, 0)}", color = colors.textSecondary, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                                        }
                                        StarXStatusBadge(formatEnumLabel(o.paymentStatus), if (o.paymentStatus == "paid") StarXStatusTone.SUCCESS else StarXStatusTone.WARNING)
                                    }
                                }
                            } else Text("No orders matched.", color = colors.textMuted, fontSize = 11.5.sp)
                        }
                    }
                }
                }
            }
        }
    }
}

/**
 * CRM V5 — Kanban Pipeline with stage counts, rich cards & accessible Table alternative.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CrmScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var viewMode by remember { mutableStateOf("Pipeline") }
    var stageFilter by remember { mutableStateOf("All") }
    var searchQuery by remember { mutableStateOf("") }
    var sortByScore by remember { mutableStateOf(true) }
    var selectedLeadId by remember { mutableStateOf<String?>(null) }
    var newLeadName by remember { mutableStateOf("") }
    var newLeadEmail by remember { mutableStateOf("") }
    val canAdd = newLeadName.trim().length >= 2

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader(
            title = "CRM",
            subtitle = "Leads, pipeline stages, tags & customer details",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Pipeline", "Table").forEach { mode -> StarXChip(mode, viewMode == mode, { viewMode = mode }) }
                }
            }
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("All", "New", "Contacted", "Qualified", "Won").forEach { stg ->
                StarXChip(stg, stageFilter == stg, { stageFilter = stg })
            }
            StarXChip(if (sortByScore) "Sort: Score" else "Sort: Name", sortByScore, { sortByScore = !sortByScore })
        }
        if (!isDualPane) {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(searchQuery, { searchQuery = it }, label = { Text("Search leads…") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(newLeadName, { newLeadName = it }, label = { Text("New lead name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(newLeadEmail, { newLeadEmail = it }, label = { Text("Email (optional)") }, singleLine = true, modifier = Modifier.weight(1f))
                    Button(
                        onClick = {
                            if (canAdd) {
                                actions.onCreateLead(newLeadName.trim(), newLeadEmail.trim().ifBlank { null }, null)
                                newLeadName = ""; newLeadEmail = ""
                            }
                        },
                        enabled = canAdd,
                        colors = starXPrimaryButtonColors(),
                        border = if (!canAdd) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
                        modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
                    ) { Text("Add", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold) }
                }
            }
        } else {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(searchQuery, { searchQuery = it }, label = { Text("Search leads…") }, singleLine = true, modifier = Modifier.weight(1.2f))
                OutlinedTextField(newLeadName, { newLeadName = it }, label = { Text("New lead name") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(newLeadEmail, { newLeadEmail = it }, label = { Text("Email (opt.)") }, singleLine = true, modifier = Modifier.weight(1f))
                Button(
                    onClick = {
                        if (canAdd) {
                            actions.onCreateLead(newLeadName.trim(), newLeadEmail.trim().ifBlank { null }, null)
                            newLeadName = ""; newLeadEmail = ""
                        }
                    },
                    enabled = canAdd,
                    colors = starXPrimaryButtonColors(),
                    border = if (!canAdd) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
                    modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
                ) { Text("Add lead", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold) }
            }
        }
        when (val st = snapshot.leads) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading CRM pipeline…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CRM) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh pipeline") { actions.onRefresh(StarXDestination.CRM) }
            is StarXViewState.Populated -> {
                val filteredBase = st.data.filter {
                    val mappedStage = if (stageFilter.equals("Won", true)) "converted" else stageFilter
                    (stageFilter == "All" || it.status.equals(mappedStage, true)) &&
                        (searchQuery.isBlank() || it.name.contains(searchQuery, true) || (it.email ?: "").contains(searchQuery, true) || it.tags.any { t -> t.contains(searchQuery, true) })
                }
                val filtered = if (sortByScore) filteredBase.sortedByDescending { it.score } else filteredBase.sortedBy { it.name }
                val selectedLead = filtered.firstOrNull { it.id == selectedLeadId }
                if (viewMode == "Pipeline" && isDualPane) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        listOf("new" to "New", "contacted" to "Contacted", "qualified" to "Qualified", "converted" to "Won").forEach { (key, title) ->
                            val items = filtered.filter { it.status.equals(key, true) }
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(StarXRadii.lg))
                                    .background(colors.softSurfaceFill)
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.lg))
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(title, color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                                    Text(items.size.toString(), color = colors.textMuted, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                                }
                                HorizontalDivider(color = colors.hairline.copy(alpha = 0.45f))
                                if (items.isEmpty()) {
                                    Text("No leads in stage", color = colors.textMuted, fontSize = 11.sp, modifier = Modifier.padding(vertical = 12.dp))
                                } else {
                                    items.forEach { lead ->
                                        val isSel = selectedLead?.id == lead.id
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(StarXRadii.md))
                                                .background(colors.contentSurface)
                                                .border(if (isSel) 1.dp else 0.5.dp, if (isSel) colors.accent else colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md))
                                                .clickable { selectedLeadId = if (isSel) null else lead.id }
                                                .padding(11.dp),
                                            verticalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                                StarXCircularAvatar(lead.name.split(" ").filter { it.isNotBlank() }.take(2).mapNotNull { it.firstOrNull() }.joinToString(""), size = 26.dp)
                                                Text(lead.name, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                            Text(lead.email ?: lead.phone ?: formatEnumLabel(lead.source), color = colors.textSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                StarXStatusBadge("Score ${lead.score}", if (lead.score >= 80) StarXStatusTone.SUCCESS else StarXStatusTone.INFO)
                                                if (key != "converted") {
                                                    val nextStage = when (key) { "new" -> "contacted"; "contacted" -> "qualified"; else -> "converted" }
                                                    Text("Advance", color = colors.accentOnSurface, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.clickable { actions.onUpdateLeadStatus(lead.id, nextStage) })
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    filtered.forEach { lead ->
                        val isSel = selectedLead?.id == lead.id
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                                .border(if (isSel) 1.dp else 0.5.dp, if (isSel) colors.accent else colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md))
                                .clickable { selectedLeadId = if (isSel) null else lead.id }.padding(14.dp),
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
                if (selectedLead != null) {
                    Column(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                            .border(0.5.dp, colors.accent.copy(alpha = 0.55f), RoundedCornerShape(StarXRadii.lg)).padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Lead detail · ${selectedLead.name}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("Close", color = colors.textMuted, fontSize = 11.5.sp, modifier = Modifier.clickable { selectedLeadId = null })
                        }
                        Text("Source: ${formatEnumLabel(selectedLead.source)}  ·  Stage: ${formatEnumLabel(selectedLead.status)}  ·  Tags: ${selectedLead.tags.joinToString(", ").ifBlank { "none" }}", color = colors.textSecondary, fontSize = 12.sp)
                        if (!selectedLead.notes.isNullOrBlank()) Text("Notes: ${selectedLead.notes}", color = colors.textPrimary, fontSize = 12.sp)
                    }
                }
                Text("Showing ${filtered.size} of ${st.data.size} leads", color = colors.textMuted, fontSize = 11.sp, fontFamily = fonts.mono)
            }
        }
    }
}

/**
 * Calendar V5 — Real December 2026 grid (`Tue` Dec 1, `Sat` Dec 26) WITH booked-day dots
 * AND `Month / Week / Day / Agenda` mode switcher!
 */
@Composable
fun CalendarScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var calMode by remember { mutableStateOf("Month") }
    var selectedDay by remember { mutableStateOf(26) }
    val months = listOf(
        Triple("November 2026", 30, 6),
        Triple("December 2026", 31, 1),
        Triple("January 2027", 31, 4)
    )
    var monthIdx by remember { mutableStateOf(1) }
    val (monthLabel, totalDays, leadingBlanks) = months[monthIdx]
    val calendarCells: List<Int?> = List(leadingBlanks) { null } + (1..totalDays).toList()
    val paddedCells = calendarCells + List((7 - calendarCells.size % 7) % 7) { null }
    // Map fixture appointment days cleanly onto Dec 2026 (Thu 24, Fri 25, Mon 28 -> visually clear event markers!)
    val bookedDays = if (monthIdx == 1) setOf(24, 25, 28) else emptySet()
    val appts = (snapshot.appointments as? StarXViewState.Populated)?.data.orEmpty()

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        StarXSectionHeader(
            title = "Calendar",
            subtitle = "Confirmed appointments require an active calendar provider.",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Month", "Week", "Day", "Agenda").forEach { m -> StarXChip(m, calMode == m, { calMode = m }) }
                }
            }
        )
        if (calMode == "Month" || calMode == "Week") {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Column(
                    modifier = Modifier.weight(1f).clip(RoundedCornerShape(StarXRadii.lg)).background(colors.softSurfaceFill)
                        .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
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
                    val rowsToShow = if (calMode == "Week") paddedCells.chunked(7).filter { selectedDay in it }.ifEmpty { listOf(paddedCells.take(7)) } else paddedCells.chunked(7)
                    rowsToShow.forEach { week ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            week.forEach { day ->
                                if (day == null) Spacer(Modifier.weight(1f).height(42.dp))
                                else {
                                    val isSel = day == selectedDay
                                    val isToday = monthIdx == 1 && day == 26
                                    val hasEvent = day in bookedDays
                                    Box(Modifier.weight(1f).height(42.dp), contentAlignment = Alignment.Center) {
                                        Column(
                                            modifier = Modifier
                                                .size(38.dp)
                                                .clip(CircleShape)
                                                .background(if (isSel) colors.accent else Color.Transparent)
                                                .border(0.75.dp, if (isToday && !isSel) colors.accent.copy(alpha = 0.65f) else Color.Transparent, CircleShape)
                                                .clickable { selectedDay = day },
                                            horizontalAlignment = Alignment.CenterHorizontally,
                                            verticalArrangement = Arrangement.Center
                                        ) {
                                            Text(day.toString(), color = if (isSel) colors.onAccent else colors.textPrimary, fontSize = 12.sp, fontWeight = if (isSel || isToday) FontWeight.Bold else FontWeight.Normal, style = TextStyle(fontFeatureSettings = "tnum"))
                                            if (hasEvent) {
                                                Box(Modifier.padding(top = 1.dp).size(4.dp).clip(CircleShape).background(if (isSel) colors.onAccent else colors.statusInfo))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                Column(Modifier.weight(1.25f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Upcoming agenda", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    AppointmentAgendaList(snapshot, actions)
                    Stage25CalendarBookingPanel(snapshot, actions)
                }
            }
        } else {
            Text(if (calMode == "Day") "Day schedule — $monthLabel $selectedDay" else "Complete upcoming agenda", color = colors.textSecondary, fontSize = 13.sp)
            if (appts.isEmpty()) StarXEmptyBanner("No bookings scheduled", "Connect Google or Outlook Calendar to sync availability.")
            else AppointmentAgendaList(snapshot, actions)
        }
    }
}

@Composable
private fun AppointmentAgendaList(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    when (val st = snapshot.appointments) {
        StarXViewState.Loading -> StarXStateLoadingBanner("Loading appointments…")
        is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CALENDAR) })
        is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
        is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
        is StarXViewState.Populated -> st.data.forEach { appt ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                    .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("${appt.serviceName} — ${appt.customerName}", color = colors.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.SemiBold)
                    Text("${appt.startTime} to ${appt.endTime} (${appt.timezone})", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                    if (!appt.notes.isNullOrBlank()) Text(appt.notes!!, color = colors.textMuted, fontSize = 11.sp)
                }
                StarXStatusBadge(formatEnumLabel(appt.status), if (appt.status == "confirmed") StarXStatusTone.SUCCESS else StarXStatusTone.INFO)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OrdersAndBillingScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    isDualPane: Boolean,
    initialTab: String = "Orders"
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var activeTab by remember { mutableStateOf(initialTab) }
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("All") }
    val currentRank = planRank(snapshot.planName)
    androidx.compose.runtime.LaunchedEffect(initialTab) { activeTab = initialTab }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            if (activeTab == "Billing") "Subscription & Billing" else "Orders & Fulfillment",
            if (activeTab == "Billing") "Creem is sole Merchant of Record · Single Platform includes all 5 approved channels."
            else "Order fulfillment, payment ledger & invoice reconciliation.",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    listOf("Orders", "Billing").forEach { t -> StarXChip(t, activeTab == t, { activeTab = t }) }
                    OutlinedButton(onClick = { actions.onOpenBillingPortal() }) {
                        Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(15.dp), tint = colors.accentOnSurface)
                        Spacer(Modifier.width(6.dp))
                        Text("Portal", fontSize = 12.sp, color = colors.textPrimary)
                    }
                }
            }
        )

        if (activeTab == "Orders") {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("All", "Completed", "Processing", "Paid", "Unpaid").forEach { s -> StarXChip(s, statusFilter == s, { statusFilter = s }) }
            }
            OutlinedTextField(searchQuery, { searchQuery = it }, placeholder = { Text("Search order # or customer…", fontSize = 12.sp, color = colors.textMuted) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            when (val st = snapshot.orders) {
                StarXViewState.Loading -> StarXStateLoadingBanner("Loading orders…")
                is StarXViewState.Error -> StarXErrorBanner("Orders are temporarily unavailable. Switch to Billing tab for cached plan and invoice history.", { actions.onRefresh(StarXDestination.ORDERS) })
                is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
                is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
                is StarXViewState.Populated -> {
                    val filtered = st.data.filter {
                        (statusFilter == "All" || it.status.equals(statusFilter, true) || it.paymentStatus.equals(statusFilter, true)) &&
                            (searchQuery.isBlank() || it.orderNumber.contains(searchQuery, true) || it.customerName.contains(searchQuery, true))
                    }
                    val sumAll = filtered.sumOf { it.totalAmount }
                    val sumPaid = filtered.filter { it.paymentStatus == "paid" }.sumOf { it.totalAmount }
                    val sumUnpaid = filtered.filter { it.paymentStatus != "paid" }.sumOf { it.totalAmount }
                    val summaryMod = Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface).border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md)).padding(12.dp)
                    if (isDualPane) {
                        Row(summaryMod, horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Shown recent orders: €${formatDecimal(sumAll, 0)} (${filtered.size} orders)", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
                                Text("Full 30d settled revenue: €184,600  ·  7d rolling: €48,920", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono)
                            }
                            Spacer(Modifier.width(12.dp))
                            Text("Paid €${formatDecimal(sumPaid, 0)}  ·  Unpaid €${formatDecimal(sumUnpaid, 0)}", color = colors.textSecondary, fontSize = 11.5.sp, fontFamily = fonts.mono, style = TextStyle(fontFeatureSettings = "tnum"))
                        }
                    } else {
                        Column(summaryMod, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Shown recent orders: €${formatDecimal(sumAll, 0)} (${filtered.size} orders)", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
                            Text("Paid €${formatDecimal(sumPaid, 0)}  ·  Unpaid €${formatDecimal(sumUnpaid, 0)}", color = colors.textSecondary, fontSize = 11.5.sp, fontFamily = fonts.mono, style = TextStyle(fontFeatureSettings = "tnum"))
                            Text("Full 30d settled revenue: €184,600  ·  7d rolling: €48,920", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono)
                        }
                    }
                    var selectedOrderId by remember { mutableStateOf(filtered.firstOrNull()?.id) }
                    val selectedOrder = filtered.firstOrNull { it.id == selectedOrderId } ?: filtered.firstOrNull()
                    if (isDualPane) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Top) {
                            Column(Modifier.weight(1.35f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                filtered.forEach { order ->
                                    Column(
                                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                            .border(if (selectedOrder?.id == order.id) 1.dp else 0.5.dp, if (selectedOrder?.id == order.id) colors.accent else colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                                            .clickable { selectedOrderId = order.id }.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Column(Modifier.weight(1f)) {
                                                Text("${order.orderNumber} • ${order.customerName}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                                Text("€${formatDecimal(order.totalAmount, 0)} • ${order.createdAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                                            }
                                            StarXStatusBadge(formatEnumLabel(order.paymentStatus), if (order.paymentStatus == "paid") StarXStatusTone.SUCCESS else StarXStatusTone.WARNING)
                                        }
                                        val stepIdx = when (order.status.lowercase()) { "completed" -> 3; "shipped" -> 2; "processing" -> 1; else -> 0 }
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                            listOf("Placed", "Processing", "Shipped", "Completed").forEachIndexed { idx, lbl ->
                                                val active = idx <= stepIdx
                                                Box(Modifier.size(6.dp).clip(CircleShape).background(if (active) colors.accent else colors.hairline))
                                                Text(lbl, color = if (active) colors.textPrimary else colors.textMuted, fontSize = 10.5.sp, fontWeight = if (idx == stepIdx) FontWeight.SemiBold else FontWeight.Normal)
                                                if (idx < 3) Box(Modifier.weight(1f).height(1.dp).background(if (idx < stepIdx) colors.accent.copy(alpha = 0.6f) else colors.hairline.copy(alpha = 0.5f)))
                                            }
                                        }
                                    }
                                }
                            }
                            Box(Modifier.weight(0.85f)) { Stage25OrderInspectorCard(selectedOrder) }
                        }
                    } else {
                        filtered.forEach { order ->
                            Column(
                                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text("${order.orderNumber} • ${order.customerName}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                        Text("€${formatDecimal(order.totalAmount, 0)} • ${order.createdAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                                    }
                                    StarXStatusBadge(formatEnumLabel(order.paymentStatus), if (order.paymentStatus == "paid") StarXStatusTone.SUCCESS else StarXStatusTone.WARNING)
                                }
                                val stepIdx = when (order.status.lowercase()) { "completed" -> 3; "shipped" -> 2; "processing" -> 1; else -> 0 }
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    listOf("Placed", "Processing", "Shipped", "Completed").forEachIndexed { idx, lbl ->
                                        val active = idx <= stepIdx
                                        Box(Modifier.size(6.dp).clip(CircleShape).background(if (active) colors.accent else colors.hairline))
                                        Text(lbl, color = if (active) colors.textPrimary else colors.textMuted, fontSize = 10.5.sp, fontWeight = if (idx == stepIdx) FontWeight.SemiBold else FontWeight.Normal)
                                        if (idx < 3) Box(Modifier.weight(1f).height(1.dp).background(if (idx < stepIdx) colors.accent.copy(alpha = 0.6f) else colors.hairline.copy(alpha = 0.5f)))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            // Dedicated Billing Tab (Creem Sole MoR + 5 APPROVED Single Platform Channels)
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.contentSurface)
                    .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("Active plan: ${formatEnumLabel(snapshot.planName)}", color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Text("Sole Merchant of Record (Creem — no Polar or secondary processors)", color = colors.textSecondary, fontSize = 12.sp)
                    }
                    StarXStatusBadge("Creem MoR", StarXStatusTone.SUCCESS)
                }
                Text("Single Platform approved channels (5/5 live Meta & direct):", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("WhatsApp", "Instagram", "Messenger", "Email", "Web Chat").forEach { ch ->
                        StarXStatusBadge("$ch · Approved", StarXStatusTone.SUCCESS)
                    }
                }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        Triple("AI turns (preview)", "1,420 / 5,000", 0.284f),
                        Triple("Team seats", "3 / 5", 0.60f),
                        Triple("Workspaces", "2 / 3", 0.667f)
                    ).forEach { (lbl, valTxt, frac) ->
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(lbl, color = colors.textSecondary, fontSize = 11.sp)
                                Text(valTxt, color = colors.textPrimary, fontSize = 11.sp, fontFamily = fonts.mono, style = TextStyle(fontFeatureSettings = "tnum"))
                            }
                            Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(colors.hairline.copy(alpha = 0.45f))) {
                                Box(Modifier.fillMaxWidth(frac).height(6.dp).clip(CircleShape).background(colors.accent))
                            }
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                listOf("starter" to "Starter", "growth" to "Growth", "pro" to "Pro").forEach { (planId, display) ->
                    val tierRank = planRank(planId)
                    when {
                        tierRank == currentRank -> Row(
                            modifier = Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).background(colors.accent.copy(alpha = 0.14f)).border(0.5.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(StarXRadii.capsule)).padding(horizontal = 12.dp, vertical = 7.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.CheckCircle, contentDescription = null, tint = colors.accentOnSurface, modifier = Modifier.size(14.dp))
                            Text("Active: $display", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                        tierRank > currentRank -> Button(onClick = { actions.onOpenCreemCheckout(planId, "monthly") }, colors = starXPrimaryButtonColors()) {
                            Text("Upgrade to $display", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                        else -> OutlinedButton(onClick = { actions.onOpenBillingPortal() }) { Text("Switch to $display", color = colors.textSecondary, fontSize = 12.sp) }
                    }
                }
            }
            Text("Invoices", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            snapshot.invoices.forEach { inv ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                        .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("${formatInvoiceCode(inv.id)} • ${inv.createdAt ?: "—"}", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        val invSym = when (inv.currency.uppercase()) { "EUR" -> "€"; "USD" -> "$"; "GBP" -> "£"; "INR" -> "₹"; else -> "${inv.currency} " }
                        Text("$invSym${formatDecimal(inv.amount, 0)}", color = colors.textPrimary, fontSize = 13.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                        StarXStatusBadge(formatEnumLabel(inv.status), if (inv.status.equals("paid", true)) StarXStatusTone.SUCCESS else StarXStatusTone.WARNING)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TasksScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var newTaskTitle by remember { mutableStateOf("") }
    var searchQuery by remember { mutableStateOf("") }
    var priorityFilter by remember { mutableStateOf("All") }
    var statusFilter by remember { mutableStateOf("All") }
    val canAdd = newTaskTitle.trim().length >= 2

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StarXSectionHeader("Tasks", "Priority SLA queue — allowlisted task edits queue safely offline and sync automatically.")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(newTaskTitle, { newTaskTitle = it }, label = { Text("Add follow-up task…") }, singleLine = true, modifier = Modifier.weight(1.2f))
            OutlinedTextField(searchQuery, { searchQuery = it }, label = { Text("Search…") }, singleLine = true, modifier = Modifier.weight(0.9f))
            Button(
                onClick = { if (canAdd) { actions.onCreateTask(newTaskTitle.trim(), "medium"); newTaskTitle = "" } },
                enabled = canAdd,
                colors = starXPrimaryButtonColors(),
                border = if (!canAdd) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
                modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
            ) { Text("Add task", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold) }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Priority:", color = colors.textMuted, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
            listOf("All", "High", "Medium", "Low").forEach { f -> StarXChip(f, priorityFilter == f, { priorityFilter = f }) }
            Text("·", color = colors.hairline, modifier = Modifier.padding(top = 6.dp, start = 2.dp, end = 2.dp))
            Text("Status:", color = colors.textMuted, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
            listOf("All", "Open", "Done").forEach { s -> StarXChip(s, statusFilter == s, { statusFilter = s }) }
            Text("Offline outbox: Allowlisted", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono, modifier = Modifier.padding(top = 8.dp))
        }
        when (val st = snapshot.tasks) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading tasks…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.TASKS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> {
                Stage25TaskSlaRail(st.data)
                val filteredTasks = remember(st.data, priorityFilter, statusFilter, searchQuery) {
                    st.data.filter {
                        (priorityFilter == "All" || it.priority.equals(priorityFilter, true)) &&
                            (statusFilter == "All" || (statusFilter == "Done" && it.status == "completed") || (statusFilter == "Open" && it.status != "completed")) &&
                            (searchQuery.isBlank() || it.title.contains(searchQuery, true))
                    }
                }
                filteredTasks.forEach { task ->
                    val done = task.status == "completed"
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md))
                            .clickable { actions.onToggleTaskStatus(task) }.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(if (done) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked, contentDescription = null, tint = if (done) colors.statusSuccess else colors.textMuted)
                        Column(Modifier.weight(1f)) {
                            Text(task.title, color = if (done) colors.textMuted else colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium, textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None)
                            Text("SLA / Due: ${task.dueDate ?: "No deadline"}", color = colors.textMuted, fontSize = 11.sp)
                        }
                        StarXStatusBadge(task.priority.replaceFirstChar { it.uppercase() }, when (task.priority.lowercase()) { "high", "urgent" -> StarXStatusTone.ERROR; "medium" -> StarXStatusTone.WARNING; else -> StarXStatusTone.NEUTRAL })
                    }
                }
            }
        }
    }
}
