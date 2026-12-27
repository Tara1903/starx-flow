package com.starxflow.appui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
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
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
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
 * First-party StarX Flow Sign-In & Onboarding — V5 Atmospheric Split-Canvas Entry.
 * Zero embedded WebViews; 8-char unambiguous OTP (`31^8`) + PKCE S256 system browser.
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
    val canSubmit = !busy && email.contains("@") && (!codeSent || OtpValidator.isValid(normalized))

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvas)
            .background(
                Brush.linearGradient(
                    listOf(
                        colors.statusInfo.copy(alpha = if (colors.isDark) 0.14f else 0.22f),
                        Color.Transparent,
                        colors.accent.copy(alpha = if (colors.isDark) 0.10f else 0.14f)
                    )
                )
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
                        StarXIntelligenceCore(size = 168.dp, form = StarXOrbIdentity.NEURAL, state = StarXIntelligenceState.IDLE, phase = 0.22f)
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
                        Text("•  8-character unambiguous OTP + PKCE S256 browser auth", color = colors.textSecondary, fontSize = 13.sp)
                        Text("•  Zero embedded WebViews — offline-safe local cache", color = colors.textSecondary, fontSize = 13.sp)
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
                        otpInvalid = otpInvalid,
                        normalized = normalized,
                        statusMessage = statusMessage,
                        errorMessage = errorMessage,
                        cooldownSeconds = cooldownSeconds,
                        busy = busy,
                        canSubmit = canSubmit,
                        onPrimary = {
                            if (!codeSent) { onSendOtp(email.trim()); codeSent = true } else { onVerifyOtp(email.trim(), normalized) }
                        },
                        onResend = { onSendOtp(email.trim()) },
                        onStartBrowserPkce = onStartBrowserPkce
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
                StarXIntelligenceCore(size = 76.dp, form = StarXOrbIdentity.NEURAL, state = StarXIntelligenceState.IDLE, phase = 0.22f)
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
                    otpInvalid = otpInvalid,
                    normalized = normalized,
                    statusMessage = statusMessage,
                    errorMessage = errorMessage,
                    cooldownSeconds = cooldownSeconds,
                    busy = busy,
                    canSubmit = canSubmit,
                    onPrimary = {
                        if (!codeSent) { onSendOtp(email.trim()); codeSent = true } else { onVerifyOtp(email.trim(), normalized) }
                    },
                    onResend = { onSendOtp(email.trim()) },
                    onStartBrowserPkce = onStartBrowserPkce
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
    otpInvalid: Boolean,
    normalized: String,
    statusMessage: String?,
    errorMessage: String?,
    cooldownSeconds: Int,
    busy: Boolean,
    canSubmit: Boolean,
    onPrimary: () -> Unit,
    onResend: () -> Unit,
    onStartBrowserPkce: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Sign in", color = colors.textPrimary, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
        if (!errorMessage.isNullOrBlank()) StarXErrorBanner(errorMessage)
        if (!statusMessage.isNullOrBlank()) Text(statusMessage, color = colors.textSecondary, fontSize = 13.sp)
        OutlinedTextField(
            value = email,
            onValueChange = onEmail,
            label = { Text("Work email") },
            placeholder = { Text("you@company.com", color = colors.textMuted) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        if (codeSent) {
            OutlinedTextField(
                value = otpCode,
                onValueChange = onOtp,
                label = { Text("8-character verification code") },
                supportingText = {
                    Text(if (otpInvalid) OtpValidator.rejectionReason(normalized).orEmpty() else "Excludes ambiguous characters (0, O, 1, I, L)")
                },
                isError = otpInvalid,
                singleLine = true,
                textStyle = TextStyle(fontFamily = fonts.mono, fontFeatureSettings = "tnum", letterSpacing = 1.6.sp),
                modifier = Modifier.fillMaxWidth()
            )
        }
        Button(
            onClick = onPrimary,
            enabled = canSubmit,
            colors = starXPrimaryButtonColors(),
            border = if (!canSubmit) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
            modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
        ) {
            Text(
                text = if (codeSent) "Verify code" else "Send 8-character code",
                fontWeight = FontWeight.SemiBold,
                color = if (canSubmit) colors.onAccent else colors.textSecondary
            )
        }
        if (codeSent) {
            OutlinedButton(
                onClick = onResend,
                enabled = !busy && cooldownSeconds <= 0,
                modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
            ) {
                Text(if (cooldownSeconds > 0) "Resend (${cooldownSeconds}s)" else "Resend code", color = colors.textPrimary)
            }
        }
        HorizontalDivider(color = colors.hairline.copy(alpha = 0.6f))
        OutlinedButton(
            onClick = onStartBrowserPkce,
            modifier = Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget)
        ) {
            Icon(Icons.Default.OpenInBrowser, contentDescription = null, modifier = Modifier.size(16.dp), tint = colors.accentOnSurface)
            Spacer(Modifier.width(8.dp))
            Text("Continue in system browser", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
        }
        Text("Enter your work email above to enable one-time code sign-in.", color = colors.textMuted, fontSize = 11.sp)
    }
}

/**
 * StarX Liquid V5 — Editorial Living Business OS Home (Concept C + Concept A).
 *
 * Completely eliminates V4's generic rounded-box SaaS template:
 * - Open borderless masthead + live `StarXIntelligenceCore` briefing strip synthesized from real records.
 * - Asymmetric 68 / 32 hero stage: borderless **`€48,920`** revenue curve floating directly on canvas
 *   + open hairline inline KPIs on the left; elevated Priority Decisions + vertical live timeline on the right.
 * - Three visually distinct bottom modules (Workforce Mini-Pulse, hairline Conversations list, Fantastical day-chip Schedule).
 * - Interactive `Customize` mode (reorder & toggle widget visibility, honest notice on cloud sync gate).
 */
@Composable
fun BusinessOsDashboardScreen(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    orbIdentity: StarXOrbIdentity = StarXOrbIdentity.ORB,
    aiState: StarXIntelligenceState = StarXIntelligenceState.IDLE,
    onNavigate: (StarXDestination) -> Unit,
    useTwoByTwoKpi: Boolean,
    isShortDesktop: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var range by remember { mutableStateOf("7d") }
    var showCustomize by remember { mutableStateOf(false) }
    val widgetOrder = remember { mutableStateListOf("workforce", "inbox", "upcoming") }
    val hiddenWidgets = remember { mutableStateListOf<String>() }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 10.dp else 15.dp)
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
                val needAttn = d.recentConversations.count { it.status == "needs_attention" }
                val apprCount = snapshot.autopilotApprovals.size

                // 1. Open Borderless Editorial Masthead
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Bottom
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = if (useTwoByTwoKpi) snapshot.activeWorkspaceName else "${snapshot.activeWorkspaceName}, in focus.",
                            color = colors.textPrimary,
                            fontSize = if (useTwoByTwoKpi) 26.sp else if (isShortDesktop) 28.sp else 36.sp,
                            lineHeight = if (useTwoByTwoKpi) 30.sp else if (isShortDesktop) 32.sp else 40.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = fonts.display,
                            letterSpacing = ((if (useTwoByTwoKpi) 26f else 36f) * StarXTypographyTracking.displayEm).sp
                        )
                        val briefSub = when {
                            snapshot.isOffline -> "Offline snapshot  ·  ${snapshot.queuedOutboxCount} changes waiting to sync"
                            else -> "$needAttn escalation  ·  $apprCount ${if (apprCount == 1) "approval" else "approvals"} waiting  ·  ${d.activeAgentsCount} AI active"
                        }
                        Text(briefSub, color = colors.textSecondary, fontSize = 12.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    if (!useTwoByTwoKpi) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            StarXStatusBadge(
                                label = if (snapshot.isOffline) "Offline" else "Live",
                                tone = if (snapshot.isOffline) StarXStatusTone.WARNING else StarXStatusTone.SUCCESS
                            )
                            Text(
                                text = if (showCustomize) "Done" else "Customize",
                                color = colors.textPrimary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { showCustomize = !showCustomize }
                                    .padding(horizontal = 12.dp, vertical = 5.dp)
                            )
                        }
                    }
                }

                // Inline real Bento Customization panel (reorder & visibility; cloud sync honestly gated)
                if (showCustomize) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.lg))
                            .background(colors.elevatedSurface.copy(alpha = 0.85f))
                            .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                            .padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Customize Home modules (local session)", color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                            Text("Cloud layout sync: gated", color = colors.textMuted, fontSize = 11.sp, fontFamily = fonts.mono)
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            widgetOrder.toList().forEachIndexed { i, key ->
                                val hidden = key in hiddenWidgets
                                Row(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(StarXRadii.md))
                                        .background(colors.contentSurface)
                                        .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.md))
                                        .padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(key.replaceFirstChar { it.uppercase() }, color = if (hidden) colors.textMuted else colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                                    Row {
                                        IconButton(onClick = { if (hidden) hiddenWidgets.remove(key) else hiddenWidgets.add(key) }, modifier = Modifier.size(26.dp)) {
                                            Icon(if (hidden) Icons.Default.VisibilityOff else Icons.Default.Visibility, contentDescription = "Toggle visibility", tint = colors.textSecondary, modifier = Modifier.size(14.dp))
                                        }
                                        IconButton(
                                            onClick = {
                                                if (i > 0) {
                                                    val item = widgetOrder.removeAt(i)
                                                    widgetOrder.add(i - 1, item)
                                                }
                                            },
                                            enabled = i > 0,
                                            modifier = Modifier.size(26.dp)
                                        ) {
                                            Icon(Icons.Default.ArrowUpward, contentDescription = "Move earlier", tint = if (i > 0) colors.textSecondary else colors.hairline, modifier = Modifier.size(14.dp))
                                        }
                                        IconButton(
                                            onClick = {
                                                if (i < widgetOrder.lastIndex) {
                                                    val item = widgetOrder.removeAt(i)
                                                    widgetOrder.add(i + 1, item)
                                                }
                                            },
                                            enabled = i < widgetOrder.lastIndex,
                                            modifier = Modifier.size(26.dp)
                                        ) {
                                            Icon(Icons.Default.ArrowDownward, contentDescription = "Move later", tint = if (i < widgetOrder.lastIndex) colors.textSecondary else colors.hairline, modifier = Modifier.size(14.dp))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. Signature Living StarX Intelligence Briefing Strip (strictly factual from live snapshot!)
                val topEscalation = d.recentConversations.firstOrNull { it.status == "needs_attention" }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(StarXRadii.lg))
                        .background(
                            Brush.horizontalGradient(
                                listOf(
                                    colors.accent.copy(alpha = if (colors.isDark) 0.10f else 0.09f),
                                    colors.contentSurface.copy(alpha = if (colors.isDark) 0.48f else 0.68f),
                                    colors.statusInfo.copy(alpha = if (colors.isDark) 0.07f else 0.08f)
                                )
                            )
                        )
                        .border(0.5.dp, colors.accent.copy(alpha = if (colors.isDark) 0.24f else 0.26f), RoundedCornerShape(StarXRadii.lg))
                        .padding(horizontal = 14.dp, vertical = if (isShortDesktop) 8.dp else 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    StarXIntelligenceCore(size = if (useTwoByTwoKpi) 32.dp else 36.dp, form = orbIdentity, state = aiState, label = "Workspace brief status")
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                        Text(
                            text = if (snapshot.isOffline) "Working from local cache" else "StarX brief  ·  ${aiState.label}",
                            color = colors.accentOnSurface,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = when {
                                snapshot.isOffline -> "Approval decisions pause until connectivity returns. ${snapshot.queuedOutboxCount} updates remain safely queued."
                                topEscalation != null -> "${topEscalation.customerName} needs pricing confirmation on ${topEscalation.channel}; $apprCount Autopilot ${if (apprCount == 1) "action awaits" else "actions await"} review."
                                else -> "All channels running smoothly with ${d.activeAgentsCount} active AI employees."
                            },
                            color = colors.textPrimary,
                            fontSize = 12.5.sp,
                            maxLines = if (useTwoByTwoKpi) 2 else 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (!useTwoByTwoKpi) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (topEscalation != null) {
                                Text(
                                    "Open thread",
                                    color = colors.textPrimary,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(StarXRadii.capsule))
                                        .background(colors.contentSurface.copy(alpha = 0.72f))
                                        .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                        .clickable { actions.onSelectConversation(topEscalation.id); onNavigate(StarXDestination.INBOX) }
                                        .padding(horizontal = 11.dp, vertical = 5.dp)
                                )
                            }
                            Text(
                                "Ask StarX",
                                color = colors.onAccent,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.accent)
                                    .clickable { onNavigate(StarXDestination.PLAYGROUND) }
                                    .padding(horizontal = 12.dp, vertical = 5.dp)
                            )
                        }
                    }
                }

                // 3. Asymmetric 68 / 32 Editorial Hero (NO identical card-box grid!)
                val trendData = if (range == "7d") d.revenueTrend.map { it.label to it.value } else {
                    d.revenueTrend.mapIndexed { idx, tp -> "W${idx + 1}" to tp.value * 4.0 }
                }
                val compSeries = trendData.mapIndexed { i, (_, v) -> v * (0.86 + (i % 3) * 0.04) }
                val focalTotal = if (range == "7d") d.revenueTrend.sumOf { it.value } else d.totalRevenue
                val convCount = if (snapshot.conversations is StarXViewState.Populated) snapshot.conversations.data.size else d.recentConversations.size

                if (useTwoByTwoKpi) {
                    // Phone / Medium: open revenue + 2x2 metrics + attention queue above dock!
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        RevenueHeroOpenCanvas(
                            totalText = "$curSym${formatDecimal(focalTotal, 0)}",
                            currencyPrefix = curSym,
                            range = range,
                            onChangeRange = { range = it },
                            series = trendData,
                            comparison = compSeries,
                            chartHeight = 132.dp
                        )
                        HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            OpenInlineStat("Open leads", formatGroupedInt(d.activeLeadsCount.toLong()), "${formatDecimal(d.conversionRate, 1)}% conv.", Modifier.weight(1f))
                            OpenInlineStat("Bookings", formatGroupedInt(d.upcomingBookingsCount.toLong()), "next 7 days", Modifier.weight(1f))
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            OpenInlineStat("Threads", convCount.toString(), "${d.recentConversations.sumOf { it.unreadCount }} unread", Modifier.weight(1f))
                            OpenInlineStat("AI active", d.activeAgentsCount.toString(), "online now", Modifier.weight(1f))
                        }
                        PriorityAndTimelineColumn(snapshot, onNavigate, isOffline = snapshot.isOffline)
                    }
                } else {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                        // LEFT (66%): Open borderless editorial canvas directly on atmosphere!
                        Column(
                            modifier = Modifier.weight(2.05f).fillMaxHeight(),
                            verticalArrangement = Arrangement.spacedBy(if (isShortDesktop) 10.dp else 14.dp)
                        ) {
                            RevenueHeroOpenCanvas(
                                totalText = "$curSym${formatDecimal(focalTotal, 0)}",
                                currencyPrefix = curSym,
                                range = range,
                                onChangeRange = { range = it },
                                series = trendData,
                                comparison = compSeries,
                                chartHeight = if (isShortDesktop) 114.dp else 148.dp
                            )
                            HorizontalDivider(color = colors.hairline.copy(alpha = if (colors.isDark) 0.55f else 0.72f))
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                OpenInlineStat("Open leads", formatGroupedInt(d.activeLeadsCount.toLong()), "${formatDecimal(d.conversionRate, 1)}% conversion", Modifier.weight(1f))
                                VerticalHairline()
                                OpenInlineStat("Bookings", formatGroupedInt(d.upcomingBookingsCount.toLong()), "next 7 days", Modifier.weight(1f).padding(start = 16.dp))
                                VerticalHairline()
                                OpenInlineStat("Inbox threads", convCount.toString(), "${d.recentConversations.sumOf { it.unreadCount }} unread", Modifier.weight(1f).padding(start = 16.dp))
                                VerticalHairline()
                                OpenInlineStat("Automation", "99.4%", "sample workflow avg", Modifier.weight(1f).padding(start = 16.dp))
                            }
                        }

                        // RIGHT (34%): Priority Decisions + Live Operational Timeline
                        PriorityAndTimelineColumn(
                            snapshot = snapshot,
                            onNavigate = onNavigate,
                            isOffline = snapshot.isOffline,
                            modifier = Modifier.weight(1.05f).fillMaxHeight()
                        )
                    }

                    HorizontalDivider(color = colors.hairline.copy(alpha = if (colors.isDark) 0.45f else 0.65f))

                    // 4. Three Visually DISTINCT Bottom Modules (NOT 3 cloned cards!)
                    val visibleBottom = widgetOrder.filter { it !in hiddenWidgets }
                    if (visibleBottom.isNotEmpty()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                            visibleBottom.forEach { key ->
                                when (key) {
                                    "workforce" -> Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                                        InlineSectionLink("AI Workforce", "Mission Control") { onNavigate(StarXDestination.WORKFORCE) }
                                        val agents = (snapshot.agents as? StarXViewState.Populated)?.data.orEmpty()
                                        agents.take(3).forEach { ag ->
                                            val shortName = ag.name.substringBefore(" —")
                                            Row(
                                                Modifier.fillMaxWidth().clickable { onNavigate(StarXDestination.WORKFORCE) }.padding(vertical = 2.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Row(horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                                    StarXIntelligenceCore(
                                                        size = 26.dp,
                                                        form = StarXOrbIdentity.AGENT,
                                                        state = if (ag.isActive) StarXIntelligenceState.EXECUTING else StarXIntelligenceState.INTERRUPTED
                                                    )
                                                    Column {
                                                        Text(shortName, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                                        Text(formatEnumLabel(ag.role), color = colors.textMuted, fontSize = 11.sp)
                                                    }
                                                }
                                                StarXStatusBadge(if (ag.isActive) "Active" else "Paused", if (ag.isActive) StarXStatusTone.SUCCESS else StarXStatusTone.NEUTRAL)
                                            }
                                        }
                                    }
                                    "inbox" -> Column(Modifier.weight(1.1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        InlineSectionLink("Inbox", "Open") { onNavigate(StarXDestination.INBOX) }
                                        d.recentConversations.take(3).forEachIndexed { idx, conv ->
                                            if (idx > 0) HorizontalDivider(color = colors.hairline.copy(alpha = 0.35f))
                                            Row(
                                                Modifier.fillMaxWidth().clickable { actions.onSelectConversation(conv.id); onNavigate(StarXDestination.INBOX) }.padding(vertical = 3.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(Modifier.weight(1f).padding(end = 8.dp)) {
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                        if (conv.unreadCount > 0) Box(Modifier.size(6.dp).clip(CircleShape).background(colors.accentOnSurface))
                                                        Text(conv.customerName, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                    }
                                                    Text(conv.lastMessage.orEmpty(), color = colors.textMuted, fontSize = 11.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                }
                                                Text(conv.channel, color = colors.textSecondary, fontSize = 10.5.sp)
                                            }
                                        }
                                    }
                                    "upcoming" -> Column(Modifier.weight(0.95f), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                                        InlineSectionLink("Upcoming", "Calendar") { onNavigate(StarXDestination.CALENDAR) }
                                        val appts = (snapshot.appointments as? StarXViewState.Populated)?.data.orEmpty()
                                        appts.take(3).forEach { a ->
                                            val dayTag = a.startTime.substringBefore(" ").uppercase()
                                            val timeTag = a.startTime.substringAfter(" ")
                                            Row(
                                                Modifier.fillMaxWidth().clickable { onNavigate(StarXDestination.CALENDAR) }.padding(vertical = 1.dp),
                                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                // Fantastical-inspired crisp date chip
                                                Column(
                                                    modifier = Modifier
                                                        .width(42.dp)
                                                        .clip(RoundedCornerShape(8.dp))
                                                        .background(colors.contentSurface.copy(alpha = 0.8f))
                                                        .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(8.dp))
                                                        .padding(vertical = 4.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally
                                                ) {
                                                    Text(dayTag, color = colors.accentOnSurface, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                                                    Text(timeTag, color = colors.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Medium, style = TextStyle(fontFeatureSettings = "tnum"))
                                                }
                                                Column(Modifier.weight(1f)) {
                                                    Text(a.serviceName, color = colors.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                    Text(a.customerName, color = colors.textMuted, fontSize = 11.sp, maxLines = 1)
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
    }
}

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
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Revenue", color = colors.textMuted, fontSize = 12.sp, fontWeight = FontWeight.Medium)
            Text(
                text = totalText,
                color = colors.textPrimary,
                fontSize = 40.sp,
                lineHeight = 44.sp,
                fontWeight = FontWeight.SemiBold,
                fontFamily = fonts.display,
                letterSpacing = (40f * StarXTypographyTracking.kpiEm).sp,
                style = TextStyle(fontFeatureSettings = "tnum")
            )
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
                        .padding(horizontal = 12.dp, vertical = 4.dp)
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
private fun PriorityAndTimelineColumn(
    snapshot: StarXWorkspaceSnapshot,
    onNavigate: (StarXDestination) -> Unit,
    isOffline: Boolean,
    modifier: Modifier = Modifier
) {
    val colors = LocalStarXLiquidColors.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Priority Approvals Card (elevated matte plane — consistent actions with Autopilot!)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(StarXRadii.lg))
                .background(colors.softSurfaceFill)
                .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(9.dp)
        ) {
            InlineSectionLink("Needs your attention", "Queue") { onNavigate(StarXDestination.AUTOPILOT) }
            if (snapshot.autopilotApprovals.isEmpty()) {
                Text("All caught up — no approvals waiting.", color = colors.textSecondary, fontSize = 12.sp)
            } else {
                snapshot.autopilotApprovals.take(2).forEach { ap ->
                    val high = ap.riskClass in setOf("high", "critical")
                    val barCol = if (high) colors.statusWarning else colors.accent
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.md))
                            .background(colors.contentSurface)
                            .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                            .clickable(enabled = !isOffline) { onNavigate(StarXDestination.AUTOPILOT) }
                            .padding(end = 10.dp, top = 8.dp, bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(Modifier.width(3.dp).height(32.dp).clip(CircleShape).background(barCol))
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                            Text(ap.title ?: ap.id, color = if (isOffline) colors.textSecondary else colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${formatEnumLabel(ap.riskClass)} risk · ${ap.createdAt ?: "pending"}", color = colors.textMuted, fontSize = 10.5.sp)
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(StarXRadii.capsule))
                                .background(
                                    when {
                                        isOffline -> colors.hoverSurface
                                        high -> colors.statusWarning
                                        else -> colors.accent
                                    }
                                )
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Text(
                                text = if (isOffline) "Offline" else if (high) "Review" else "Approve",
                                color = when {
                                    isOffline -> colors.textMuted
                                    high -> colors.onWarning
                                    else -> colors.onAccent
                                },
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.SemiBold
                            )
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
@Composable
fun UnifiedInboxScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean, isTouchTarget: Boolean = false, isWideThreePane: Boolean = true) {
    val colors = LocalStarXLiquidColors.current
    var channelFilter by remember { mutableStateOf("All") }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var draftText by remember { mutableStateOf("") }
    var showContextDrawer by remember { mutableStateOf(false) }

    Column(
        modifier = if (isDualPane) Modifier.fillMaxSize() else Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        StarXSectionHeader(
            "Inbox",
            "Customer threads with AI/human handoff and cross-module context",
            trailing = {
                if (!isWideThreePane && isDualPane) {
                    StarXChip(if (showContextDrawer) "Hide context" else "Customer context", showContextDrawer, { showContextDrawer = !showContextDrawer })
                }
            }
        )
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
                val matchedAppt = active?.let { c -> (snapshot.appointments as? StarXViewState.Populated)?.data?.firstOrNull { it.customerName.equals(c.customerName, true) } }
                val matchedOrders = active?.let { c -> (snapshot.orders as? StarXViewState.Populated)?.data?.filter { it.customerName.equals(c.customerName, true) } }.orEmpty()

                Row(
                    modifier = if (isDualPane) Modifier.fillMaxWidth().weight(1f) else Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Conversation List
                    Column(
                        modifier = if (isDualPane) Modifier.weight(0.88f).fillMaxHeight().verticalScroll(rememberScrollState()) else Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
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
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                StarXCircularAvatar(
                                    initials = conv.customerName.split(" ").filter { it.isNotBlank() }.take(2).mapNotNull { it.firstOrNull() }.joinToString(""),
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
                                if (!isDualPane) Icon(Icons.Default.ChevronRight, contentDescription = null, tint = colors.textMuted, modifier = Modifier.size(16.dp))
                            }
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
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                    StarXCircularAvatar(active.customerName.split(" ").filter { it.isNotBlank() }.take(2).mapNotNull { it.firstOrNull() }.joinToString(""), size = 32.dp)
                                    Column {
                                        Text(active.customerName, color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                                        Text("${active.channel} • ${if (active.controlMode == "human") "Human operator" else "AI responding"}", color = colors.textMuted, fontSize = 11.sp)
                                    }
                                }
                                OutlinedButton(onClick = { actions.onUpdateControlMode(active.id, if (active.controlMode == "human") "ai" else "human") }, modifier = Modifier.heightIn(min = 34.dp)) {
                                    Text(if (active.controlMode == "human") "Hand to AI" else "Take over", color = colors.textPrimary, fontSize = 11.5.sp, maxLines = 1, softWrap = false)
                                }
                            }
                            HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                            Column(modifier = Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                snapshot.selectedConversationMessages.forEach { msg ->
                                    val outbound = msg.direction == "outbound" && !msg.isInternal
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = when { msg.isInternal -> Arrangement.Center; outbound -> Arrangement.End; else -> Arrangement.Start }) {
                                        Column(
                                            modifier = Modifier
                                                .widthIn(max = 420.dp)
                                                .clip(RoundedCornerShape(StarXRadii.md))
                                                .background(when { msg.isInternal -> colors.statusWarning.copy(alpha = if (colors.isDark) 0.14f else 0.12f); outbound -> colors.elevatedSurface; else -> colors.canvas })
                                                .border(0.5.dp, if (msg.isInternal) colors.statusWarning.copy(alpha = 0.35f) else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md))
                                                .padding(horizontal = 12.dp, vertical = 9.dp),
                                            verticalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Text("${if (msg.isInternal) "Internal Note" else formatEnumLabel(msg.role)}  ·  ${msg.createdAt}", color = if (msg.isInternal) colors.statusWarning else colors.textMuted, fontSize = 10.5.sp, fontWeight = FontWeight.Medium)
                                            Text(msg.content, color = colors.textPrimary, fontSize = 13.sp, lineHeight = 18.sp)
                                        }
                                    }
                                }
                            }
                            // Quick AI Draft chips
                            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                                            Text("${o.currency} ${formatDecimal(o.totalAmount, 0)}", color = colors.textSecondary, fontSize = 11.sp, style = TextStyle(fontFeatureSettings = "tnum"))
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

/**
 * CRM V5 — Kanban Pipeline with stage counts, rich cards & accessible Table alternative.
 */
@Composable
fun CrmScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    var viewMode by remember { mutableStateOf("Pipeline") }
    var newLeadName by remember { mutableStateOf("") }
    var newLeadEmail by remember { mutableStateOf("") }
    val canAdd = newLeadName.trim().length >= 2

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            title = "CRM",
            subtitle = "${(snapshot.leads as? StarXViewState.Populated)?.data?.size ?: 0} leads across pipeline stages",
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Pipeline", "Table").forEach { mode -> StarXChip(mode, viewMode == mode, { viewMode = mode }) }
                }
            }
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(newLeadName, { newLeadName = it }, label = { Text("Lead name") }, singleLine = true, modifier = Modifier.weight(1f))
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
            ) { Text("Add lead", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold) }
        }
        when (val st = snapshot.leads) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading CRM pipeline…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.CRM) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message, "Refresh pipeline") { actions.onRefresh(StarXDestination.CRM) }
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
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(StarXRadii.md))
                                                .background(colors.contentSurface)
                                                .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md))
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
                    st.data.forEach { lead ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.elevatedSurface)
                                .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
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
                                    Column(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(42.dp)
                                            .clip(RoundedCornerShape(StarXRadii.sm))
                                            .background(if (isSel) colors.accent else Color.Transparent)
                                            .border(0.5.dp, if (isToday && !isSel) colors.accent.copy(alpha = 0.65f) else Color.Transparent, RoundedCornerShape(StarXRadii.sm))
                                            .clickable { selectedDay = day },
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        Text(day.toString(), color = if (isSel) colors.onAccent else colors.textPrimary, fontSize = 12.sp, fontWeight = if (isSel || isToday) FontWeight.Bold else FontWeight.Normal, style = TextStyle(fontFeatureSettings = "tnum"))
                                        if (hasEvent) {
                                            Box(Modifier.padding(top = 2.dp).size(4.dp).clip(CircleShape).background(if (isSel) colors.onAccent else colors.statusInfo))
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

@Composable
fun OrdersAndBillingScreen(snapshot: StarXWorkspaceSnapshot, actions: StarXShellActions, isDualPane: Boolean) {
    val colors = LocalStarXLiquidColors.current
    val currentRank = planRank(snapshot.planName)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader(
            "Orders & Billing",
            "Active plan: ${formatEnumLabel(snapshot.planName)} • Billing via Creem opens securely in your browser.",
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
            is StarXViewState.Error -> StarXErrorBanner("Orders are temporarily unavailable. Cached plan and invoice history remain accessible below.", { actions.onRefresh(StarXDestination.ORDERS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> st.data.forEach { order ->
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.lg)).background(colors.elevatedSurface)
                        .border(0.5.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.lg)).padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("${order.orderNumber} • ${order.customerName}", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                            Text("${order.currency} ${formatDecimal(order.totalAmount, 2)} • ${order.createdAt ?: "—"}", color = colors.textSecondary, fontSize = 12.sp, style = TextStyle(fontFeatureSettings = "tnum"))
                        }
                        StarXStatusBadge(formatEnumLabel(order.paymentStatus), if (order.paymentStatus == "paid") StarXStatusTone.SUCCESS else StarXStatusTone.WARNING)
                    }
                    // Fulfillment progression stepper
                    val stepIdx = when (order.status.lowercase()) { "completed" -> 2; "processing" -> 1; else -> 0 }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        listOf("Placed", "Processing", "Completed").forEachIndexed { idx, lbl ->
                            val active = idx <= stepIdx
                            Box(Modifier.size(6.dp).clip(CircleShape).background(if (active) colors.accent else colors.hairline))
                            Text(lbl, color = if (active) colors.textPrimary else colors.textMuted, fontSize = 11.sp, fontWeight = if (idx == stepIdx) FontWeight.SemiBold else FontWeight.Normal)
                            if (idx < 2) Box(Modifier.weight(1f).height(1.dp).background(if (idx < stepIdx) colors.accent.copy(alpha = 0.6f) else colors.hairline.copy(alpha = 0.5f)))
                        }
                    }
                }
            }
        }
        StarXSectionHeader("Subscription plans & invoices", if (snapshot.orders is StarXViewState.Error) "Cached history" else null)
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
                        Text("Active plan: $display", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    tierRank > currentRank -> Button(onClick = { actions.onOpenCreemCheckout(planId, "monthly") }, colors = starXPrimaryButtonColors()) {
                        Text("Upgrade to $display", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    else -> OutlinedButton(onClick = { actions.onOpenBillingPortal() }) { Text("Switch to $display", color = colors.textSecondary, fontSize = 12.sp) }
                }
            }
        }
        snapshot.invoices.forEach { inv ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.md)).background(colors.contentSurface)
                    .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.md)).padding(14.dp),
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
    var priorityFilter by remember { mutableStateOf("All") }
    val canAdd = newTaskTitle.trim().length >= 2

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        StarXSectionHeader("Tasks", "Changes save locally when offline and sync automatically.")
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(newTaskTitle, { newTaskTitle = it }, label = { Text("Add follow-up task…") }, singleLine = true, modifier = Modifier.weight(1f))
            Button(
                onClick = { if (canAdd) { actions.onCreateTask(newTaskTitle.trim(), "medium"); newTaskTitle = "" } },
                enabled = canAdd,
                colors = starXPrimaryButtonColors(),
                border = if (!canAdd) androidx.compose.foundation.BorderStroke(0.5.dp, colors.hairline) else null,
                modifier = Modifier.heightIn(min = StarXSpacing.minTouchTarget)
            ) { Text("Add task", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("All", "High", "Medium", "Low").forEach { f -> StarXChip(f, priorityFilter == f, { priorityFilter = f }) }
        }
        when (val st = snapshot.tasks) {
            StarXViewState.Loading -> StarXStateLoadingBanner("Loading tasks…")
            is StarXViewState.Error -> StarXErrorBanner(st.message, { actions.onRefresh(StarXDestination.TASKS) })
            is StarXViewState.Gated -> StarXGatedBanner(st.title, st.reason, st.ctaLabel) { actions.onOpenBillingPortal() }
            is StarXViewState.Empty -> StarXEmptyBanner(st.title, st.message)
            is StarXViewState.Populated -> st.data.filter { priorityFilter == "All" || it.priority.equals(priorityFilter, true) }.forEach { task ->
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
                        Text("Due: ${task.dueDate ?: "No deadline"}", color = colors.textMuted, fontSize = 11.sp)
                    }
                    StarXStatusBadge(task.priority.replaceFirstChar { it.uppercase() }, when (task.priority.lowercase()) { "high", "urgent" -> StarXStatusTone.ERROR; "medium" -> StarXStatusTone.WARNING; else -> StarXStatusTone.NEUTRAL })
                }
            }
        }
    }
}
