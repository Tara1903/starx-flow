package com.starxflow.appui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.appui.screens.AnalyticsScreen
import com.starxflow.appui.screens.AutomationScreen
import com.starxflow.appui.screens.AutopilotScreen
import com.starxflow.appui.screens.BusinessOsDashboardScreen
import com.starxflow.appui.screens.CalendarScreen
import com.starxflow.appui.screens.ConnectScreen
import com.starxflow.appui.screens.CrmScreen
import com.starxflow.appui.screens.KnowledgeScreen
import com.starxflow.appui.screens.NotificationsScreen
import com.starxflow.appui.screens.OrdersAndBillingScreen
import com.starxflow.appui.screens.PlaygroundScreen
import com.starxflow.appui.screens.SettingsDevicesScreen
import com.starxflow.appui.screens.StarXDesignLabScreen
import com.starxflow.appui.screens.SxieScreen
import com.starxflow.appui.screens.TasksScreen
import com.starxflow.appui.screens.UnifiedInboxScreen
import com.starxflow.appui.screens.WorkforceScreen
import com.starxflow.designsystem.components.StarXBrandMark
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.glass.LocalStarXPointerLightState
import com.starxflow.designsystem.glass.LocalStarXQualityController
import com.starxflow.designsystem.glass.StarXAdaptiveQualityController
import com.starxflow.designsystem.glass.StarXBackdropContainer
import com.starxflow.designsystem.glass.StarXGlassSurface
import com.starxflow.designsystem.glass.StarXPointerLightState
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.StarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.designsystem.tokens.StarXWidthClass

/**
 * Shared Five-Width-Class StarX Liquid Adaptive Shell (Android Phone/Tablet/Foldable/ChromeOS + Windows/Linux/macOS).
 * Strictly enforces the two-layer discipline:
 *   - Functional layer (StarX Liquid Glass): Floating capsule dock / rail / sidebar, top utility bar, `Ctrl+K` palette.
 *   - Content layer (Opaque Precision Surfaces): High-contrast `contentSurface` workspace.
 */
@Composable
fun StarXAdaptiveBusinessOsShell(
    snapshot: StarXWorkspaceSnapshot,
    actions: StarXShellActions,
    allowDesignLab: Boolean = false,
    initialDestination: StarXDestination = StarXDestination.DASHBOARD,
    initialThemeMode: StarXLiquidThemeMode = StarXLiquidThemeMode.DARK,
    initialQualityCap: StarXQualityTier = StarXQualityTier.HIGH,
    initialReducedTransparency: Boolean = false,
    initialReducedMotion: Boolean = false,
    initialHighContrast: Boolean = false,
    initialBusyPattern: Boolean = false,
    initialShowCommandPalette: Boolean = false,
    initialShowMoreSheet: Boolean = false,
    externalPointerLight: StarXPointerLightState? = null,
    initialLightOverride: Offset? = null,
    onShellComposeTick: (() -> Unit)? = null,
    onPersistPreferences: (StarXLiquidThemeMode, StarXQualityTier, Boolean, Boolean) -> Unit = { _, _, _, _ -> }
) {
    onShellComposeTick?.invoke()
    var destination by remember { mutableStateOf(initialDestination) }
    var themeMode by remember { mutableStateOf(initialThemeMode) }
    var reducedTransparency by remember { mutableStateOf(initialReducedTransparency) }
    var reducedMotion by remember { mutableStateOf(initialReducedMotion) }
    var highContrast by remember { mutableStateOf(initialHighContrast) }
    var busyPattern by remember { mutableStateOf(initialBusyPattern) }

    // Synchronize host-driven navigation / benchmark / Android onNewIntent deep links (H4!)
    LaunchedEffect(initialDestination) { destination = initialDestination }
    LaunchedEffect(initialBusyPattern) { busyPattern = initialBusyPattern }
    var sidebarCollapsed by remember { mutableStateOf(false) }
    var showCommandPalette by remember { mutableStateOf(initialShowCommandPalette) }
    var showMoreSheet by remember { mutableStateOf(initialShowMoreSheet) }
    val pointerLightState = externalPointerLight ?: remember { StarXPointerLightState(Offset(0.24f, 0.16f)) }
    val qualityController = remember { StarXAdaptiveQualityController(initialCap = initialQualityCap) }

    val visibleDestinations = remember(allowDesignLab) { StarXDestination.visibleDestinations(allowDesignLab) }

    fun persist(
        t: StarXLiquidThemeMode = themeMode,
        q: StarXQualityTier = qualityController.userCapTier,
        rt: Boolean = reducedTransparency,
        rm: Boolean = reducedMotion
    ) = onPersistPreferences(t, q, rt, rm)

    StarXLiquidTheme(
        themeMode = themeMode,
        environment = StarXLiquidEnvironment(
            qualityTier = qualityController.effectiveTier,
            reducedTransparency = reducedTransparency,
            reducedMotion = reducedMotion,
            highContrast = highContrast
        )
    ) {
        val colors = LocalStarXLiquidColors.current

        CompositionLocalProvider(
            LocalStarXPointerLightState provides pointerLightState,
            LocalStarXQualityController provides qualityController
        ) {
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxSize()
                    .onPreviewKeyEvent { event ->
                        if (event.type == KeyEventType.KeyDown && event.key == Key.K && (event.isCtrlPressed || event.isMetaPressed)) {
                            showCommandPalette = !showCommandPalette
                            true
                        } else if (event.type == KeyEventType.KeyDown && event.key == Key.Escape) {
                            when {
                                showCommandPalette -> { showCommandPalette = false; true }
                                showMoreSheet -> { showMoreSheet = false; true }
                                else -> false
                            }
                        } else false
                    }
                    .pointerInput(reducedMotion, pointerLightState) {
                        if (!reducedMotion) {
                            awaitPointerEventScope {
                                while (true) {
                                    val ev = awaitPointerEvent()
                                    if (ev.type == PointerEventType.Move && ev.changes.isNotEmpty()) {
                                        val pos = ev.changes.first().position
                                        // Updates draw-phase MutableState ONLY -> ZERO shell recompositions!
                                        pointerLightState.value = Offset(
                                            (pos.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f),
                                            (pos.y / size.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                                        )
                                    }
                                }
                            }
                        }
                    }
            ) {
                val widthDp = maxWidth.value.toInt()
                val widthClass = StarXWidthClass.fromWidthDp(widthDp)
                val isCompact = widthClass == StarXWidthClass.COMPACT
                val isRail = widthClass == StarXWidthClass.MEDIUM || widthClass == StarXWidthClass.DUAL_PANE
                val isDualPane = widthClass == StarXWidthClass.DUAL_PANE || widthClass == StarXWidthClass.EXPANDED || widthClass == StarXWidthClass.DESKTOP_PRO

                StarXBackdropContainer(
                    modifier = Modifier.fillMaxSize(),
                    busyPattern = busyPattern
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .safeDrawingPadding()
                            .padding(if (isCompact) 8.dp else 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(if (isCompact) 0.dp else 14.dp)
                    ) {
                        // Left Navigation Chrome (Rail on Medium/DualPane, Collapsible Sidebar on Expanded/DesktopPro)
                        if (!isCompact) {
                            val sidebarTargetW = when {
                                isRail || sidebarCollapsed -> 74.dp
                                else -> 238.dp
                            }
                            val sidebarW by animateDpAsState(
                                targetValue = sidebarTargetW,
                                animationSpec = if (reducedMotion) snap() else spring(dampingRatio = 0.84f, stiffness = 360f),
                                label = "sidebarW"
                            )
                            StarXGlassSurface(
                                variant = StarXLiquidVariant.FROSTED,
                                shape = RoundedCornerShape(StarXRadii.xl),
                                cornerRadiusDp = StarXRadii.xl,
                                modifier = Modifier.width(sidebarW).fillMaxHeight()
                            ) {
                                StarXSidebarContent(
                                    destinations = visibleDestinations,
                                    selected = destination,
                                    compactRail = isRail || sidebarCollapsed,
                                    onSelect = { destination = it },
                                    onToggleCollapse = if (!isRail) ({ sidebarCollapsed = !sidebarCollapsed }) else null
                                )
                            }
                        }

                        // Primary Column: Floating Glass Top Utility Bar + Crisp Opaque Workspace Surface
                        Column(
                            modifier = Modifier.weight(1f).fillMaxHeight(),
                            verticalArrangement = Arrangement.spacedBy(if (isCompact) 8.dp else 12.dp)
                        ) {
                            StarXGlassSurface(
                                variant = StarXLiquidVariant.FROSTED,
                                shape = RoundedCornerShape(StarXRadii.lg),
                                cornerRadiusDp = StarXRadii.lg,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        if (isCompact) StarXBrandMark(Modifier.size(22.dp))
                                        Text(
                                            text = if (isCompact) destination.label else "${snapshot.activeWorkspaceName}  /  ${destination.label}",
                                            color = colors.textPrimary,
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        // Search / Command Palette Trigger (48dp on touch classes!)
                                        Box(
                                            modifier = Modifier
                                                .heightIn(min = if (isCompact || isRail) StarXSpacing.minTouchTarget else StarXSpacing.minDesktopTarget)
                                                .clip(RoundedCornerShape(StarXRadii.capsule))
                                                .background(colors.elevatedSurface.copy(alpha = 0.90f))
                                                .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                                .clickable { showCommandPalette = true }
                                                .padding(horizontal = if (isCompact) 14.dp else 14.dp, vertical = 6.dp)
                                                .semantics { contentDescription = "Open global search and command palette" },
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(16.dp))
                                                if (!isCompact && !isRail) Text("Search • Ctrl+K", color = colors.textSecondary, fontSize = 12.sp)
                                                else if (isRail) Text("Search", color = colors.textSecondary, fontSize = 12.sp)
                                            }
                                        }
                                        IconButton(onClick = { destination = StarXDestination.NOTIFICATIONS }) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Icon(
                                                    Icons.Default.Notifications,
                                                    contentDescription = if (snapshot.unreadNotifications > 0) "Notifications (${snapshot.unreadNotifications} unread)" else "Notifications",
                                                    tint = if (snapshot.unreadNotifications > 0) colors.accentOnSurface else colors.textSecondary
                                                )
                                                if (snapshot.unreadNotifications > 0) {
                                                    val badgeText = if (snapshot.unreadNotifications > 99) "99+" else snapshot.unreadNotifications.toString()
                                                    Box(
                                                        modifier = Modifier
                                                            .align(Alignment.TopEnd)
                                                            .padding(top = 2.dp)
                                                            .clip(RoundedCornerShape(StarXRadii.capsule))
                                                            .background(colors.statusWarning)
                                                            .padding(horizontal = 4.dp, vertical = 0.5.dp),
                                                        contentAlignment = Alignment.Center
                                                    ) {
                                                        Text(
                                                            badgeText,
                                                            color = if (colors.isDark) Color(0xFF1A1200) else Color.White,
                                                            fontSize = 9.sp,
                                                            fontWeight = FontWeight.Bold,
                                                            style = TextStyle(fontFeatureSettings = "tnum")
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                        IconButton(
                                            onClick = {
                                                val next = if (colors.isDark) StarXLiquidThemeMode.LIGHT else StarXLiquidThemeMode.DARK
                                                themeMode = next
                                                persist(t = next)
                                            }
                                        ) {
                                            Icon(
                                                if (colors.isDark) Icons.Default.LightMode else Icons.Default.DarkMode,
                                                contentDescription = "Toggle light or dark theme",
                                                tint = colors.textPrimary
                                            )
                                        }
                                    }
                                }
                            }

                            // Content Layer: Opaque Precision Workspace Surface
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxWidth()
                                    .padding(bottom = if (isCompact) 82.dp else 0.dp)
                                    .clip(RoundedCornerShape(StarXRadii.xl))
                                    .background(colors.contentSurface)
                                    .border(1.dp, colors.hairline, RoundedCornerShape(StarXRadii.xl))
                                    .padding(if (isCompact) 14.dp else 18.dp)
                            ) {
                                when (destination) {
                                    StarXDestination.DASHBOARD -> BusinessOsDashboardScreen(
                                        snapshot = snapshot,
                                        actions = actions,
                                        onNavigate = { destination = it },
                                        useTwoByTwoKpi = isCompact || widthClass == StarXWidthClass.MEDIUM
                                    )
                                    StarXDestination.INBOX -> UnifiedInboxScreen(snapshot, actions, isDualPane, isCompact || isRail)
                                    StarXDestination.CRM -> CrmScreen(snapshot, actions, isDualPane)
                                    StarXDestination.CALENDAR -> CalendarScreen(snapshot, actions)
                                    StarXDestination.ORDERS -> OrdersAndBillingScreen(snapshot, actions, isDualPane)
                                    StarXDestination.TASKS -> TasksScreen(snapshot, actions)
                                    StarXDestination.WORKFORCE -> WorkforceScreen(snapshot, actions, isDualPane)
                                    StarXDestination.AUTOPILOT -> AutopilotScreen(snapshot, actions)
                                    StarXDestination.SXIE -> SxieScreen(snapshot, actions)
                                    StarXDestination.KNOWLEDGE -> KnowledgeScreen(snapshot, actions, isDualPane)
                                    StarXDestination.PLAYGROUND -> PlaygroundScreen(snapshot, actions)
                                    StarXDestination.AUTOMATION -> AutomationScreen(snapshot, actions)
                                    StarXDestination.CONNECT -> ConnectScreen(snapshot, actions)
                                    StarXDestination.ANALYTICS -> AnalyticsScreen(snapshot, actions)
                                    StarXDestination.NOTIFICATIONS -> NotificationsScreen(snapshot) {
                                        destination = StarXDestination.AUTOPILOT
                                    }
                                    StarXDestination.SETTINGS -> SettingsDevicesScreen(
                                        snapshot = snapshot,
                                        themeMode = themeMode,
                                        actions = actions,
                                        onChangeTheme = { themeMode = it; persist(t = it) },
                                        onToggleReducedTransparency = { reducedTransparency = it; persist(rt = it) },
                                        onToggleReducedMotion = { reducedMotion = it; persist(rm = it) },
                                        onChangeQualityCap = { qualityController.setUserCap(it); persist(q = it) }
                                    )
                                    StarXDestination.DESIGN_LAB -> StarXDesignLabScreen(
                                        themeMode = themeMode,
                                        busyPattern = busyPattern,
                                        externalLightOverride = initialLightOverride,
                                        onChangeTheme = { themeMode = it; persist(t = it) },
                                        onToggleReducedTransparency = { reducedTransparency = it; persist(rt = it) },
                                        onToggleReducedMotion = { reducedMotion = it; persist(rm = it) },
                                        onToggleHighContrast = { highContrast = it },
                                        onChangeQualityCap = { qualityController.setUserCap(it); persist(q = it) },
                                        onToggleBusyPattern = { busyPattern = it }
                                    )
                                }
                            }
                        }

                        // Optional Contextual Inspector on DESKTOP_PRO (>=1600dp)
                        if (widthClass == StarXWidthClass.DESKTOP_PRO) {
                            StarXGlassSurface(
                                variant = StarXLiquidVariant.SPATIAL,
                                shape = RoundedCornerShape(StarXRadii.xl),
                                cornerRadiusDp = StarXRadii.xl,
                                modifier = Modifier.width(268.dp).fillMaxHeight()
                            ) {
                                Column(
                                    modifier = Modifier.fillMaxSize().padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Text("Workspace Context", color = colors.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                                    Text(snapshot.activeWorkspaceName, color = colors.textSecondary, fontSize = 12.sp)
                                    StarXStatusBadge(
                                        label = "${snapshot.planName.replaceFirstChar { it.uppercase() }} Plan",
                                        tone = StarXStatusTone.SUCCESS
                                    )
                                    if (snapshot.workspaces.size > 1) {
                                        Text("Switch Workspace", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                        snapshot.workspaces.forEach { ws ->
                                            val active = ws.id == snapshot.activeOrgId
                                            Box(
                                                Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.sm))
                                                    .background(if (active) colors.accent.copy(alpha = 0.2f) else Color.Transparent)
                                                    .clickable { actions.onSelectWorkspace(ws.id) }
                                                    .padding(horizontal = 12.dp, vertical = 8.dp)
                                            ) {
                                                Text(ws.name, color = if (active) colors.accentOnSurface else colors.textSecondary, fontSize = 12.sp)
                                            }
                                        }
                                    }
                                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.6f))
                                    Text("Quick Status", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                    Text("Unread alerts: ${snapshot.unreadNotifications}", color = colors.textSecondary, fontSize = 12.sp)
                                    Text("Pending approvals: ${snapshot.autopilotApprovals.size}", color = colors.textSecondary, fontSize = 12.sp)
                                    Text(
                                        if (snapshot.queuedOutboxCount == 0) "All changes synced"
                                        else "${snapshot.queuedOutboxCount} ${if (snapshot.queuedOutboxCount == 1) "change" else "changes"} pending sync",
                                        color = colors.textSecondary,
                                        fontSize = 12.sp
                                    )
                                    Spacer(Modifier.weight(1f))
                                    Text("Billing managed via Creem", color = colors.textMuted, fontSize = 11.sp)
                                }
                            }
                        }
                    }

                    // Compact (<600dp) Floating StarX Liquid Capsule Bottom Dock
                    if (isCompact) {
                        StarXGlassSurface(
                            variant = StarXLiquidVariant.FROSTED,
                            shape = RoundedCornerShape(StarXRadii.capsule),
                            cornerRadiusDp = StarXRadii.capsule,
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .safeDrawingPadding()
                                .padding(horizontal = 12.dp, vertical = 10.dp)
                                .fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceEvenly,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                StarXDestination.entries.filter { it.primaryDock }.forEach { item ->
                                    val active = destination == item
                                    Column(
                                        modifier = Modifier
                                            .heightIn(min = StarXSpacing.minTouchTarget)
                                            .clip(RoundedCornerShape(StarXRadii.capsule))
                                            .background(if (active) colors.accent.copy(alpha = 0.22f) else Color.Transparent)
                                            .clickable { destination = item }
                                            .padding(horizontal = 12.dp, vertical = 6.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        Icon(item.icon, contentDescription = item.label, tint = if (active) colors.accentOnSurface else colors.textSecondary, modifier = Modifier.size(19.dp))
                                        Text(item.shortLabel, color = if (active) colors.accentOnSurface else colors.textSecondary, fontSize = 11.sp, maxLines = 1)
                                    }
                                }
                                Column(
                                    modifier = Modifier
                                        .heightIn(min = StarXSpacing.minTouchTarget)
                                        .clip(RoundedCornerShape(StarXRadii.capsule))
                                        .clickable { showMoreSheet = true }
                                        .padding(horizontal = 12.dp, vertical = 6.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.Center
                                ) {
                                    Icon(Icons.Default.MoreHoriz, contentDescription = "More destinations", tint = colors.textSecondary, modifier = Modifier.size(19.dp))
                                    Text("More", color = colors.textSecondary, fontSize = 11.sp)
                                }
                            }
                        }
                    }

                    // Expandable More Sheet for Compact Mobile
                    AnimatedVisibility(
                        visible = showMoreSheet,
                        enter = if (reducedMotion) EnterTransition.None else fadeIn(),
                        exit = if (reducedMotion) ExitTransition.None else fadeOut()
                    ) {
                        val moreScroll = rememberScrollState()
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(Color.Black.copy(alpha = 0.5f))
                                .clickable { showMoreSheet = false }
                                .safeDrawingPadding()
                                .padding(horizontal = 12.dp, vertical = 12.dp),
                            contentAlignment = Alignment.BottomCenter
                        ) {
                            StarXGlassSurface(
                                variant = StarXLiquidVariant.FROSTED,
                                shape = RoundedCornerShape(StarXRadii.xl),
                                cornerRadiusDp = StarXRadii.xl,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 560.dp)
                                    .clickable(enabled = false) {}
                            ) {
                                Box(Modifier.fillMaxWidth()) {
                                    Column(
                                        Modifier
                                            .fillMaxWidth()
                                            .padding(start = 18.dp, end = 18.dp, top = 10.dp, bottom = 26.dp)
                                            .verticalScroll(moreScroll),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Box(
                                            Modifier
                                                .align(Alignment.CenterHorizontally)
                                                .padding(bottom = 8.dp)
                                                .width(38.dp)
                                                .height(4.dp)
                                                .clip(RoundedCornerShape(999.dp))
                                                .background(colors.textMuted.copy(alpha = 0.6f))
                                        )
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Text("All Business OS Modules", color = colors.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                            IconButton(onClick = { showMoreSheet = false }) { Icon(Icons.Default.Close, contentDescription = "Close", tint = colors.textPrimary) }
                                        }
                                        visibleDestinations.filter { !it.primaryDock }.forEach { item ->
                                            Row(
                                                Modifier.fillMaxWidth().heightIn(min = StarXSpacing.minTouchTarget).clip(RoundedCornerShape(StarXRadii.md))
                                                    .background(if (destination == item) colors.accent.copy(alpha = 0.18f) else Color.Transparent)
                                                    .clickable { destination = item; showMoreSheet = false }
                                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                                            ) {
                                                Icon(item.icon, contentDescription = null, tint = colors.accentOnSurface, modifier = Modifier.size(18.dp))
                                                Text(item.label, color = colors.textPrimary, fontSize = 14.sp)
                                            }
                                        }
                                    }
                                    if (moreScroll.canScrollForward) {
                                        Box(
                                            Modifier
                                                .align(Alignment.BottomCenter)
                                                .fillMaxWidth()
                                                .height(32.dp)
                                                .background(
                                                    androidx.compose.ui.graphics.Brush.verticalGradient(
                                                        listOf(Color.Transparent, colors.contentSurface.copy(alpha = 0.92f))
                                                    )
                                                ),
                                            contentAlignment = Alignment.BottomCenter
                                        ) {
                                            Text("Scroll for more modules", color = colors.accentOnSurface, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(bottom = 6.dp))
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Live Action Feedback Banner (real server responses, dismissible)
                    if (!snapshot.lastActionFeedback.isNullOrBlank()) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(bottom = if (isCompact) 90.dp else 20.dp, end = 20.dp)
                                .clip(RoundedCornerShape(StarXRadii.capsule))
                                .background(colors.elevatedSurface)
                                .border(1.dp, colors.accent.copy(alpha = 0.55f), RoundedCornerShape(StarXRadii.capsule))
                                .clickable { actions.onDismissFeedback() }
                                .padding(horizontal = 16.dp, vertical = 10.dp)
                        ) {
                            Text(
                                "${snapshot.lastActionFeedback}  •  Dismiss",
                                color = colors.textPrimary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    // Global Search & Command Palette Overlay (`Ctrl+K` / `Cmd+K`)
                    AnimatedVisibility(
                        visible = showCommandPalette,
                        enter = if (reducedMotion) EnterTransition.None else fadeIn(),
                        exit = if (reducedMotion) ExitTransition.None else fadeOut()
                    ) {
                        StarXCommandPaletteOverlay(
                            destinations = visibleDestinations,
                            snapshot = snapshot,
                            onSearch = actions::onSearchGlobal,
                            onSelectDestination = {
                                destination = it
                                showCommandPalette = false
                            },
                            onDismiss = { showCommandPalette = false }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StarXSidebarContent(
    destinations: List<StarXDestination>,
    selected: StarXDestination,
    compactRail: Boolean,
    onSelect: (StarXDestination) -> Unit,
    onToggleCollapse: (() -> Unit)?
) {
    val colors = LocalStarXLiquidColors.current
    val mainDestinations = destinations.filter { it.group != StarXNavGroup.SYSTEM }
    val systemDestinations = destinations.filter { it.group == StarXNavGroup.SYSTEM }

    val navScrollState = rememberScrollState()
    Column(
        modifier = Modifier.fillMaxSize().padding(if (compactRail) 6.dp else 12.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = if (compactRail) 2.dp else 4.dp),
                horizontalArrangement = if (compactRail) Arrangement.Center else Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StarXBrandMark(Modifier.size(if (compactRail) 22.dp else 24.dp))
                    if (!compactRail) {
                        Column {
                            Text("StarX Flow", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                            Text("Business OS", color = colors.textSecondary, fontSize = 11.sp)
                        }
                    }
                }
                if (!compactRail && onToggleCollapse != null) {
                    IconButton(onClick = onToggleCollapse, modifier = Modifier.size(32.dp)) {
                        Icon(Icons.Default.Menu, contentDescription = "Collapse sidebar", tint = colors.textSecondary, modifier = Modifier.size(16.dp))
                    }
                }
            }
            Spacer(Modifier.height(if (compactRail) 2.dp else 4.dp))
            Box(modifier = Modifier.fillMaxWidth().weight(1f)) {
                Column(
                    modifier = Modifier.fillMaxSize().verticalScroll(navScrollState),
                    verticalArrangement = Arrangement.spacedBy(if (compactRail) 1.dp else 2.dp)
                ) {
                    StarXNavGroup.entries.filter { it != StarXNavGroup.SYSTEM }.forEach { grp ->
                        val items = mainDestinations.filter { it.group == grp }
                        if (items.isEmpty()) return@forEach
                        if (!compactRail) {
                            Text(
                                grp.label.uppercase(),
                                color = colors.textMuted,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(start = 10.dp, top = 6.dp, bottom = 2.dp)
                            )
                        }
                        items.forEach { item ->
                            StarXSidebarItemRow(item, selected == item, compactRail) { onSelect(item) }
                        }
                    }
                }
                // Visible scroll affordance if the rail/sidebar ever overflows on shorter viewports
                if (navScrollState.canScrollForward) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .height(22.dp)
                            .background(
                                androidx.compose.ui.graphics.Brush.verticalGradient(
                                    listOf(Color.Transparent, colors.contentSurface.copy(alpha = 0.85f))
                                )
                            ),
                        contentAlignment = Alignment.BottomCenter
                    ) {
                        Text("•••", color = colors.accentOnSurface, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
        // Sticky SYSTEM footer ensures Settings & Devices / Design Lab are ALWAYS reachable!
        Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(if (compactRail) 1.dp else 2.dp)) {
            HorizontalDivider(color = colors.hairline.copy(alpha = 0.7f), modifier = Modifier.padding(vertical = if (compactRail) 3.dp else 4.dp))
            systemDestinations.forEach { item ->
                StarXSidebarItemRow(item, selected == item, compactRail) { onSelect(item) }
            }
        }
    }
}

@Composable
private fun StarXSidebarItemRow(
    item: StarXDestination,
    active: Boolean,
    compactRail: Boolean,
    onClick: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = if (compactRail) 36.dp else 32.dp)
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(if (active) colors.accent.copy(alpha = if (colors.isDark) 0.22f else 0.14f) else Color.Transparent)
            .border(1.dp, if (active) colors.accent.copy(alpha = 0.42f) else Color.Transparent, RoundedCornerShape(StarXRadii.md))
            .clickable(onClick = onClick)
            .padding(horizontal = if (compactRail) 0.dp else 10.dp, vertical = if (compactRail) 2.dp else 4.dp)
            .semantics { contentDescription = item.label },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = if (compactRail) Arrangement.Center else Arrangement.spacedBy(10.dp)
    ) {
        Icon(
            item.icon,
            contentDescription = null,
            tint = if (active) colors.accentOnSurface else colors.textSecondary,
            modifier = Modifier.size(if (compactRail) 17.dp else 18.dp)
        )
        if (!compactRail) {
            Text(
                item.label,
                color = if (active) colors.accentOnSurface else colors.textPrimary,
                fontSize = 13.sp,
                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun StarXCommandPaletteOverlay(
    destinations: List<StarXDestination>,
    snapshot: StarXWorkspaceSnapshot,
    onSearch: (String) -> Unit,
    onSelectDestination: (StarXDestination) -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    var query by remember { mutableStateOf("") }
    Box(
        modifier = Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.56f)).clickable(onClick = onDismiss).padding(top = 84.dp, start = 16.dp, end = 16.dp),
        contentAlignment = Alignment.TopCenter
    ) {
        StarXGlassSurface(
            variant = StarXLiquidVariant.FROSTED,
            shape = RoundedCornerShape(StarXRadii.xl),
            cornerRadiusDp = StarXRadii.xl,
            modifier = Modifier.widthIn(max = 640.dp).fillMaxWidth().clickable(enabled = false) {}
        ) {
            Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = query,
                    onValueChange = {
                        query = it
                        onSearch(it)
                    },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp)) },
                    placeholder = { Text("Jump to module or search workspace…", color = colors.textMuted, fontSize = 13.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                val matchingDest = destinations.filter { query.isBlank() || it.label.contains(query, ignoreCase = true) }
                val shown = matchingDest.take(7)
                shown.forEachIndexed { idx, dest ->
                    val highlighted = idx == 0
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.md))
                            .background(if (highlighted) colors.accent.copy(alpha = if (colors.isDark) 0.16f else 0.10f) else Color.Transparent)
                            .border(1.dp, if (highlighted) colors.accent.copy(alpha = 0.36f) else Color.Transparent, RoundedCornerShape(StarXRadii.md))
                            .clickable { onSelectDestination(dest) }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(dest.icon, contentDescription = null, tint = colors.accentOnSurface, modifier = Modifier.size(17.dp))
                        Text(dest.label, color = colors.textPrimary, fontSize = 13.sp, fontWeight = if (highlighted) FontWeight.SemiBold else FontWeight.Medium)
                        Spacer(Modifier.weight(1f))
                        Text(dest.group.label, color = colors.textSecondary, fontSize = 11.sp)
                    }
                }
                if (matchingDest.size > shown.size) {
                    Text(
                        "Type to filter ${matchingDest.size - shown.size} more modules",
                        color = colors.textMuted,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(horizontal = 6.dp)
                    )
                }
                if (snapshot.searchResults.isNotEmpty()) {
                    Text("Workspace Records", color = colors.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    snapshot.searchResults.take(5).forEach { hit ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.sm)).background(colors.contentSurface.copy(alpha = 0.72f)).padding(10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(hit.title, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                if (hit.subtitle.isNotBlank()) Text(hit.subtitle, color = colors.textSecondary, fontSize = 11.sp)
                            }
                            StarXStatusBadge(formatEnumLabel(hit.type), StarXStatusTone.INFO)
                        }
                    }
                }
                HorizontalDivider(color = colors.hairline.copy(alpha = 0.55f))
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("↑↓ Navigate   •   Enter Open   •   Esc Close", color = colors.textMuted, fontSize = 11.sp)
                    Text("${matchingDest.size} modules", color = colors.textMuted, fontSize = 11.sp)
                }
            }
        }
    }
}
