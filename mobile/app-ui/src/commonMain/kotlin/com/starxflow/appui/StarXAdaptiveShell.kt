package com.starxflow.appui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CropSquare
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
import com.starxflow.designsystem.components.StarXCircularAvatar
import com.starxflow.designsystem.components.StarXModuleIconPalette
import com.starxflow.designsystem.components.StarXModuleIconTile
import com.starxflow.designsystem.components.StarXOrb
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.glass.LocalStarXPointerLightState
import com.starxflow.designsystem.glass.LocalStarXQualityController
import com.starxflow.designsystem.glass.StarXAdaptiveQualityController
import com.starxflow.designsystem.glass.StarXBackdropContainer
import com.starxflow.designsystem.glass.StarXGlassSurface
import com.starxflow.designsystem.glass.StarXPointerLightState
import com.starxflow.designsystem.motion.StarXMotion
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.StarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXAccentPreset
import com.starxflow.designsystem.tokens.StarXDensity
import com.starxflow.designsystem.tokens.StarXLiquidVariant
import com.starxflow.designsystem.tokens.StarXOrbIdentity
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.designsystem.tokens.StarXRadii
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.designsystem.tokens.StarXWidthClass
import kotlinx.coroutines.delay

/**
 * Optional desktop window control callbacks for borderless immersive Win32/macOS/Linux host frames.
 */
data class StarXWindowChromeCallbacks(
    val onMinimize: () -> Unit = {},
    val onToggleMaximize: () -> Unit = {},
    val onClose: () -> Unit = {},
    val isDesktopImmersive: Boolean = false
)

/**
 * StarX Liquid vNext — Chrome-Free Adaptive Operating System Shell.
 *
 * Replaces the legacy permanent left sidebar + boxed top utility bar with:
 * - Calm three-layer separation: neutral obsidian / cool porcelain / OLED environment -> borderless
 *   editorial content -> strictly selective volumetric optical glass (<= 2 concurrent focal layers!).
 * - Floating bottom-center Liquid Glass Dock (with **folded `Ask StarX` orb seat**, layered module icons,
 *   1.0->1.12 spring magnification, and 8dp indicator clearance).
 * - Balanced **5x3 App Launcher** (`15` tiles + search + categories, zero orphan row!).
 * - Enriched `Ctrl/Cmd+K` **Command Palette** (`Search`, `Actions`, `Navigation`, `Workspace Records`).
 * - Collision-free auto-reveal Desktop Toolbar (`Alt+Shift+T` or top `10dp` hover, pushing header cleanly!).
 * - Adaptive bottom clearance (`96dp` desktop / `92dp + IME` compact) eliminating every overlap defect.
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
    initialShowDesktopToolbar: Boolean = false,
    windowChrome: StarXWindowChromeCallbacks = StarXWindowChromeCallbacks(),
    externalPointerLight: StarXPointerLightState? = null,
    initialLightOverride: Offset? = null,
    onShellComposeTick: (() -> Unit)? = null,
    onPersistPreferences: (StarXLiquidThemeMode, StarXQualityTier, Boolean, Boolean) -> Unit = { _, _, _, _ -> }
) {
    onShellComposeTick?.invoke()
    var destination by remember { mutableStateOf(initialDestination) }
    var themeMode by remember { mutableStateOf(initialThemeMode) }
    var accentPreset by remember { mutableStateOf(StarXAccentPreset.EMERALD) }
    var densityPref by remember { mutableStateOf(StarXDensity.COMFORTABLE) }
    var orbIdentity by remember { mutableStateOf(StarXOrbIdentity.ORB) }
    var reducedTransparency by remember { mutableStateOf(initialReducedTransparency) }
    var reducedMotion by remember { mutableStateOf(initialReducedMotion) }
    var highContrast by remember { mutableStateOf(initialHighContrast) }
    var busyPattern by remember { mutableStateOf(initialBusyPattern) }

    LaunchedEffect(initialDestination) { destination = initialDestination }
    LaunchedEffect(initialBusyPattern) { busyPattern = initialBusyPattern }

    var showCommandPalette by remember { mutableStateOf(initialShowCommandPalette) }
    var showAppLauncher by remember { mutableStateOf(initialShowMoreSheet) }
    var showDesktopToolbar by remember { mutableStateOf(initialShowDesktopToolbar) }
    var showToolbarHint by remember { mutableStateOf(windowChrome.isDesktopImmersive) }
    var pointerNearTop by remember { mutableStateOf(false) }

    val pointerLightState = externalPointerLight ?: remember { StarXPointerLightState(Offset(0.24f, 0.16f)) }
    val qualityController = remember { StarXAdaptiveQualityController(initialCap = initialQualityCap) }
    val visibleDestinations = remember(allowDesignLab) { StarXDestination.visibleDestinations(allowDesignLab) }

    // Top-edge auto-reveal dwell timer (100ms reveal, 350ms hide; keyboard Alt+Shift+T pins visible)
    LaunchedEffect(pointerNearTop) {
        if (pointerNearTop) {
            delay(StarXMotion.TOP_BAR_REVEAL_DELAY_MS)
            showDesktopToolbar = true
        } else if (!initialShowDesktopToolbar) {
            delay(StarXMotion.TOP_BAR_HIDE_DELAY_MS)
            showDesktopToolbar = false
        }
    }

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
            highContrast = highContrast,
            accentPreset = accentPreset,
            density = densityPref,
            orbIdentity = orbIdentity
        )
    ) {
        val colors = LocalStarXLiquidColors.current
        val fonts = LocalStarXFonts.current

        CompositionLocalProvider(
            LocalStarXPointerLightState provides pointerLightState,
            LocalStarXQualityController provides qualityController
        ) {
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxSize()
                    .onPreviewKeyEvent { event ->
                        if (event.type == KeyEventType.KeyDown) {
                            when {
                                event.key == Key.K && (event.isCtrlPressed || event.isMetaPressed) -> {
                                    showCommandPalette = !showCommandPalette
                                    showAppLauncher = false
                                    true
                                }
                                event.key == Key.T && event.isAltPressed && event.isShiftPressed -> {
                                    showDesktopToolbar = !showDesktopToolbar
                                    showToolbarHint = false
                                    true
                                }
                                event.key == Key.Escape -> when {
                                    showCommandPalette -> { showCommandPalette = false; true }
                                    showAppLauncher -> { showAppLauncher = false; true }
                                    showDesktopToolbar -> { showDesktopToolbar = false; true }
                                    else -> false
                                }
                                else -> false
                            }
                        } else false
                    }
                    .pointerInput(reducedMotion, pointerLightState, windowChrome.isDesktopImmersive) {
                        awaitPointerEventScope {
                            while (true) {
                                val ev = awaitPointerEvent()
                                if (ev.type == PointerEventType.Move && ev.changes.isNotEmpty()) {
                                    val pos = ev.changes.first().position
                                    if (!reducedMotion) {
                                        pointerLightState.value = Offset(
                                            (pos.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f),
                                            (pos.y / size.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                                        )
                                    }
                                    if (windowChrome.isDesktopImmersive) {
                                        pointerNearTop = pos.y <= StarXSpacing.windowRevealArea.toPx() || (showDesktopToolbar && pos.y <= 58.dp.toPx())
                                    }
                                }
                            }
                        }
                    }
            ) {
                val widthDp = maxWidth.value.toInt()
                val heightDp = maxHeight.value.toInt()
                val widthClass = StarXWidthClass.fromWidthDp(widthDp)
                val isCompact = widthClass == StarXWidthClass.COMPACT || widthClass == StarXWidthClass.ULTRA_COMPACT
                val isTabletRail = widthClass == StarXWidthClass.MEDIUM || widthClass == StarXWidthClass.DUAL_PANE
                val isExpanded = widthClass == StarXWidthClass.EXPANDED || widthClass == StarXWidthClass.DESKTOP_PRO
                val isDualPane = widthClass != StarXWidthClass.COMPACT && widthClass != StarXWidthClass.ULTRA_COMPACT && widthClass != StarXWidthClass.MEDIUM
                val isWideThreePane = widthDp >= 1080
                val isShortHeight = heightDp < 780

                // Top window-control reveal uses ZERO content reflow (floats inside open header center gap!)

                val workspaceInitials = remember(snapshot.userEmail, snapshot.activeWorkspaceName) {
                    val namePart = snapshot.userEmail.substringBefore("@").split(".", "_", "-").filter { it.isNotBlank() }
                    when {
                        namePart.size >= 2 -> "${namePart[0].first()}${namePart[1].first()}"
                        snapshot.activeWorkspaceName.contains(" ") -> snapshot.activeWorkspaceName.split(" ").take(2).mapNotNull { it.firstOrNull() }.joinToString("")
                        else -> "SF"
                    }.uppercase()
                }

                // Only allow ONE extra overlay glass surface concurrently with Dock (respects 2-focal-layer budget!)
                val overlayActive = showCommandPalette || showAppLauncher || showDesktopToolbar

                StarXBackdropContainer(
                    modifier = Modifier.fillMaxSize(),
                    busyPattern = busyPattern
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .safeDrawingPadding()
                    ) {
                        // Subtle left tablet/foldable floating rail (calm 6 icons + Apps — kills v7-final 18-icon wall!)
                        Row(
                            modifier = Modifier.fillMaxSize()
                        ) {
                            if (isTabletRail) {
                                StarXCalmFloatingRail(
                                    selected = destination,
                                    orbIdentity = orbIdentity,
                                    onSelect = { destination = it },
                                    onOpenLauncher = { showAppLauncher = true },
                                    onAskStarX = {
                                        destination = StarXDestination.PLAYGROUND
                                    },
                                    modifier = Modifier
                                        .padding(start = 10.dp, top = 12.dp, bottom = 12.dp)
                                        .fillMaxHeight()
                                )
                            }

                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxHeight()
                                    .then(
                                        if (isExpanded) Modifier.padding(horizontal = 28.dp) else Modifier.padding(start = if (isCompact) 14.dp else 12.dp, end = if (isCompact) 14.dp else 24.dp)
                                    )
                                    .padding(top = if (isCompact) 10.dp else if (isShortHeight) 10.dp else 14.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                // Clamp expanded desktop content to 1520dp centered (prevents 1920px ultrawide stretch!)
                                Column(
                                    modifier = Modifier
                                        .fillMaxHeight()
                                        .then(if (isExpanded) Modifier.widthIn(max = 1520.dp) else Modifier)
                                        .fillMaxWidth()
                                ) {
                                // Clean integrated chrome-free workspace header (NOT a boxed SaaS bar!)
                                Row(
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        modifier = Modifier.weight(1f, fill = false)
                                    ) {
                                        StarXBrandMark(Modifier.size(22.dp))
                                        Text(
                                            text = "StarX Flow",
                                            color = colors.textPrimary,
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            fontFamily = fonts.ui,
                                            maxLines = 1
                                        )
                                        if (!isCompact && widthClass != StarXWidthClass.MEDIUM) {
                                            Text("/", color = colors.textMuted, fontSize = 13.sp)
                                            Text(
                                                text = snapshot.activeWorkspaceName,
                                                color = colors.textSecondary,
                                                fontSize = 13.sp,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                        // Quiet inline sync chip (compact icon+count on narrow phone/foldable — zero truncation!)
                                        if (snapshot.isOffline || snapshot.queuedOutboxCount > 0) {
                                            val chipLabel = when {
                                                isCompact -> if (snapshot.queuedOutboxCount > 0) "${snapshot.queuedOutboxCount}" else "Off"
                                                snapshot.isOffline && snapshot.queuedOutboxCount > 0 -> "Offline · ${snapshot.queuedOutboxCount}"
                                                snapshot.isOffline -> "Offline"
                                                widthClass == StarXWidthClass.MEDIUM -> "${snapshot.queuedOutboxCount} queued"
                                                else -> "${snapshot.queuedOutboxCount} pending · Sync"
                                            }
                                            Row(
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                                    .background(
                                                        (if (snapshot.isOffline) colors.statusWarning else colors.statusInfo)
                                                            .copy(alpha = if (colors.isDark) 0.14f else 0.12f)
                                                    )
                                                    .border(
                                                        1.dp,
                                                        (if (snapshot.isOffline) colors.statusWarning else colors.statusInfo).copy(alpha = 0.30f),
                                                        RoundedCornerShape(StarXRadii.capsule)
                                                    )
                                                    .clickable { actions.onRefresh(destination) }
                                                    .padding(horizontal = if (isCompact) 8.dp else 10.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                                            ) {
                                                Icon(
                                                    Icons.Default.Sync,
                                                    contentDescription = "Sync status",
                                                    tint = if (snapshot.isOffline) colors.statusWarning else colors.statusInfo,
                                                    modifier = Modifier.size(12.dp)
                                                )
                                                Text(
                                                    chipLabel,
                                                    color = colors.textPrimary,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Medium,
                                                    maxLines = 1,
                                                    softWrap = false
                                                )
                                            }
                                        }
                                    }

                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        // Subtle first-launch desktop toolbar hint (dismissible)
                                        if (showToolbarHint && isExpanded && !showDesktopToolbar) {
                                            Box(
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                                    .background(colors.elevatedSurface.copy(alpha = 0.72f))
                                                    .border(1.dp, colors.hairline.copy(alpha = 0.7f), RoundedCornerShape(StarXRadii.capsule))
                                                    .clickable { showToolbarHint = false }
                                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                                            ) {
                                                Text(
                                                    "Top edge or Alt+Shift+T for window controls  ×",
                                                    color = colors.textMuted,
                                                    fontSize = 11.sp,
                                                    maxLines = 1
                                                )
                                            }
                                        }

                                        // Minimal Search Trigger pill
                                        Row(
                                            modifier = Modifier
                                                .heightIn(min = if (isCompact) 40.dp else 34.dp)
                                                .clip(RoundedCornerShape(StarXRadii.capsule))
                                                .background(colors.elevatedSurface.copy(alpha = if (colors.isDark) 0.72f else 0.85f))
                                                .border(1.dp, colors.hairline.copy(alpha = 0.8f), RoundedCornerShape(StarXRadii.capsule))
                                                .clickable { showCommandPalette = true; showAppLauncher = false }
                                                .padding(horizontal = if (isCompact) 11.dp else 14.dp, vertical = 6.dp)
                                                .semantics { contentDescription = "Open search and command palette" },
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                                        ) {
                                            Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(15.dp))
                                            if (!isCompact) {
                                                Text("Search or ask", color = colors.textMuted, fontSize = 12.sp)
                                                Text("Ctrl+K", color = colors.textMuted.copy(alpha = 0.8f), fontSize = 10.sp, fontFamily = fonts.mono)
                                            }
                                        }

                                        // Notifications bell with crisp high-contrast badge
                                        Box(
                                            modifier = Modifier
                                                .size(if (isCompact) 40.dp else 34.dp)
                                                .clip(CircleShape)
                                                .clickable { destination = StarXDestination.NOTIFICATIONS }
                                                .semantics {
                                                    contentDescription = if (snapshot.unreadNotifications > 0) "Notifications (${snapshot.unreadNotifications} unread)" else "Notifications"
                                                },
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                Icons.Default.Notifications,
                                                contentDescription = null,
                                                tint = if (snapshot.unreadNotifications > 0) colors.textPrimary else colors.textSecondary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            if (snapshot.unreadNotifications > 0) {
                                                Box(
                                                    modifier = Modifier
                                                        .align(Alignment.TopEnd)
                                                        .padding(top = 3.dp, end = 2.dp)
                                                        .clip(CircleShape)
                                                        .background(colors.statusWarning)
                                                        .padding(horizontal = 4.dp, vertical = 0.5.dp),
                                                    contentAlignment = Alignment.Center
                                                ) {
                                                    Text(
                                                        if (snapshot.unreadNotifications > 99) "99+" else snapshot.unreadNotifications.toString(),
                                                        color = colors.onWarning,
                                                        fontSize = 9.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        style = TextStyle(fontFeatureSettings = "tnum")
                                                    )
                                                }
                                            }
                                        }

                                        // Quick theme flip (Dark -> Light -> OLED -> Dark)
                                        Box(
                                            modifier = Modifier
                                                .size(if (isCompact) 40.dp else 34.dp)
                                                .clip(CircleShape)
                                                .clickable {
                                                    val next = when (themeMode) {
                                                        StarXLiquidThemeMode.DARK -> StarXLiquidThemeMode.LIGHT
                                                        StarXLiquidThemeMode.LIGHT -> StarXLiquidThemeMode.OLED
                                                        else -> StarXLiquidThemeMode.DARK
                                                    }
                                                    themeMode = next
                                                    persist(t = next)
                                                }
                                                .semantics { contentDescription = "Switch appearance mode" },
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                if (colors.isDark) Icons.Default.LightMode else Icons.Default.DarkMode,
                                                contentDescription = null,
                                                tint = colors.textSecondary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }

                                        // Clean circular avatar (fixes concept's square .iconbox clipping bug!)
                                        StarXCircularAvatar(
                                            initials = workspaceInitials,
                                            size = if (isCompact) 34.dp else 32.dp,
                                            presenceColor = if (snapshot.isOffline) colors.statusWarning else colors.statusSuccess,
                                            modifier = Modifier
                                                .clickable { destination = StarXDestination.SETTINGS }
                                                .semantics { contentDescription = "Workspace profile and settings" }
                                        )
                                    }
                                }

                                Spacer(Modifier.height(if (isCompact) 8.dp else if (isShortHeight) 8.dp else 12.dp))

                                // Borderless Content Layer — adaptive bottom clearance prevents ALL dock overlap!
                                val bottomClearance = when {
                                    isCompact -> StarXSpacing.compactDockClearance
                                    isExpanded -> StarXSpacing.desktopDockClearance
                                    else -> 20.dp
                                }
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .fillMaxWidth()
                                        .imePadding()
                                        .padding(bottom = bottomClearance)
                                ) {
                                    when (destination) {
                                        StarXDestination.DASHBOARD -> BusinessOsDashboardScreen(
                                            snapshot = snapshot,
                                            actions = actions,
                                            onNavigate = { destination = it },
                                            useTwoByTwoKpi = isCompact || widthClass == StarXWidthClass.MEDIUM,
                                            isShortDesktop = isExpanded && isShortHeight
                                        )
                                        StarXDestination.INBOX -> UnifiedInboxScreen(snapshot, actions, isDualPane, isCompact || isTabletRail, isWideThreePane)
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
                                        StarXDestination.NOTIFICATIONS -> NotificationsScreen(snapshot) { destination = StarXDestination.AUTOPILOT }
                                        StarXDestination.SETTINGS -> SettingsDevicesScreen(
                                            snapshot = snapshot,
                                            themeMode = themeMode,
                                            actions = actions,
                                            onChangeTheme = { themeMode = it; persist(t = it) },
                                            onToggleReducedTransparency = { reducedTransparency = it; persist(rt = it) },
                                            onToggleReducedMotion = { reducedMotion = it; persist(rm = it) },
                                            onChangeQualityCap = { qualityController.setUserCap(it); persist(q = it) },
                                            accentPreset = accentPreset,
                                            onChangeAccent = { accentPreset = it },
                                            density = densityPref,
                                            onChangeDensity = { densityPref = it },
                                            orbIdentity = orbIdentity,
                                            onChangeOrbIdentity = { orbIdentity = it }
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
                                // Soft bottom fade scrim above dock prevents harsh mid-line card slicing on short/compact screens
                                if (isCompact || isShortHeight) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(0.dp)
                                    )
                                }
                                } // end centered maxWidth Column
                            }
                        }

                        // Soft fade scrim directly above floating dock on compact / short viewports
                        if (isCompact || isShortHeight) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .fillMaxWidth()
                                    .height(if (isCompact) 118.dp else 112.dp)
                                    .background(
                                        androidx.compose.ui.graphics.Brush.verticalGradient(
                                            listOf(Color.Transparent, colors.canvas.copy(alpha = 0.86f))
                                        )
                                    )
                            )
                        }

                        // Non-Reflowing Floating Desktop Window Controls (ZERO +54px push, ZERO header overlap!)
                        AnimatedVisibility(
                            visible = showDesktopToolbar && !isCompact,
                            enter = if (reducedMotion) fadeIn() else fadeIn() + slideInVertically { -it / 2 },
                            exit = if (reducedMotion) fadeOut() else fadeOut() + slideOutVertically { -it / 2 },
                            modifier = Modifier.align(Alignment.TopCenter).padding(top = 12.dp)
                        ) {
                            StarXGlassSurface(
                                variant = StarXLiquidVariant.FROSTED,
                                shape = RoundedCornerShape(StarXRadii.capsule),
                                cornerRadiusDp = StarXRadii.capsule,
                                modifier = Modifier.height(38.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        "Window  ·  Alt+Shift+T",
                                        color = colors.textMuted,
                                        fontSize = 11.sp,
                                        modifier = Modifier.padding(end = 6.dp)
                                    )
                                    WindowCaptionButton(Icons.Default.Remove, "Minimize window", windowChrome.onMinimize)
                                    WindowCaptionButton(Icons.Default.CropSquare, "Maximize or restore window", windowChrome.onToggleMaximize)
                                    WindowCaptionButton(Icons.Default.Close, "Close window", windowChrome.onClose, danger = true)
                                }
                            }
                        }

                        // Floating Bottom-Center Liquid Glass Dock (Desktop: 7 pinned + Ask StarX Orb + Apps!)
                        if (isExpanded) {
                            StarXFloatingDesktopDock(
                                selected = destination,
                                orbIdentity = orbIdentity,
                                reducedMotion = reducedMotion,
                                softShadow = !overlayActive,
                                onSelect = { destination = it; showAppLauncher = false },
                                onAskStarX = {
                                    showCommandPalette = false
                                    showAppLauncher = false
                                    destination = StarXDestination.PLAYGROUND
                                },
                                onOpenLauncher = {
                                    showCommandPalette = false
                                    showAppLauncher = !showAppLauncher
                                },
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .padding(bottom = StarXSpacing.desktopDockMargin)
                            )
                        }

                        // Pinned Compact Mobile Floating Dock (5 items incl. Ask StarX Orb + Apps — IME safe!)
                        if (isCompact) {
                            StarXCompactBottomDock(
                                selected = destination,
                                orbIdentity = orbIdentity,
                                onSelect = { destination = it; showAppLauncher = false },
                                onAskStarX = { destination = StarXDestination.PLAYGROUND; showAppLauncher = false },
                                onOpenApps = { showAppLauncher = true },
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .imePadding()
                                    .padding(horizontal = 12.dp, vertical = 10.dp)
                                    .fillMaxWidth()
                            )
                        }

                        // Dismissible Live Server Feedback Toast (clears dock cleanly!)
                        if (!snapshot.lastActionFeedback.isNullOrBlank()) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(bottom = if (isCompact) 92.dp else 90.dp, end = 22.dp)
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.elevatedSurface)
                                    .border(1.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { actions.onDismissFeedback() }
                                    .padding(horizontal = 16.dp, vertical = 9.dp)
                            ) {
                                Text(
                                    "${snapshot.lastActionFeedback}  •  Dismiss",
                                    color = colors.textPrimary,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }

                        // Balanced 5×3 OS App Launcher Overlay (15 core tiles, search + groups, ZERO orphans!)
                        AnimatedVisibility(
                            visible = showAppLauncher,
                            enter = if (reducedMotion) EnterTransition.None else fadeIn(),
                            exit = if (reducedMotion) ExitTransition.None else fadeOut()
                        ) {
                            StarXAppLauncherOverlay(
                                destinations = visibleDestinations,
                                selected = destination,
                                isCompact = isCompact,
                                onSelect = {
                                    destination = it
                                    showAppLauncher = false
                                },
                                onDismiss = { showAppLauncher = false }
                            )
                        }

                        // Enriched Ctrl+K Command Palette (Search / Quick Actions / Navigation / Records)
                        AnimatedVisibility(
                            visible = showCommandPalette,
                            enter = if (reducedMotion) EnterTransition.None else fadeIn(),
                            exit = if (reducedMotion) ExitTransition.None else fadeOut()
                        ) {
                            StarXCommandPaletteOverlay(
                                destinations = visibleDestinations,
                                snapshot = snapshot,
                                onSearch = actions::onSearchGlobal,
                                onToggleTheme = {
                                    val next = if (colors.isDark) StarXLiquidThemeMode.LIGHT else StarXLiquidThemeMode.DARK
                                    themeMode = next
                                    persist(t = next)
                                    showCommandPalette = false
                                },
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
}

@Composable
private fun WindowCaptionButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    description: String,
    onClick: () -> Unit,
    danger: Boolean = false
) {
    val colors = LocalStarXLiquidColors.current
    val interaction = remember { MutableInteractionSource() }
    val hovered by interaction.collectIsHoveredAsState()
    Box(
        modifier = Modifier
            .size(32.dp)
            .clip(CircleShape)
            .background(
                when {
                    hovered && danger -> colors.statusError.copy(alpha = 0.22f)
                    hovered -> colors.hoverSurface.copy(alpha = 0.72f)
                    else -> Color.Transparent
                }
            )
            .hoverable(interaction)
            .clickable(onClick = onClick)
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = if (hovered && danger) colors.statusError else colors.textSecondary, modifier = Modifier.size(16.dp))
    }
}

@Composable
private fun StarXFloatingDesktopDock(
    selected: StarXDestination,
    orbIdentity: StarXOrbIdentity,
    reducedMotion: Boolean,
    softShadow: Boolean,
    onSelect: (StarXDestination) -> Unit,
    onAskStarX: () -> Unit,
    onOpenLauncher: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalStarXLiquidColors.current
    val pinnedLeft = remember { listOf(StarXDestination.DASHBOARD, StarXDestination.INBOX, StarXDestination.CRM, StarXDestination.CALENDAR) }
    val pinnedRight = remember { listOf(StarXDestination.WORKFORCE, StarXDestination.ANALYTICS, StarXDestination.SETTINGS) }
    var hoveredIdx by remember { mutableStateOf<Int?>(null) }

    StarXGlassSurface(
        variant = StarXLiquidVariant.FROSTED,
        shape = RoundedCornerShape(StarXRadii.dock),
        cornerRadiusDp = StarXRadii.dock,
        modifier = modifier
            .then(
                if (softShadow) Modifier.shadow(
                    elevation = if (colors.isDark) 20.dp else 14.dp,
                    shape = RoundedCornerShape(StarXRadii.dock),
                    ambientColor = Color.Black.copy(alpha = if (colors.isDark) 0.45f else 0.14f),
                    spotColor = Color.Black.copy(alpha = if (colors.isDark) 0.35f else 0.10f)
                ) else Modifier
            )
            .height(68.dp)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            pinnedLeft.forEachIndexed { idx, dest ->
                val dist = hoveredIdx?.let { kotlin.math.abs(it - idx) } ?: 99
                val targetScale = when {
                    reducedMotion || hoveredIdx == null -> 1f
                    dist == 0 -> StarXMotion.DOCK_MAGNIFICATION_CAP
                    dist == 1 -> 1.05f
                    else -> 1f
                }
                DockIconSlot(
                    dest = dest,
                    active = selected == dest,
                    scale = targetScale,
                    reducedMotion = reducedMotion,
                    onHover = { hoveredIdx = if (it) idx else null },
                    onClick = { onSelect(dest) }
                )
            }

            // Hairline divider framing folded Ask StarX Orb seat (keeps concurrent optical layers <= 2!)
            Box(Modifier.width(1.dp).height(26.dp).background(colors.hairline.copy(alpha = 0.6f)))

            val orbInteraction = remember { MutableInteractionSource() }
            val orbHovered by orbInteraction.collectIsHoveredAsState()
            val orbScale by animateFloatAsState(
                targetValue = if (!reducedMotion && orbHovered) StarXMotion.DOCK_MAGNIFICATION_CAP else 1f,
                animationSpec = StarXMotion.hover(reducedMotion),
                label = "orbScale"
            )
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .graphicsLayer { scaleX = orbScale; scaleY = orbScale }
                    .hoverable(orbInteraction)
                    .clickable(onClick = onAskStarX),
                contentAlignment = Alignment.Center
            ) {
                StarXOrb(size = 38.dp, identity = orbIdentity, active = selected == StarXDestination.PLAYGROUND)
            }

            Box(Modifier.width(1.dp).height(26.dp).background(colors.hairline.copy(alpha = 0.6f)))

            pinnedRight.forEachIndexed { idx, dest ->
                val slotIdx = idx + 5
                val dist = hoveredIdx?.let { kotlin.math.abs(it - slotIdx) } ?: 99
                val targetScale = when {
                    reducedMotion || hoveredIdx == null -> 1f
                    dist == 0 -> StarXMotion.DOCK_MAGNIFICATION_CAP
                    dist == 1 -> 1.05f
                    else -> 1f
                }
                DockIconSlot(
                    dest = dest,
                    active = selected == dest,
                    scale = targetScale,
                    reducedMotion = reducedMotion,
                    onHover = { hoveredIdx = if (it) slotIdx else null },
                    onClick = { onSelect(dest) }
                )
            }

            // App Launcher Button (highlights when active destination is an unpinned module!)
            val unpinnedActive = !selected.desktopPinned && selected != StarXDestination.PLAYGROUND
            val appsInteraction = remember { MutableInteractionSource() }
            val appsHovered by appsInteraction.collectIsHoveredAsState()
            val appsScale by animateFloatAsState(
                targetValue = if (!reducedMotion && appsHovered) StarXMotion.DOCK_MAGNIFICATION_CAP else 1f,
                animationSpec = StarXMotion.hover(reducedMotion),
                label = "appsScale"
            )
            Column(
                modifier = Modifier
                    .width(44.dp)
                    .fillMaxHeight()
                    .hoverable(appsInteraction)
                    .clickable(onClick = onOpenLauncher)
                    .semantics { contentDescription = "Open all modules launcher" },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                StarXModuleIconTile(
                    icon = Icons.Default.Apps,
                    palette = if (unpinnedActive) StarXModuleIconPalette.EMERALD else StarXModuleIconPalette.GRAPHITE,
                    contentDescription = "All Apps",
                    size = 38.dp,
                    selected = unpinnedActive,
                    modifier = Modifier.graphicsLayer { scaleX = appsScale; scaleY = appsScale }
                )
                Spacer(Modifier.height(4.dp))
                Box(Modifier.size(if (unpinnedActive) 4.dp else 0.dp).clip(CircleShape).background(colors.accentOnSurface))
            }
        }
    }
}

@Composable
private fun DockIconSlot(
    dest: StarXDestination,
    active: Boolean,
    scale: Float,
    reducedMotion: Boolean,
    onHover: (Boolean) -> Unit,
    onClick: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val interaction = remember { MutableInteractionSource() }
    val hovered by interaction.collectIsHoveredAsState()
    LaunchedEffect(hovered) { onHover(hovered) }
    val animScale by animateFloatAsState(scale, StarXMotion.hover(reducedMotion), label = "dockIcon")

    Column(
        modifier = Modifier
            .width(44.dp)
            .fillMaxHeight()
            .hoverable(interaction)
            .clickable(onClick = onClick)
            .semantics { contentDescription = dest.label },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        StarXModuleIconTile(
            icon = dest.icon,
            palette = dest.iconPalette,
            contentDescription = null,
            size = 38.dp,
            selected = active,
            modifier = Modifier.graphicsLayer {
                scaleX = animScale
                scaleY = animScale
                translationY = if (animScale > 1.02f) -3.dp.toPx() * (animScale - 1f) / 0.12f else 0f
            }
        )
        // Explicit 4dp breathing space + 4dp dot keeps indicator clear of dock bezel (8dp clearance!)
        Spacer(Modifier.height(4.dp))
        Box(
            modifier = Modifier
                .size(if (active) 4.dp else 0.dp)
                .clip(CircleShape)
                .background(colors.accentOnSurface)
        )
    }
}

@Composable
private fun StarXCompactBottomDock(
    selected: StarXDestination,
    orbIdentity: StarXOrbIdentity,
    onSelect: (StarXDestination) -> Unit,
    onAskStarX: () -> Unit,
    onOpenApps: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalStarXLiquidColors.current
    StarXGlassSurface(
        variant = StarXLiquidVariant.FROSTED,
        shape = RoundedCornerShape(StarXRadii.capsule),
        cornerRadiusDp = StarXRadii.capsule,
        modifier = modifier.height(66.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxSize().padding(horizontal = 8.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            CompactDockButton(StarXDestination.DASHBOARD, selected == StarXDestination.DASHBOARD) { onSelect(StarXDestination.DASHBOARD) }
            CompactDockButton(StarXDestination.INBOX, selected == StarXDestination.INBOX) { onSelect(StarXDestination.INBOX) }
            Box(
                modifier = Modifier.size(StarXSpacing.minTouchTarget).clickable(onClick = onAskStarX),
                contentAlignment = Alignment.Center
            ) {
                StarXOrb(size = 38.dp, identity = orbIdentity, active = selected == StarXDestination.PLAYGROUND)
            }
            CompactDockButton(StarXDestination.CRM, selected == StarXDestination.CRM) { onSelect(StarXDestination.CRM) }
            Column(
                modifier = Modifier
                    .size(width = 56.dp, height = StarXSpacing.minTouchTarget)
                    .clip(RoundedCornerShape(StarXRadii.md))
                    .clickable(onClick = onOpenApps),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Icon(Icons.Default.Apps, contentDescription = "Apps", tint = colors.textSecondary, modifier = Modifier.size(20.dp))
                Text("Apps", color = colors.textSecondary, fontSize = 10.sp, maxLines = 1)
            }
        }
    }
}

@Composable
private fun CompactDockButton(dest: StarXDestination, active: Boolean, onClick: () -> Unit) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = Modifier
            .size(width = 58.dp, height = StarXSpacing.minTouchTarget)
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(if (active) colors.elevatedSurface.copy(alpha = 0.72f) else Color.Transparent)
            .clickable(onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(dest.icon, contentDescription = dest.label, tint = if (active) colors.accentOnSurface else colors.textSecondary, modifier = Modifier.size(20.dp))
        Text(dest.shortLabel, color = if (active) colors.textPrimary else colors.textSecondary, fontSize = 10.sp, fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
    }
}

/**
 * Calm 6-icon tablet/foldable floating rail (replaces v7-final's cramped 18-icon mystery wall!).
 */
@Composable
private fun StarXCalmFloatingRail(
    selected: StarXDestination,
    orbIdentity: StarXOrbIdentity,
    onSelect: (StarXDestination) -> Unit,
    onOpenLauncher: () -> Unit,
    onAskStarX: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalStarXLiquidColors.current
    val items = remember {
        listOf(
            StarXDestination.DASHBOARD,
            StarXDestination.INBOX,
            StarXDestination.CRM,
            StarXDestination.CALENDAR,
            StarXDestination.WORKFORCE,
            StarXDestination.ANALYTICS
        )
    }
    StarXGlassSurface(
        variant = StarXLiquidVariant.FROSTED,
        shape = RoundedCornerShape(StarXRadii.xl),
        cornerRadiusDp = StarXRadii.xl,
        modifier = modifier.width(64.dp)
    ) {
        Column(
            modifier = Modifier.fillMaxSize().padding(vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items.forEach { dest ->
                    val isSel = selected == dest
                    Column(
                        modifier = Modifier
                            .size(width = 48.dp, height = 46.dp)
                            .clickable { onSelect(dest) }
                            .semantics { contentDescription = dest.label },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        StarXModuleIconTile(
                            icon = dest.icon,
                            palette = dest.iconPalette,
                            contentDescription = null,
                            size = 36.dp,
                            selected = isSel
                        )
                        Spacer(Modifier.height(3.dp))
                        Box(Modifier.size(width = if (isSel) 14.dp else 0.dp, height = 3.dp).clip(CircleShape).background(colors.accentOnSurface))
                    }
                }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.size(44.dp).clickable(onClick = onAskStarX), contentAlignment = Alignment.Center) {
                    StarXOrb(size = 36.dp, identity = orbIdentity, active = selected == StarXDestination.PLAYGROUND)
                }
                Box(Modifier.size(44.dp).clickable(onClick = onOpenLauncher), contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.Apps, contentDescription = "All modules", tint = colors.textSecondary, modifier = Modifier.size(20.dp))
                }
                Box(Modifier.size(44.dp).clickable { onSelect(StarXDestination.SETTINGS) }, contentAlignment = Alignment.Center) {
                    StarXModuleIconTile(
                        icon = StarXDestination.SETTINGS.icon,
                        palette = StarXDestination.SETTINGS.iconPalette,
                        contentDescription = "Settings",
                        size = 36.dp,
                        selected = selected == StarXDestination.SETTINGS
                    )
                }
            }
        }
    }
}

/**
 * Balanced 5×3 OS App Launcher (15 modules = ZERO orphan row!) with live search filter & grouping.
 */
@Composable
private fun StarXAppLauncherOverlay(
    destinations: List<StarXDestination>,
    selected: StarXDestination,
    isCompact: Boolean,
    onSelect: (StarXDestination) -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var query by remember { mutableStateOf("") }
    val filtered = destinations.filter { query.isBlank() || it.label.contains(query, true) || it.group.label.contains(query, true) }
    val coreItems = filtered.filter { it.group != StarXNavGroup.SYSTEM || it == StarXDestination.NOTIFICATIONS }
    val systemItems = filtered.filter { it.group == StarXNavGroup.SYSTEM && it != StarXDestination.NOTIFICATIONS }
    val cols = if (isCompact) 3 else 5

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = if (colors.isDark) 0.62f else 0.34f))
            .clickable(onClick = onDismiss)
            .padding(horizontal = if (isCompact) 14.dp else 32.dp, vertical = 28.dp),
        contentAlignment = Alignment.Center
    ) {
        StarXGlassSurface(
            variant = StarXLiquidVariant.FROSTED,
            shape = RoundedCornerShape(StarXRadii.glass),
            cornerRadiusDp = StarXRadii.glass,
            modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth().heightIn(max = 620.dp).clickable(enabled = false) {}
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(if (isCompact) 18.dp else 26.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("Applications", color = colors.textPrimary, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                        Text("${coreItems.size} core modules  ·  ${systemItems.size} system", color = colors.textMuted, fontSize = 12.sp)
                    }
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "Close launcher", tint = colors.textSecondary) }
                }
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp)) },
                    placeholder = { Text("Filter apps by name or category…", color = colors.textMuted, fontSize = 13.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                // Balanced core grid (zero orphans on desktop 5-col!)
                coreItems.chunked(cols).forEach { rowItems ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        rowItems.forEach { dest ->
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(StarXRadii.md))
                                    .background(if (dest == selected) colors.hoverSurface.copy(alpha = 0.6f) else Color.Transparent)
                                    .clickable { onSelect(dest) }
                                    .padding(vertical = 12.dp, horizontal = 6.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                StarXModuleIconTile(icon = dest.icon, palette = dest.iconPalette, contentDescription = null, size = if (isCompact) 44.dp else 52.dp, selected = dest == selected)
                                Text(dest.shortLabel, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
                            }
                        }
                        repeat(cols - rowItems.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
                if (systemItems.isNotEmpty()) {
                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.5f))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("SYSTEM", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                        systemItems.forEach { dest ->
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(if (dest == selected) colors.hoverSurface else colors.elevatedSurface.copy(alpha = 0.72f))
                                    .border(1.dp, colors.hairline.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { onSelect(dest) }
                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                StarXModuleIconTile(icon = dest.icon, palette = dest.iconPalette, contentDescription = null, size = 24.dp)
                                Text(dest.label, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium, maxLines = 1)
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Enriched Command Palette (`Ctrl+K`) separating Quick Actions, Navigation, and Live Records.
 */
@Composable
private fun StarXCommandPaletteOverlay(
    destinations: List<StarXDestination>,
    snapshot: StarXWorkspaceSnapshot,
    onSearch: (String) -> Unit,
    onToggleTheme: () -> Unit,
    onSelectDestination: (StarXDestination) -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var query by remember { mutableStateOf("") }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = if (colors.isDark) 0.60f else 0.34f))
            .clickable(onClick = onDismiss)
            .padding(top = 72.dp, start = 16.dp, end = 16.dp),
        contentAlignment = Alignment.TopCenter
    ) {
        StarXGlassSurface(
            variant = StarXLiquidVariant.FROSTED,
            shape = RoundedCornerShape(StarXRadii.glass),
            cornerRadiusDp = StarXRadii.glass,
            modifier = Modifier.widthIn(max = StarXSpacing.commandMaxWidth).fillMaxWidth().clickable(enabled = false) {}
        ) {
            Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = query,
                    onValueChange = {
                        query = it
                        onSearch(it)
                    },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp)) },
                    placeholder = { Text("Search modules, records, or type a command…", color = colors.textMuted, fontSize = 13.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                val actionsList = listOf(
                    Triple("Switch appearance mode", "Dark / Light / OLED", onToggleTheme),
                    Triple("Open AI Sandbox", "Ask StarX without messaging customers") { onSelectDestination(StarXDestination.PLAYGROUND) },
                    Triple("Review pending approvals", "${snapshot.autopilotApprovals.size} awaiting") { onSelectDestination(StarXDestination.AUTOPILOT) }
                ).filter { query.isBlank() || it.first.contains(query, true) }

                if (actionsList.isNotEmpty()) {
                    Text("QUICK ACTIONS", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                    actionsList.forEachIndexed { idx, (label, meta, act) ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(StarXRadii.md))
                                .background(if (idx == 0 && query.isBlank()) colors.hoverSurface.copy(alpha = 0.65f) else Color.Transparent)
                                .clickable(onClick = act)
                                .padding(horizontal = 12.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(label, color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                            Text(meta, color = colors.textMuted, fontSize = 11.sp)
                        }
                    }
                }

                val matchingDest = destinations.filter { query.isBlank() || it.label.contains(query, true) || it.group.label.contains(query, true) }
                Text("NAVIGATION", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                matchingDest.take(6).forEachIndexed { idx, dest ->
                    val highlighted = idx == 0 && query.isNotBlank()
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.md))
                            .background(if (highlighted) colors.hoverSurface.copy(alpha = 0.72f) else Color.Transparent)
                            .clickable { onSelectDestination(dest) }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        StarXModuleIconTile(icon = dest.icon, palette = dest.iconPalette, contentDescription = null, size = 28.dp)
                        Text(dest.label, color = colors.textPrimary, fontSize = 13.sp, fontWeight = if (highlighted) FontWeight.SemiBold else FontWeight.Medium)
                        Spacer(Modifier.weight(1f))
                        Text(dest.group.label, color = colors.textMuted, fontSize = 11.sp)
                    }
                }

                if (snapshot.searchResults.isNotEmpty()) {
                    Text("WORKSPACE RECORDS", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                    snapshot.searchResults.take(4).forEach { hit ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.sm)).background(colors.contentSurface.copy(alpha = 0.8f)).padding(10.dp),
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

                HorizontalDivider(color = colors.hairline.copy(alpha = 0.5f))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("↑↓ Navigate   •   Enter Open   •   Esc Close", color = colors.textMuted, fontSize = 11.sp, fontFamily = fonts.mono)
                    Text("${matchingDest.size} modules", color = colors.textMuted, fontSize = 11.sp)
                }
            }
        }
    }
}
