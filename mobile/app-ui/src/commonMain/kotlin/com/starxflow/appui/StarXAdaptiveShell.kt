package com.starxflow.appui

import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material.icons.automirrored.filled.OpenInNew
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
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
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
import com.starxflow.designsystem.components.StarXIntelligenceCore
import com.starxflow.designsystem.components.StarXSculptedIconId
import com.starxflow.designsystem.components.StarXSculptedModuleIcon
import com.starxflow.designsystem.components.StarXStatusBadge
import com.starxflow.designsystem.components.StarXStatusTone
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.glass.LocalStarXLiveContentLayer
import com.starxflow.designsystem.glass.LocalStarXPointerLightState
import com.starxflow.designsystem.glass.LocalStarXQualityController
import com.starxflow.designsystem.glass.StarXAdaptiveQualityController
import com.starxflow.designsystem.glass.StarXBackdropContainer
import com.starxflow.designsystem.glass.StarXGlassSurface
import com.starxflow.designsystem.glass.StarXLiveContentHost
import com.starxflow.designsystem.glass.StarXPointerLightState
import com.starxflow.designsystem.glass.rememberStarXLiveContentLayer
import com.starxflow.designsystem.motion.StarXMotion
import com.starxflow.designsystem.theme.LocalStarXFonts
import com.starxflow.designsystem.theme.LocalStarXLiquidColors
import com.starxflow.designsystem.theme.StarXLiquidEnvironment
import com.starxflow.designsystem.theme.StarXLiquidTheme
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
import com.starxflow.designsystem.tokens.StarXWidthClass
import kotlinx.coroutines.delay

/**
 * Optional desktop window control callbacks for borderless immersive Win32/macOS/Linux host frames.
 */
data class StarXWindowChromeCallbacks(
    val onMinimize: () -> Unit = {},
    val onToggleMaximize: () -> Unit = {},
    val onClose: () -> Unit = {},
    val onToggleCompanionWindow: (() -> Unit)? = null,
    val isDesktopImmersive: Boolean = false,
    val windowModeLabel: String = "Fullscreen"
)

/**
 * StarX Liquid V5 — Layered Translucent Studio + Editorial Living OS Shell.
 *
 * Key V5 upgrades over V4:
 * - **Zero permanent toolbar hint pill** cluttering resting desktop header (reveals cleanly on top-edge hover or `Alt+Shift+T`!).
 * - **Original sculpted multi-layer vector icons** (`StarXSculptedModuleIcon`) unified across Desktop Dock, Tablet Rail, Phone Dock & App Launcher (NO chunky solid macOS colored squares!).
 * - **Hover tooltip pills** on desktop dock icons + crisp active indicator bars.
 * - **Customizable dock edge** (`BOTTOM`, `LEFT`, `RIGHT`, `AUTO_HIDE`), **4 real optical sliders**, **wallpaper style + scrim**, **motion intensity**, **5 accents**, **8 modes**, **3 densities**, **5 AI identities**.
 * - **Phone workspace switcher chip**, **scroll fade above dock**, **scrollable phone Apps sheet with bottom fade cue**.
 * - **Enriched `Ctrl+K` Command Palette** (`Recents`, `Quick Actions`, `Navigation`, `Workspace Records`, all 8 modes).
 * - **Strict `<= 2` concurrent live SKSL optical surfaces** + porcelain soft Light-mode shadow (NO muddy dark dock shadow!).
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
    initialShowApprovalDetailId: String? = null,
    initialSxieTab: String = "Overview",
    initialAutopilotSection: String = "Queue & Objectives",
    initialOrdersTab: String = "Orders",
    initialSettingsCategory: String = "Appearance",
    initialLabTab: String = "5-Way Optics",
    initialShowOnboarding: Boolean = false,
    hingeWidthDp: Int = 0,
    initialInjectionDemo: String? = null,
    initialAnimateMerge: Boolean = false,
    showKeyboardHints: Boolean = true,
    initialWallpaperStyle: StarXWallpaperStyle = StarXWallpaperStyle.AMBIENT_POOLS,
    initialAccentPreset: StarXAccentPreset = StarXAccentPreset.EMERALD,
    initialDockEdge: StarXDockEdge = StarXDockEdge.BOTTOM,
    windowChrome: StarXWindowChromeCallbacks = StarXWindowChromeCallbacks(),
    externalPointerLight: StarXPointerLightState? = null,
    initialLightOverride: Offset? = null,
    externalNavigationRequest: Pair<Long, StarXDestination>? = null,
    onResolvedIsDarkChanged: (Boolean) -> Unit = {},
    onShellComposeTick: (() -> Unit)? = null,
    onPersistPreferences: (StarXLiquidThemeMode, StarXQualityTier, Boolean, Boolean) -> Unit = { _, _, _, _ -> }
) {
    onShellComposeTick?.invoke()
    var destination by remember { mutableStateOf(initialDestination) }
    var themeMode by remember { mutableStateOf(initialThemeMode) }
    var accentPreset by remember { mutableStateOf(initialAccentPreset) }
    var densityPref by remember { mutableStateOf(StarXDensity.COMFORTABLE) }
    var dockEdge by remember { mutableStateOf(initialDockEdge) }
    var orbIdentity by remember { mutableStateOf(StarXOrbIdentity.PRISM) }
    var wallpaperStyle by remember { mutableStateOf(initialWallpaperStyle) }
    var wallpaperScrim by remember { mutableFloatStateOf(0.20f) }
    var opticalParams by remember { mutableStateOf(StarXOpticalParams()) }
    var motionParams by remember { mutableStateOf(StarXMotionParams()) }
    var reducedTransparency by remember { mutableStateOf(initialReducedTransparency) }
    var reducedMotion by remember { mutableStateOf(initialReducedMotion) }
    var highContrast by remember { mutableStateOf(initialHighContrast) }
    var busyPattern by remember { mutableStateOf(initialBusyPattern) }
    val recentDests = remember { mutableStateListOf(StarXDestination.INBOX, StarXDestination.WORKFORCE, StarXDestination.AUTOPILOT) }

    LaunchedEffect(initialDestination) { destination = initialDestination }
    LaunchedEffect(initialThemeMode) { themeMode = initialThemeMode }
    LaunchedEffect(initialBusyPattern) { busyPattern = initialBusyPattern }

    fun navigateTo(next: StarXDestination) {
        if (next != destination && !next.debugOnly) {
            recentDests.remove(next)
            recentDests.add(0, next)
            if (recentDests.size > 4) recentDests.removeLast()
        }
        destination = next
    }

    LaunchedEffect(externalNavigationRequest) {
        externalNavigationRequest?.second?.let { navigateTo(it) }
    }

    // Automatically load any vertical whose state is still Loading when the user navigates to it.
    LaunchedEffect(destination, snapshot.isFixturePreview, snapshot.activeOrgId) {
        if (snapshot.isFixturePreview) return@LaunchedEffect
        val needsLoad = when (destination) {
            StarXDestination.DASHBOARD -> snapshot.dashboard is StarXViewState.Loading
            StarXDestination.INBOX -> snapshot.conversations is StarXViewState.Loading
            StarXDestination.CRM -> snapshot.leads is StarXViewState.Loading
            StarXDestination.CALENDAR -> snapshot.appointments is StarXViewState.Loading
            StarXDestination.ORDERS -> snapshot.orders is StarXViewState.Loading
            StarXDestination.TASKS -> snapshot.tasks is StarXViewState.Loading
            StarXDestination.WORKFORCE -> snapshot.agents is StarXViewState.Loading
            StarXDestination.AUTOMATION -> snapshot.workflows is StarXViewState.Loading
            StarXDestination.AUTOPILOT -> snapshot.autopilotObjectives is StarXViewState.Loading
            StarXDestination.SXIE -> snapshot.sxieOverview is StarXViewState.Loading
            StarXDestination.KNOWLEDGE -> snapshot.knowledge is StarXViewState.Loading
            StarXDestination.CONNECT -> snapshot.connectGrants is StarXViewState.Loading
            StarXDestination.SETTINGS -> snapshot.teamMembers is StarXViewState.Loading || snapshot.devices is StarXViewState.Loading
            StarXDestination.NOTIFICATIONS -> snapshot.notificationFeed.isEmpty()
            else -> false
        }
        if (needsLoad) {
            actions.onRefresh(destination)
        }
    }

    var showCommandPalette by remember { mutableStateOf(initialShowCommandPalette) }
    var showAppLauncher by remember { mutableStateOf(initialShowMoreSheet) }
    var showDesktopToolbar by remember { mutableStateOf(initialShowDesktopToolbar) }
    var showOnboarding by remember { mutableStateOf(initialShowOnboarding) }
    var ordersTabOverride by remember { mutableStateOf(initialOrdersTab) }
    var settingsCatOverride by remember { mutableStateOf(initialSettingsCategory) }
    var labTabOverride by remember { mutableStateOf(initialLabTab) }
    var showWorkspaceMenu by remember { mutableStateOf(false) }
    var activeApprovalDetailId by remember { mutableStateOf(initialShowApprovalDetailId) }
    var pointerNearTop by remember { mutableStateOf(false) }
    var pointerNearBottom by remember { mutableStateOf(true) }

    LaunchedEffect(initialShowCommandPalette) { showCommandPalette = initialShowCommandPalette }
    LaunchedEffect(initialShowMoreSheet) { showAppLauncher = initialShowMoreSheet }
    LaunchedEffect(initialShowDesktopToolbar) { showDesktopToolbar = initialShowDesktopToolbar }
    LaunchedEffect(initialShowApprovalDetailId) { activeApprovalDetailId = initialShowApprovalDetailId }
    LaunchedEffect(initialShowOnboarding) { showOnboarding = initialShowOnboarding }
    LaunchedEffect(initialOrdersTab) { ordersTabOverride = initialOrdersTab }
    LaunchedEffect(initialSettingsCategory) { settingsCatOverride = initialSettingsCategory }
    LaunchedEffect(initialLabTab) { labTabOverride = initialLabTab }
    LaunchedEffect(initialReducedMotion) { reducedMotion = initialReducedMotion }
    LaunchedEffect(initialReducedTransparency) { reducedTransparency = initialReducedTransparency }
    LaunchedEffect(initialHighContrast) { highContrast = initialHighContrast }

    val pointerLightState = externalPointerLight ?: remember { StarXPointerLightState(Offset(0.24f, 0.16f)) }
    val qualityController = remember { StarXAdaptiveQualityController(initialCap = initialQualityCap, minStepUpCooldownFrames = 120) }
    val visibleDestinations = remember(allowDesignLab) { StarXDestination.visibleDestinations(allowDesignLab) }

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
            dockEdge = dockEdge,
            orbIdentity = orbIdentity,
            wallpaperStyle = wallpaperStyle,
            wallpaperScrim = wallpaperScrim,
            opticalParams = opticalParams,
            motionParams = motionParams
        )
    ) {
        val colors = LocalStarXLiquidColors.current
        val fonts = LocalStarXFonts.current
        LaunchedEffect(colors.isDark) { onResolvedIsDarkChanged(colors.isDark) }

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
                                    true
                                }
                                event.key == Key.Escape -> when {
                                    showCommandPalette -> { showCommandPalette = false; true }
                                    showAppLauncher -> { showAppLauncher = false; true }
                                    showOnboarding -> { showOnboarding = false; true }
                                    showDesktopToolbar -> { showDesktopToolbar = false; true }
                                    showWorkspaceMenu -> { showWorkspaceMenu = false; true }
                                    else -> false
                                }
                                else -> false
                            }
                        } else false
                    }
                    .pointerInput(reducedMotion, pointerLightState, windowChrome.isDesktopImmersive, dockEdge) {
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
                                        pointerNearTop = pos.y <= StarXSpacing.windowRevealArea.toPx() || (showDesktopToolbar && pos.y <= 56.dp.toPx())
                                    }
                                    if (dockEdge == StarXDockEdge.AUTO_HIDE) {
                                        pointerNearBottom = pos.y >= size.height - 96.dp.toPx()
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
                val isShortHeight = heightDp <= 820

                val useSideLeftDock = isExpanded && dockEdge == StarXDockEdge.LEFT
                val useSideRightDock = isExpanded && dockEdge == StarXDockEdge.RIGHT
                val showBottomDesktopDock = isExpanded && (dockEdge == StarXDockEdge.BOTTOM || (dockEdge == StarXDockEdge.AUTO_HIDE && pointerNearBottom))

                val workspaceInitials = remember(snapshot.userEmail, snapshot.activeWorkspaceName) {
                    val namePart = snapshot.userEmail.substringBefore("@").split(".", "_", "-").filter { it.isNotBlank() }
                    when {
                        namePart.size >= 2 -> "${namePart[0].first()}${namePart[1].first()}"
                        snapshot.activeWorkspaceName.contains(" ") -> snapshot.activeWorkspaceName.split(" ").take(2).mapNotNull { it.firstOrNull() }.joinToString("")
                        else -> "SF"
                    }.uppercase()
                }
                val overlayActive = showCommandPalette || showAppLauncher || showOnboarding || showDesktopToolbar || activeApprovalDetailId != null

                // Observable live AI status derived strictly from real snapshot counts (11-state V3.1 core)!
                val globalAiState = when {
                    snapshot.isOffline -> StarXIntelligenceState.OFFLINE
                    snapshot.sandboxBusy -> StarXIntelligenceState.PROCESSING
                    snapshot.autopilotApprovals.isNotEmpty() -> StarXIntelligenceState.AWAITING_APPROVAL
                    else -> StarXIntelligenceState.IDLE
                }

                // Live-content GraphicsLayer records L0-L2 ONLY (floating chrome overlays sit OUTSIDE as siblings -> ZERO recursion!)
                val liveContentLayer = rememberStarXLiveContentLayer()
                val railInsetLeft = if (isTabletRail || useSideLeftDock) 84.dp else 0.dp
                val railInsetRight = if (useSideRightDock) 84.dp else 0.dp

                Box(modifier = Modifier.fillMaxSize()) {
                    StarXLiveContentHost(state = liveContentLayer, modifier = Modifier.fillMaxSize()) {
                        StarXBackdropContainer(
                            modifier = Modifier.fillMaxSize(),
                            busyPattern = busyPattern && destination != StarXDestination.DESIGN_LAB
                        ) {
                            Box(modifier = Modifier.fillMaxSize().safeDrawingPadding()) {
                                Row(modifier = Modifier.fillMaxSize()) {
                                    if (railInsetLeft > 0.dp) Spacer(Modifier.width(railInsetLeft))

                                    Column(
                                        modifier = Modifier
                                            .weight(1f)
                                            .fillMaxHeight()
                                            .then(
                                                if (isExpanded) Modifier.padding(horizontal = if (isShortHeight) 28.dp else 32.dp)
                                                else Modifier.padding(start = if (isCompact) 14.dp else 10.dp, end = if (isCompact) 14.dp else 20.dp)
                                            )
                                            .padding(top = if (isCompact) 8.dp else if (isShortHeight) 8.dp else 12.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxHeight()
                                        .then(if (isExpanded) Modifier.widthIn(max = 1480.dp) else Modifier)
                                        .fillMaxWidth()
                                ) {
                                    // Chrome-Free Integrated Header (zero permanent hint clutter!)
                                    Row(
                                        modifier = Modifier.fillMaxWidth().heightIn(min = 42.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(if (isCompact) 6.dp else 9.dp),
                                            modifier = Modifier.weight(1f, fill = false).padding(end = if (isCompact) 8.dp else 12.dp)
                                        ) {
                                            StarXBrandMark(Modifier.size(21.dp))
                                            Text(
                                                text = if (widthDp < 400) "StarX" else "StarX Flow",
                                                color = colors.textPrimary,
                                                fontSize = 14.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                fontFamily = fonts.display,
                                                maxLines = 1
                                            )
                                            // Workspace chip available on ALL widths >= 360dp (compact short word on narrow phones!)
                                            if (widthDp >= 360) {
                                                Text("/", color = colors.textMuted, fontSize = 12.sp)
                                                Box(Modifier.weight(1f, fill = false)) {
                                                    Text(
                                                        text = if (isCompact) snapshot.activeWorkspaceName.substringBefore(" ") else snapshot.activeWorkspaceName,
                                                        color = colors.textSecondary,
                                                        fontSize = 12.5.sp,
                                                        fontWeight = FontWeight.Medium,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(StarXRadii.capsule))
                                                            .clickable { if (snapshot.workspaces.size > 1) showWorkspaceMenu = !showWorkspaceMenu }
                                                            .padding(horizontal = if (isCompact) 3.dp else 6.dp, vertical = 3.dp)
                                                    )
                                                }
                                            }
                                            if (snapshot.isOffline || snapshot.queuedOutboxCount > 0) {
                                                val chipLabel = when {
                                                    isCompact && snapshot.isOffline -> "Offline"
                                                    isCompact -> "${snapshot.queuedOutboxCount}"
                                                    snapshot.isOffline && snapshot.queuedOutboxCount > 0 -> "Offline · ${snapshot.queuedOutboxCount} queued"
                                                    snapshot.isOffline -> "Offline"
                                                    widthClass == StarXWidthClass.MEDIUM -> "${snapshot.queuedOutboxCount} queued"
                                                    else -> "${snapshot.queuedOutboxCount} pending sync"
                                                }
                                                val chipTone = if (snapshot.isOffline) colors.statusWarning else colors.statusInfo
                                                Row(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(StarXRadii.capsule))
                                                        .background(chipTone.copy(alpha = if (colors.isDark) 0.14f else 0.10f))
                                                        .border(0.5.dp, chipTone.copy(alpha = 0.34f), RoundedCornerShape(StarXRadii.capsule))
                                                        .clickable { actions.onRefresh(destination) }
                                                        .padding(horizontal = if (isCompact) 7.dp else 10.dp, vertical = 4.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                                ) {
                                                    Icon(Icons.Default.Sync, contentDescription = "Sync status", tint = chipTone, modifier = Modifier.size(12.dp))
                                                    Text(chipLabel, color = colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Medium, maxLines = 1, softWrap = false)
                                                }
                                            }
                                        }

                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(if (isCompact) 2.dp else 6.dp)) {
                                            Row(
                                                modifier = Modifier
                                                    .heightIn(min = if (isCompact) 38.dp else 32.dp)
                                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                                    .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.56f else 0.72f))
                                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.75f), RoundedCornerShape(StarXRadii.capsule))
                                                    .clickable { showCommandPalette = true; showAppLauncher = false }
                                                    .padding(horizontal = if (isCompact) 10.dp else 13.dp, vertical = 5.dp)
                                                    .semantics { contentDescription = "Open search and command palette" },
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(7.dp)
                                            ) {
                                                Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(14.dp))
                                                if (!isCompact) {
                                                    Text("Search or ask", color = colors.textMuted, fontSize = 12.sp)
                                                    if (showKeyboardHints && widthDp >= 840) {
                                                        Text("Ctrl+K", color = colors.textMuted.copy(alpha = 0.85f), fontSize = 10.sp, fontFamily = fonts.mono)
                                                    }
                                                }
                                            }

                                            Box(
                                                modifier = Modifier
                                                    .size(if (isCompact) 38.dp else 32.dp)
                                                    .clip(CircleShape)
                                                    .clickable { navigateTo(StarXDestination.NOTIFICATIONS) }
                                                    .semantics {
                                                        contentDescription = if (snapshot.unreadNotifications > 0) "Notifications (${snapshot.unreadNotifications} unread)" else "Notifications"
                                                    },
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Icon(Icons.Default.Notifications, contentDescription = null, tint = if (snapshot.unreadNotifications > 0) colors.textPrimary else colors.textSecondary, modifier = Modifier.size(17.dp))
                                                if (snapshot.unreadNotifications > 0) {
                                                    Box(
                                                        modifier = Modifier
                                                            .align(Alignment.TopEnd)
                                                            .padding(top = 2.dp, end = 1.dp)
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

                                            Box(
                                                modifier = Modifier
                                                    .size(if (isCompact) 38.dp else 32.dp)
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
                                                Icon(if (colors.isDark) Icons.Default.LightMode else Icons.Default.DarkMode, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(17.dp))
                                            }

                                            StarXCircularAvatar(
                                                initials = workspaceInitials,
                                                size = if (isCompact) 32.dp else 30.dp,
                                                presenceColor = if (snapshot.isOffline) colors.statusWarning else colors.statusSuccess,
                                                modifier = Modifier
                                                    .clickable { navigateTo(StarXDestination.SETTINGS) }
                                                    .semantics { contentDescription = "Workspace profile and settings" }
                                            )
                                        }
                                    }

                                    Spacer(Modifier.height(if (showDesktopToolbar && widthDp < 1280) 48.dp else if (isCompact) 8.dp else if (isShortHeight) 8.dp else 14.dp))

                                    // Borderless Content Stage — adaptive bottom clearance prevents dock slicing!
                                    val bottomClearance = when {
                                        isCompact -> StarXSpacing.compactDockClearance
                                        showBottomDesktopDock -> 76.dp
                                        else -> 18.dp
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
                                                orbIdentity = orbIdentity,
                                                aiState = globalAiState,
                                                onNavigate = { navigateTo(it) },
                                                onInspectApproval = { activeApprovalDetailId = it },
                                                useTwoByTwoKpi = isCompact || widthClass == StarXWidthClass.MEDIUM,
                                                isTabletTwoCol = widthClass == StarXWidthClass.DUAL_PANE,
                                                isShortDesktop = isExpanded && isShortHeight
                                            )
                                            StarXDestination.INBOX -> UnifiedInboxScreen(snapshot, actions, isDualPane, isCompact || isTabletRail, isWideThreePane, hingeWidthDp = hingeWidthDp)
                                            StarXDestination.CRM -> CrmScreen(snapshot, actions, isDualPane)
                                            StarXDestination.CALENDAR -> CalendarScreen(snapshot, actions)
                                            StarXDestination.ORDERS -> OrdersAndBillingScreen(snapshot, actions, isDualPane, initialTab = ordersTabOverride)
                                            StarXDestination.TASKS -> TasksScreen(snapshot, actions)
                                            StarXDestination.WORKFORCE -> WorkforceScreen(snapshot, actions, isDualPane)
                                            StarXDestination.AUTOPILOT -> AutopilotScreen(snapshot, actions, initialSection = initialAutopilotSection, onInspectApproval = { activeApprovalDetailId = it })
                                            StarXDestination.SXIE -> SxieScreen(snapshot, actions, initialTab = initialSxieTab)
                                            StarXDestination.KNOWLEDGE -> KnowledgeScreen(snapshot, actions, isDualPane)
                                            StarXDestination.PLAYGROUND -> PlaygroundScreen(snapshot, actions, orbIdentity, globalAiState, initialInjectionDemo = initialInjectionDemo)
                                            StarXDestination.AUTOMATION -> AutomationScreen(snapshot, actions)
                                            StarXDestination.CONNECT -> ConnectScreen(snapshot, actions)
                                            StarXDestination.ANALYTICS -> AnalyticsScreen(snapshot, actions)
                                            StarXDestination.NOTIFICATIONS -> NotificationsScreen(
                                                snapshot = snapshot,
                                                onOpenAutopilot = { navigateTo(StarXDestination.AUTOPILOT) },
                                                onOpenDestination = { route ->
                                                    val target = when {
                                                        route.contains("inbox", true) || route.contains("conversation", true) -> StarXDestination.INBOX
                                                        route.contains("calendar", true) || route.contains("booking", true) || route.contains("appointment", true) -> StarXDestination.CALENDAR
                                                        route.contains("lead", true) || route.contains("crm", true) -> StarXDestination.CRM
                                                        route.contains("task", true) -> StarXDestination.TASKS
                                                        route.contains("order", true) -> StarXDestination.ORDERS
                                                        route.contains("workflow", true) || route.contains("automation", true) -> StarXDestination.AUTOMATION
                                                        route.contains("agent", true) || route.contains("workforce", true) -> StarXDestination.WORKFORCE
                                                        route.contains("security", true) || route.contains("settings", true) -> StarXDestination.SETTINGS
                                                        route.contains("autopilot", true) -> StarXDestination.AUTOPILOT
                                                        else -> StarXDestination.DASHBOARD
                                                    }
                                                    navigateTo(target)
                                                },
                                                onMarkAllRead = { actions.onMarkNotificationsRead(markAll = true) },
                                                onMarkOneRead = { id -> actions.onMarkNotificationsRead(notificationId = id, markAll = false) }
                                            )
                                            StarXDestination.SETTINGS -> SettingsDevicesScreen(
                                                snapshot = snapshot,
                                                themeMode = themeMode,
                                                actions = actions,
                                                initialCategory = settingsCatOverride,
                                                onOpenOnboarding = { showOnboarding = true },
                                                onChangeTheme = { themeMode = it; persist(t = it) },
                                                onToggleReducedTransparency = { reducedTransparency = it; persist(rt = it) },
                                                onToggleReducedMotion = { reducedMotion = it; persist(rm = it) },
                                                onChangeQualityCap = { qualityController.setUserCap(it); persist(q = it) },
                                                accentPreset = accentPreset,
                                                onChangeAccent = { accentPreset = it },
                                                density = densityPref,
                                                onChangeDensity = { densityPref = it },
                                                orbIdentity = orbIdentity,
                                                onChangeOrbIdentity = { orbIdentity = it },
                                                dockEdge = dockEdge,
                                                onChangeDockEdge = { dockEdge = it },
                                                wallpaperStyle = wallpaperStyle,
                                                onChangeWallpaperStyle = { wallpaperStyle = it },
                                                wallpaperScrim = wallpaperScrim,
                                                onChangeWallpaperScrim = { wallpaperScrim = it },
                                                opticalParams = opticalParams,
                                                onChangeOpticalParams = { opticalParams = it },
                                                motionParams = motionParams,
                                                onChangeMotionParams = { motionParams = it }
                                            )
                                            StarXDestination.DESIGN_LAB -> StarXDesignLabScreen(
                                                themeMode = themeMode,
                                                busyPattern = busyPattern,
                                                externalLightOverride = initialLightOverride,
                                                initialAnimateMerge = initialAnimateMerge,
                                                initialTab = labTabOverride,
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
                            }

                                    if (railInsetRight > 0.dp) Spacer(Modifier.width(railInsetRight))
                                }
                            }
                        }
                    }

                    // ════════════ SIBLING L3–L5 REAL-CONTENT FLOATING GLASS CHROME OVERLAYS ════════════
                    CompositionLocalProvider(LocalStarXLiveContentLayer provides liveContentLayer) {
                        Box(modifier = Modifier.fillMaxSize().safeDrawingPadding()) {
                            // Tablet/Foldable floating rail OR optional Left/Right desktop dock (now refracts real live content!)
                            if (isTabletRail || useSideLeftDock) {
                                StarXCalmFloatingRail(
                                    selected = destination,
                                    orbIdentity = orbIdentity,
                                    aiState = globalAiState,
                                    onSelect = { navigateTo(it) },
                                    onOpenLauncher = { showAppLauncher = true },
                                    onAskStarX = { navigateTo(StarXDestination.PLAYGROUND) },
                                    modifier = Modifier
                                        .align(Alignment.CenterStart)
                                        .padding(start = 10.dp, top = 12.dp, bottom = 12.dp)
                                        .fillMaxHeight()
                                )
                            }
                            if (useSideRightDock) {
                                StarXCalmFloatingRail(
                                    selected = destination,
                                    orbIdentity = orbIdentity,
                                    aiState = globalAiState,
                                    onSelect = { navigateTo(it) },
                                    onOpenLauncher = { showAppLauncher = true },
                                    onAskStarX = { navigateTo(StarXDestination.PLAYGROUND) },
                                    modifier = Modifier
                                        .align(Alignment.CenterEnd)
                                        .padding(end = 10.dp, top = 12.dp, bottom = 12.dp)
                                        .fillMaxHeight()
                                )
                            }

                            // Soft optical scroll-fade band directly beneath bottom dock prevents harsh line clipping
                            if (isCompact || showBottomDesktopDock) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.BottomCenter)
                                        .fillMaxWidth()
                                        .height(if (isCompact) 114.dp else 94.dp)
                                        .background(
                                            Brush.verticalGradient(
                                                0.0f to Color.Transparent,
                                                0.45f to colors.canvas.copy(alpha = if (colors.isDark) 0.72f else 0.68f),
                                                1.0f to colors.canvas
                                            )
                                        )
                                )
                            }

                            // Non-Reflowing Floating Desktop Window Controls (Alt+Shift+T or top-edge hover ONLY!)
                            AnimatedVisibility(
                                visible = showDesktopToolbar && !isCompact,
                                enter = if (reducedMotion) fadeIn() else fadeIn() + slideInVertically { -it / 2 },
                                exit = if (reducedMotion) fadeOut() else fadeOut() + slideOutVertically { -it / 2 },
                                modifier = Modifier.align(Alignment.TopCenter).padding(top = if (widthDp < 1280) 48.dp else 8.dp)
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
                                        horizontalArrangement = Arrangement.spacedBy(7.dp)
                                    ) {
                                        Text("StarX Window", color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(StarXRadii.capsule))
                                                .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.55f else 0.72f))
                                                .padding(horizontal = 7.dp, vertical = 2.dp)
                                        ) {
                                            Text(windowChrome.windowModeLabel, color = colors.textSecondary, fontSize = 9.5.sp, fontFamily = fonts.mono)
                                        }
                                        Text("Alt+Shift+T", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono, modifier = Modifier.padding(end = 4.dp))
                        // Fix deprecated OpenInNew import warning cleanly
                        if (windowChrome.onToggleCompanionWindow != null) {
                            WindowCaptionButton(Icons.AutoMirrored.Filled.OpenInNew, "Open floating AI companion window", windowChrome.onToggleCompanionWindow)
                        }
                                        WindowCaptionButton(Icons.Default.Remove, "Minimize window", windowChrome.onMinimize)
                                        WindowCaptionButton(Icons.Default.CropSquare, "Maximize or restore window", windowChrome.onToggleMaximize)
                                        WindowCaptionButton(Icons.Default.Close, "Close window", windowChrome.onClose, danger = true)
                                    }
                                }
                            }

                        // Floating Workspace Switcher Popover
                        if (showWorkspaceMenu && snapshot.workspaces.size > 1) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .clickable { showWorkspaceMenu = false }
                                    .padding(top = 56.dp, start = if (isExpanded) 120.dp else 14.dp),
                                contentAlignment = Alignment.TopStart
                            ) {
                                Column(
                                    modifier = Modifier
                                        .widthIn(min = 220.dp, max = 300.dp)
                                        .clip(RoundedCornerShape(StarXRadii.lg))
                                        .background(colors.elevatedSurface)
                                        .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.lg))
                                        .padding(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Text("WORKSPACES", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
                                    snapshot.workspaces.forEach { ws ->
                                        val isActive = ws.id == snapshot.activeOrgId
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(StarXRadii.md))
                                                .background(if (isActive) colors.hoverSurface else Color.Transparent)
                                                .clickable {
                                                    actions.onSelectWorkspace(ws.id)
                                                    showWorkspaceMenu = false
                                                }
                                                .padding(horizontal = 10.dp, vertical = 8.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(ws.name, color = colors.textPrimary, fontSize = 13.sp, fontWeight = if (isActive) FontWeight.SemiBold else FontWeight.Normal)
                                            Text(ws.role.replaceFirstChar { it.uppercase() }, color = colors.textMuted, fontSize = 11.sp)
                                        }
                                    }
                                }
                            }
                        }

                        // Floating Bottom-Center Liquid Glass Dock (Unified V5 Sculpted Icons — NO muddy Light shadow!)
                        if (showBottomDesktopDock) {
                            StarXFloatingDesktopDock(
                                selected = destination,
                                orbIdentity = orbIdentity,
                                aiState = globalAiState,
                                reducedMotion = reducedMotion,
                                softShadow = !overlayActive,
                                onSelect = { navigateTo(it); showAppLauncher = false },
                                onAskStarX = {
                                    showCommandPalette = false
                                    showAppLauncher = false
                                    navigateTo(StarXDestination.PLAYGROUND)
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

                        // Pinned Compact Mobile Floating Dock (5 items + unified V5 sculpted aesthetic!)
                        if (isCompact) {
                            StarXCompactBottomDock(
                                selected = destination,
                                orbIdentity = orbIdentity,
                                aiState = globalAiState,
                                onSelect = { navigateTo(it); showAppLauncher = false },
                                onAskStarX = { navigateTo(StarXDestination.PLAYGROUND); showAppLauncher = false },
                                onOpenApps = { showAppLauncher = true },
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .imePadding()
                                    .padding(horizontal = 12.dp, vertical = 10.dp)
                                    .fillMaxWidth()
                            )
                        }

                        // Dismissible Live Server Feedback Toast
                        if (!snapshot.lastActionFeedback.isNullOrBlank()) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.BottomEnd)
                                    .padding(bottom = if (isCompact) 92.dp else 90.dp, end = 22.dp)
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.elevatedSurface)
                                    .border(0.5.dp, colors.accent.copy(alpha = 0.45f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { actions.onDismissFeedback() }
                                    .padding(horizontal = 16.dp, vertical = 9.dp)
                            ) {
                                Text("${snapshot.lastActionFeedback}  •  Dismiss", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                            }
                        }

                        // Balanced 5×3 OS App Launcher (all 21 modules discoverable; dev tools separated cleanly!)
                        AnimatedVisibility(visible = showAppLauncher, enter = fadeIn(), exit = fadeOut()) {
                            StarXAppLauncherOverlay(
                                destinations = visibleDestinations,
                                selected = destination,
                                isCompact = isCompact,
                                allowDesignLab = allowDesignLab,
                                onSelect = { navigateTo(it); showAppLauncher = false },
                                onSelectShortcut = { sc ->
                                    showAppLauncher = false
                                    if (sc.openOnboarding) showOnboarding = true
                                    else {
                                        if (sc.ordersTab != null) ordersTabOverride = sc.ordersTab
                                        if (sc.settingsCategory != null) settingsCatOverride = sc.settingsCategory
                                        if (sc.labTab != null) labTabOverride = sc.labTab
                                        if (sc.destination != null) navigateTo(sc.destination)
                                    }
                                },
                                onDismiss = { showAppLauncher = false }
                            )
                        }

                        // Focused 3-Step Workspace Onboarding Modal (Guided flow preview)
                        AnimatedVisibility(visible = showOnboarding, enter = fadeIn(), exit = fadeOut()) {
                            StarXOnboardingModal(
                                workspaceName = snapshot.activeWorkspaceName,
                                onOpenConnect = { showOnboarding = false; navigateTo(StarXDestination.CONNECT) },
                                onDismiss = { showOnboarding = false }
                            )
                        }

                        // Enriched Intelligence Command Palette (Ctrl+K) — real-content frosted glass!
                        AnimatedVisibility(visible = showCommandPalette, enter = fadeIn(), exit = fadeOut()) {
                            StarXCommandPaletteOverlay(
                                destinations = visibleDestinations,
                                recents = recentDests.toList(),
                                snapshot = snapshot,
                                orbIdentity = orbIdentity,
                                aiState = globalAiState,
                                activeThemeMode = themeMode,
                                onSearch = { actions.onSearchGlobal(it) },
                                onSetTheme = {
                                    themeMode = it
                                    persist(t = it)
                                    showCommandPalette = false
                                },
                                onSelectDestination = { navigateTo(it); showCommandPalette = false },
                                onToggleWindowToolbar = {
                                    showCommandPalette = false
                                    showDesktopToolbar = !showDesktopToolbar
                                },
                                onDismiss = { showCommandPalette = false }
                            )
                        }

                        // Non-Truncating Sensitive Approval Detail Sheet (Mobile & Desktop!)
                        val activeApproval = activeApprovalDetailId?.let { id ->
                            snapshot.autopilotApprovals.firstOrNull { it.id == id }
                        }
                        AnimatedVisibility(visible = activeApproval != null, enter = fadeIn(), exit = fadeOut()) {
                            if (activeApproval != null) {
                                com.starxflow.appui.screens.StarXApprovalDetailSheet(
                                    approval = activeApproval,
                                    isOffline = snapshot.isOffline,
                                    canDecide = snapshot.userRole in setOf("owner", "admin"),
                                    onApprove = {
                                        actions.onDecideAutopilotApproval(activeApproval.id, "approve")
                                        activeApprovalDetailId = null
                                    },
                                    onRequestStepUp = { onResult ->
                                        actions.onRequestStepUpChallenge(activeApproval.id, onResult)
                                    },
                                    onVerifyStepUpAndApprove = { code, onResult ->
                                        actions.onVerifyStepUpAndApprove(activeApproval.id, code) { ok, msg ->
                                            onResult(ok, msg)
                                            if (ok) activeApprovalDetailId = null
                                        }
                                    },
                                    onReject = {
                                        actions.onDecideAutopilotApproval(activeApproval.id, "reject")
                                        activeApprovalDetailId = null
                                    },
                                    onDismiss = { activeApprovalDetailId = null }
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
            .size(30.dp)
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
        Icon(icon, contentDescription = null, tint = if (hovered && danger) colors.statusError else colors.textSecondary, modifier = Modifier.size(15.dp))
    }
}

/**
 * StarX Liquid V3 — Split Crystal Horizon Dock.
 * Two physically separated Crystal glass capsules flanking the detached circular 58dp
 * floating StarX PRISM Intelligence Core bridge, with hover magnification wave,
 * contextual tooltip pill, and crisp active underline pip.
 */
@Composable
private fun StarXFloatingDesktopDock(
    selected: StarXDestination,
    orbIdentity: StarXOrbIdentity,
    aiState: StarXIntelligenceState,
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

    val capsuleShadowMod = if (softShadow && !colors.isOled) {
        Modifier.shadow(
            elevation = if (colors.isDark) 14.dp else 7.dp,
            shape = RoundedCornerShape(StarXRadii.capsule),
            ambientColor = Color.Black.copy(alpha = if (colors.isDark) 0.30f else 0.04f),
            spotColor = Color.Black.copy(alpha = if (colors.isDark) 0.24f else 0.06f)
        )
    } else Modifier

    Column(modifier = modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        val hoveredDest = when (hoveredIdx) {
            in 0..3 -> pinnedLeft.getOrNull(hoveredIdx!!)
            4 -> StarXDestination.PLAYGROUND
            in 5..7 -> pinnedRight.getOrNull(hoveredIdx!! - 5)
            8 -> null
            else -> null
        }
        val tooltipLabel = when {
            hoveredDest != null -> hoveredDest.label
            hoveredIdx == 8 -> "All Modules"
            else -> null
        }
        if (tooltipLabel != null) {
            Box(
                modifier = Modifier
                    .padding(bottom = 7.dp)
                    .clip(RoundedCornerShape(StarXRadii.capsule))
                    .background(colors.elevatedSurface.copy(alpha = 0.96f))
                    .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                    .padding(horizontal = 10.dp, vertical = 3.dp)
            ) {
                Text(tooltipLabel, color = colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Medium)
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // LEFT CRYSTAL CAPSULE: Home / Inbox / CRM / Calendar
            StarXGlassSurface(
                variant = StarXLiquidVariant.FROSTED,
                shape = RoundedCornerShape(StarXRadii.capsule),
                cornerRadiusDp = StarXRadii.capsule,
                modifier = capsuleShadowMod.height(58.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    pinnedLeft.forEachIndexed { idx, dest ->
                        val dist = hoveredIdx?.let { kotlin.math.abs(it - idx) } ?: 99
                        val targetScale = when {
                            reducedMotion || hoveredIdx == null -> 1f
                            dist == 0 -> StarXMotion.DOCK_MAGNIFICATION_CAP
                            dist == 1 -> 1.05f
                            else -> 1f
                        }
                        DockIconSlot(dest, selected == dest, targetScale, reducedMotion, { hoveredIdx = if (it) idx else null }) { onSelect(dest) }
                    }
                }
            }

            // DETACHED CIRCULAR 58dp CRYSTAL PRISM CORE BRIDGE
            val orbInteraction = remember { MutableInteractionSource() }
            val orbHovered by orbInteraction.collectIsHoveredAsState()
            LaunchedEffect(orbHovered) { if (orbHovered) hoveredIdx = 4 else if (hoveredIdx == 4) hoveredIdx = null }
            val orbScale by animateFloatAsState(
                targetValue = if (!reducedMotion && orbHovered) StarXMotion.DOCK_MAGNIFICATION_CAP else 1f,
                animationSpec = StarXMotion.hover(reducedMotion),
                label = "orbScale"
            )
            StarXGlassSurface(
                variant = StarXLiquidVariant.FROSTED,
                shape = CircleShape,
                cornerRadiusDp = 28.dp,
                modifier = Modifier
                    .size(56.dp)
                    .graphicsLayer {
                        scaleX = orbScale
                        scaleY = orbScale
                        translationY = if (orbHovered && !reducedMotion) -3.dp.toPx() else 0f
                    }
                    .then(
                        if (softShadow && !colors.isOled) Modifier.shadow(
                            elevation = if (colors.isDark) 14.dp else 8.dp,
                            shape = CircleShape,
                            ambientColor = colors.accent.copy(alpha = if (colors.isDark) 0.16f else 0.08f),
                            spotColor = Color.Black.copy(alpha = if (colors.isDark) 0.26f else 0.07f)
                        ) else Modifier
                    )
                    .hoverable(orbInteraction)
                    .clickable(onClick = onAskStarX)
            ) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    StarXIntelligenceCore(
                        size = 40.dp,
                        form = orbIdentity,
                        state = if (selected == StarXDestination.PLAYGROUND) StarXIntelligenceState.PROCESSING else aiState,
                        label = "Ask StarX Intelligence"
                    )
                }
            }

            // RIGHT CRYSTAL CAPSULE: Workforce / Analytics / Settings | All Modules
            StarXGlassSurface(
                variant = StarXLiquidVariant.FROSTED,
                shape = RoundedCornerShape(StarXRadii.capsule),
                cornerRadiusDp = StarXRadii.capsule,
                modifier = capsuleShadowMod.height(58.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    pinnedRight.forEachIndexed { idx, dest ->
                        val slotIdx = idx + 5
                        val dist = hoveredIdx?.let { kotlin.math.abs(it - slotIdx) } ?: 99
                        val targetScale = when {
                            reducedMotion || hoveredIdx == null -> 1f
                            dist == 0 -> StarXMotion.DOCK_MAGNIFICATION_CAP
                            dist == 1 -> 1.05f
                            else -> 1f
                        }
                        DockIconSlot(dest, selected == dest, targetScale, reducedMotion, { hoveredIdx = if (it) slotIdx else null }) { onSelect(dest) }
                    }

                    Box(Modifier.width(0.75.dp).height(24.dp).background(colors.hairline.copy(alpha = 0.65f)))

                    val unpinnedActive = !selected.desktopPinned && selected != StarXDestination.PLAYGROUND
                    val appsInteraction = remember { MutableInteractionSource() }
                    val appsHovered by appsInteraction.collectIsHoveredAsState()
                    LaunchedEffect(appsHovered) { if (appsHovered) hoveredIdx = 8 else if (hoveredIdx == 8) hoveredIdx = null }
                    Column(
                        modifier = Modifier
                            .width(42.dp)
                            .fillMaxHeight()
                            .hoverable(appsInteraction)
                            .clickable(onClick = onOpenLauncher)
                            .semantics { contentDescription = "Open all modules launcher" },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (unpinnedActive) colors.accent.copy(alpha = if (colors.isDark) 0.18f else 0.12f) else Color.Transparent),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Apps, contentDescription = null, tint = if (unpinnedActive) colors.accentOnSurface else if (colors.isDark) Color(0xFFDDE6F0) else Color(0xFF233243), modifier = Modifier.size(20.dp))
                        }
                        Spacer(Modifier.height(3.dp))
                        Box(Modifier.size(width = if (unpinnedActive) 12.dp else 0.dp, height = 2.5.dp).clip(CircleShape).background(colors.accentOnSurface))
                    }
                }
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
            .width(42.dp)
            .fillMaxHeight()
            .hoverable(interaction)
            .clickable(onClick = onClick)
            .semantics { contentDescription = dest.label },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(
                    when {
                        active -> colors.accent.copy(alpha = if (colors.isDark) 0.16f else 0.12f)
                        hovered -> colors.hoverSurface.copy(alpha = if (colors.isDark) 0.55f else 0.65f)
                        else -> Color.Transparent
                    }
                ),
            contentAlignment = Alignment.Center
        ) {
            StarXSculptedModuleIcon(
                id = dest.sculptedIcon,
                contentDescription = null,
                size = 26.dp,
                active = active,
                monochromeInDock = true,
                modifier = Modifier.graphicsLayer {
                    scaleX = animScale
                    scaleY = animScale
                    translationY = if (animScale > 1.02f) -2.dp.toPx() * (animScale - 1f) / 0.12f else 0f
                }
            )
        }
        Spacer(Modifier.height(2.dp))
        Box(
            modifier = Modifier
                .size(width = if (active) 14.dp else 0.dp, height = 2.5.dp)
                .clip(CircleShape)
                .background(colors.accentOnSurface)
        )
    }
}

@Composable
private fun StarXCompactBottomDock(
    selected: StarXDestination,
    orbIdentity: StarXOrbIdentity,
    aiState: StarXIntelligenceState,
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
        modifier = modifier.heightIn(min = 68.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 5.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            CompactDockButton(StarXDestination.DASHBOARD, selected == StarXDestination.DASHBOARD) { onSelect(StarXDestination.DASHBOARD) }
            CompactDockButton(StarXDestination.INBOX, selected == StarXDestination.INBOX) { onSelect(StarXDestination.INBOX) }
            Box(
                modifier = Modifier.size(StarXSpacing.minTouchTarget).clickable(onClick = onAskStarX),
                contentAlignment = Alignment.Center
            ) {
                StarXIntelligenceCore(size = 40.dp, form = orbIdentity, state = if (selected == StarXDestination.PLAYGROUND) StarXIntelligenceState.PROCESSING else aiState, label = "Ask StarX Intelligence")
            }
            CompactDockButton(StarXDestination.CRM, selected == StarXDestination.CRM) { onSelect(StarXDestination.CRM) }
            val appsActive = selected !in setOf(StarXDestination.DASHBOARD, StarXDestination.INBOX, StarXDestination.CRM, StarXDestination.PLAYGROUND)
            Column(
                modifier = Modifier
                    .widthIn(min = 58.dp)
                    .heightIn(min = StarXSpacing.minTouchTarget)
                    .clip(RoundedCornerShape(StarXRadii.md))
                    .background(if (appsActive) colors.accent.copy(alpha = if (colors.isDark) 0.16f else 0.12f) else Color.Transparent)
                    .clickable(onClick = onOpenApps)
                    .padding(horizontal = 4.dp, vertical = 3.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Icon(Icons.Default.Apps, contentDescription = "Apps", tint = if (appsActive) colors.accentOnSurface else colors.textSecondary, modifier = Modifier.size(20.dp))
                Text("Apps", color = if (appsActive) colors.textPrimary else colors.textSecondary, fontSize = 10.sp, fontWeight = if (appsActive) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1, softWrap = false)
            }
        }
    }
}

@Composable
private fun CompactDockButton(dest: StarXDestination, active: Boolean, onClick: () -> Unit) {
    val colors = LocalStarXLiquidColors.current
    Column(
        modifier = Modifier
            .widthIn(min = 58.dp)
            .heightIn(min = StarXSpacing.minTouchTarget)
            .clip(RoundedCornerShape(StarXRadii.md))
            .background(if (active) colors.contentSurface.copy(alpha = if (colors.isDark) 0.56f else 0.72f) else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(horizontal = 4.dp, vertical = 3.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        StarXSculptedModuleIcon(id = dest.sculptedIcon, contentDescription = dest.label, size = 24.dp, active = active, monochromeInDock = true)
        Spacer(Modifier.height(1.dp))
        Text(dest.shortLabel, color = if (active) colors.textPrimary else colors.textSecondary, fontSize = 10.sp, fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1, softWrap = false)
    }
}

@Composable
private fun StarXCalmFloatingRail(
    selected: StarXDestination,
    orbIdentity: StarXOrbIdentity,
    aiState: StarXIntelligenceState,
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
            modifier = Modifier.fillMaxSize().padding(vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically)
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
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
                        StarXSculptedModuleIcon(id = dest.sculptedIcon, contentDescription = null, size = 26.dp, active = isSel, monochromeInDock = true)
                        Spacer(Modifier.height(3.dp))
                        Box(Modifier.size(width = if (isSel) 14.dp else 0.dp, height = 2.5.dp).clip(CircleShape).background(colors.accentOnSurface))
                    }
                }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.size(44.dp).clickable(onClick = onAskStarX), contentAlignment = Alignment.Center) {
                    StarXIntelligenceCore(size = 36.dp, form = orbIdentity, state = if (selected == StarXDestination.PLAYGROUND) StarXIntelligenceState.PROCESSING else aiState)
                }
                Box(Modifier.size(44.dp).clickable(onClick = onOpenLauncher), contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.Apps, contentDescription = "All modules", tint = colors.textSecondary, modifier = Modifier.size(20.dp))
                }
                Box(Modifier.size(44.dp).clickable { onSelect(StarXDestination.SETTINGS) }, contentAlignment = Alignment.Center) {
                    StarXSculptedModuleIcon(id = StarXSculptedIconId.SETTINGS, contentDescription = "Settings", size = 34.dp, active = selected == StarXDestination.SETTINGS)
                }
            }
        }
    }
}

@Composable
private fun StarXAppLauncherOverlay(
    destinations: List<StarXDestination>,
    selected: StarXDestination,
    isCompact: Boolean,
    allowDesignLab: Boolean,
    onSelect: (StarXDestination) -> Unit,
    onSelectShortcut: (StarXModuleShortcut) -> Unit = {},
    onDismiss: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var query by remember { mutableStateOf("") }
    val filtered = destinations.filter { query.isBlank() || it.label.contains(query, true) || it.shortLabel.contains(query, true) || it.group.label.contains(query, true) }
    val coreItems = filtered.filter { !it.debugOnly && (it.group != StarXNavGroup.SYSTEM || it == StarXDestination.NOTIFICATIONS) }
    val shortcuts = StarXAllModulesCatalog.shortcuts(allowDesignLab).filter { !it.debugOnly && (query.isBlank() || it.label.contains(query, true) || it.shortLabel.contains(query, true)) }
    val devShortcuts = StarXAllModulesCatalog.shortcuts(allowDesignLab).filter { it.debugOnly }
    val settingsItem = filtered.firstOrNull { it == StarXDestination.SETTINGS }
    val devItem = if (allowDesignLab) filtered.firstOrNull { it == StarXDestination.DESIGN_LAB } else null
    val cols = if (isCompact) 3 else 5

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = if (colors.isDark) 0.72f else 0.36f))
            .clickable(onClick = onDismiss)
            .padding(horizontal = if (isCompact) 14.dp else 32.dp, vertical = 18.dp),
        contentAlignment = Alignment.Center
    ) {
        val launcherMaxH = (maxHeight - 8.dp).coerceAtLeast(360.dp)
        StarXGlassSurface(
            variant = StarXLiquidVariant.FROSTED,
            shape = RoundedCornerShape(StarXRadii.glass),
            cornerRadiusDp = StarXRadii.glass,
            modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth().heightIn(max = launcherMaxH).clickable(enabled = false) {}
        ) {
            Box(Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(if (isCompact) 16.dp else 18.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column {
                            Text("Applications", color = colors.textPrimary, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                            Text("16 workspaces · 4 direct workflows${if (allowDesignLab) " · 2 dev tools" else ""}", color = colors.textMuted, fontSize = 11.5.sp)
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
                    coreItems.chunked(cols).forEach { rowItems ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            rowItems.forEach { dest ->
                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(StarXRadii.md))
                                        .background(if (dest == selected) colors.hoverSurface.copy(alpha = 0.55f) else Color.Transparent)
                                        .clickable { onSelect(dest) }
                                        .padding(vertical = 7.dp, horizontal = 4.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    StarXSculptedModuleIcon(id = dest.sculptedIcon, contentDescription = null, size = if (isCompact) 40.dp else 42.dp, active = dest == selected)
                                    Text(dest.shortLabel, color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
                                }
                            }
                            repeat(cols - rowItems.size) { Spacer(Modifier.weight(1f)) }
                        }
                    }
                    if (shortcuts.isNotEmpty()) {
                        HorizontalDivider(color = colors.hairline.copy(alpha = 0.42f))
                        Text("DIRECT WORKFLOWS", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            shortcuts.forEach { sc ->
                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(StarXRadii.md))
                                        .background(colors.contentSurface.copy(alpha = 0.56f))
                                        .border(0.5.dp, colors.hairline.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.md))
                                        .clickable { onSelectShortcut(sc) }
                                        .padding(vertical = 9.dp, horizontal = 4.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    StarXSculptedModuleIcon(id = sc.sculptedIcon, contentDescription = null, size = 30.dp, active = false)
                                    Text(sc.shortLabel, color = colors.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                    HorizontalDivider(color = colors.hairline.copy(alpha = 0.5f))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        if (settingsItem != null) {
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.contentSurface.copy(alpha = 0.72f))
                                    .border(0.5.dp, colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { onSelect(settingsItem) }
                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                StarXSculptedModuleIcon(id = settingsItem.sculptedIcon, contentDescription = null, size = 22.dp, active = settingsItem == selected)
                                Text("Settings", color = colors.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                            }
                        }
                        if (devItem != null) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("DEV:", color = colors.textMuted, fontSize = 10.sp, fontFamily = fonts.mono)
                                Text("Design Lab", color = colors.textSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium, modifier = Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).clickable { onSelect(devItem) }.padding(horizontal = 6.dp, vertical = 4.dp))
                                devShortcuts.forEach { ds ->
                                    Text(ds.shortLabel, color = colors.textSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium, modifier = Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).clickable { onSelectShortcut(ds) }.padding(horizontal = 6.dp, vertical = 4.dp))
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                }
                // Subtle scroll hint fade at bottom edge of compact phone launcher sheet
                if (isCompact) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .height(28.dp)
                            .background(Brush.verticalGradient(listOf(Color.Transparent, colors.contentSurface.copy(alpha = 0.72f))))
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StarXCommandPaletteOverlay(
    destinations: List<StarXDestination>,
    recents: List<StarXDestination>,
    snapshot: StarXWorkspaceSnapshot,
    orbIdentity: StarXOrbIdentity = StarXOrbIdentity.PRISM,
    aiState: StarXIntelligenceState = StarXIntelligenceState.IDLE,
    activeThemeMode: StarXLiquidThemeMode = StarXLiquidThemeMode.DARK,
    onSearch: (String) -> Unit,
    onSetTheme: (StarXLiquidThemeMode) -> Unit,
    onSelectDestination: (StarXDestination) -> Unit,
    onToggleWindowToolbar: () -> Unit = {},
    onDismiss: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var query by remember { mutableStateOf("") }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = if (colors.isDark) 0.36f else 0.18f))
            .clickable(onClick = onDismiss)
            .padding(top = 42.dp, start = 16.dp, end = 16.dp, bottom = 18.dp),
        contentAlignment = Alignment.TopCenter
    ) {
        val palMaxH = (maxHeight - 8.dp).coerceAtLeast(320.dp)
        StarXGlassSurface(
            variant = StarXLiquidVariant.SPATIAL,
            shape = RoundedCornerShape(StarXRadii.glass),
            cornerRadiusDp = StarXRadii.glass,
            modifier = Modifier.widthIn(max = StarXSpacing.commandMaxWidth).fillMaxWidth().heightIn(max = palMaxH).clickable(enabled = false) {}
        ) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically) {
                        StarXIntelligenceCore(size = 24.dp, form = orbIdentity, state = aiState)
                        Text("StarX Command", color = colors.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                    }
                    Text("Scope: ${snapshot.activeWorkspaceName}", color = colors.textMuted, fontSize = 11.sp, fontFamily = fonts.mono)
                }
                OutlinedTextField(
                    value = query,
                    onValueChange = {
                        query = it
                        onSearch(it)
                    },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = colors.textSecondary, modifier = Modifier.size(18.dp)) },
                    placeholder = { Text("Ask StarX, jump to module, switch theme, or search records…", color = colors.textMuted, fontSize = 13.sp) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                if (query.isBlank()) {
                    Text("QUICK INTELLIGENCE ACTIONS", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "Ask StarX" to { onSelectDestination(StarXDestination.PLAYGROUND) },
                            "Review Approvals (${snapshot.autopilotApprovals.size})" to { onSelectDestination(StarXDestination.AUTOPILOT) },
                            "AI Workforce" to { onSelectDestination(StarXDestination.WORKFORCE) },
                            "Knowledge Studio" to { onSelectDestination(StarXDestination.KNOWLEDGE) },
                            "Toggle Window Controls" to onToggleWindowToolbar
                        ).forEach { (lbl, act) ->
                            Text(
                                lbl,
                                color = colors.textPrimary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.56f else 0.72f))
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable(onClick = act)
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }

                if (query.isBlank() && recents.isNotEmpty()) {
                    Text("RECENTS", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        recents.take(4).forEach { dest ->
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(colors.contentSurface.copy(alpha = if (colors.isDark) 0.52f else 0.68f))
                                    .border(0.5.dp, colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { onSelectDestination(dest) }
                                    .padding(horizontal = 10.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                StarXSculptedModuleIcon(id = dest.sculptedIcon, contentDescription = null, size = 16.dp, monochromeInDock = true)
                                Text(dest.shortLabel, color = colors.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                }

                // All 8 appearance modes discoverable right from the Intelligence Command Palette
                if (query.isBlank() || query.contains("theme", true) || query.contains("mode", true) || query.contains("light", true) || query.contains("dark", true) || query.contains("oled", true)) {
                    Text("APPEARANCE MODES (8)", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        StarXLiquidThemeMode.entries.forEach { m ->
                            val isActiveMode = m == activeThemeMode
                            Text(
                                if (isActiveMode) "✓ ${m.label}" else m.label,
                                color = if (isActiveMode) colors.onAccent else colors.textPrimary,
                                fontSize = 11.sp,
                                fontWeight = if (isActiveMode) FontWeight.SemiBold else FontWeight.Medium,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(StarXRadii.capsule))
                                    .background(if (isActiveMode) colors.accent else colors.contentSurface.copy(alpha = if (colors.isDark) 0.48f else 0.64f))
                                    .border(0.5.dp, if (isActiveMode) colors.accent else colors.hairline.copy(alpha = 0.65f), RoundedCornerShape(StarXRadii.capsule))
                                    .clickable { onSetTheme(m) }
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                val matchingDest = destinations.filter { !it.debugOnly && (query.isBlank() || it.label.contains(query, true) || it.shortLabel.contains(query, true) || it.group.label.contains(query, true)) }
                Text("NAVIGATION", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                matchingDest.take(5).forEachIndexed { idx, dest ->
                    val highlighted = idx == 0 && query.isNotBlank()
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(StarXRadii.md))
                            .background(if (highlighted) colors.hoverSurface.copy(alpha = 0.72f) else Color.Transparent)
                            .clickable { onSelectDestination(dest) }
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        StarXSculptedModuleIcon(id = dest.sculptedIcon, contentDescription = null, size = 20.dp, monochromeInDock = true)
                        Text(dest.label, color = colors.textPrimary, fontSize = 13.sp, fontWeight = if (highlighted) FontWeight.SemiBold else FontWeight.Medium)
                        Spacer(Modifier.weight(1f))
                        Text(dest.group.label, color = colors.textMuted, fontSize = 11.sp)
                    }
                }

                if (snapshot.searchResults.isNotEmpty()) {
                    Text("WORKSPACE RECORDS", color = colors.textMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                    snapshot.searchResults.take(4).forEach { hit ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(StarXRadii.sm)).background(colors.contentSurface.copy(alpha = 0.78f)).padding(10.dp),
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

                HorizontalDivider(color = colors.hairline.copy(alpha = 0.45f))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("↑↓ Navigate   •   Enter Open   •   Esc Close", color = colors.textMuted, fontSize = 10.5.sp, fontFamily = fonts.mono)
                    Text("${matchingDest.size} destinations", color = colors.textMuted, fontSize = 11.sp)
                }
            }
        }
    }
}

@Composable
private fun StarXOnboardingModal(
    workspaceName: String,
    onOpenConnect: () -> Unit,
    onDismiss: () -> Unit
) {
    val colors = LocalStarXLiquidColors.current
    val fonts = LocalStarXFonts.current
    var step by remember { mutableStateOf(0) }
    val steps = listOf("1 · Workspace", "2 · Channels", "3 · Autonomy")
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = if (colors.isDark) 0.72f else 0.36f))
            .clickable(onClick = onDismiss)
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        StarXGlassSurface(
            variant = StarXLiquidVariant.FROSTED,
            shape = RoundedCornerShape(StarXRadii.glass),
            cornerRadiusDp = StarXRadii.glass,
            modifier = Modifier.widthIn(max = 560.dp).fillMaxWidth().clickable(enabled = false) {}
        ) {
            Column(Modifier.fillMaxWidth().padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        StarXIntelligenceCore(size = 34.dp, form = StarXOrbIdentity.PRISM, state = StarXIntelligenceState.IDLE)
                        Column {
                            Text("Workspace Onboarding", color = colors.textPrimary, fontSize = 19.sp, fontWeight = FontWeight.SemiBold, fontFamily = fonts.display)
                            Text("Guided flow preview  ·  Backend checklist API ready", color = colors.textMuted, fontSize = 10.5.sp, fontFamily = fonts.mono)
                        }
                    }
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "Close onboarding", tint = colors.textSecondary) }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    steps.forEachIndexed { idx, lbl ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(StarXRadii.capsule))
                                .background(if (idx == step) colors.accent else colors.contentSurface)
                                .border(0.5.dp, if (idx == step) colors.accent else colors.hairline, RoundedCornerShape(StarXRadii.capsule))
                                .clickable { step = idx }
                                .padding(vertical = 7.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(lbl, color = if (idx == step) colors.onAccent else colors.textSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                when (step) {
                    0 -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Confirm business identity", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        Text("Workspace: $workspaceName  ·  Locale: Europe/Berlin (EUR)", color = colors.textSecondary, fontSize = 12.5.sp)
                        Text("Add hours, services, and emergency policy so AI workers answer accurately without guessing.", color = colors.textMuted, fontSize = 12.sp, lineHeight = 17.sp)
                    }
                    1 -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Connect approved customer channels", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        Text("Meta App Review approved (11/11 live permissions, 4/4 active webhooks): WhatsApp Business, Instagram DM, Facebook Messenger, and Catalog are ready to connect per workspace.", color = colors.textSecondary, fontSize = 12.sp, lineHeight = 17.sp)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            StarXStatusBadge("WhatsApp · Approved", StarXStatusTone.SUCCESS)
                            StarXStatusBadge("Instagram · Approved", StarXStatusTone.SUCCESS)
                            StarXStatusBadge("Messenger · Approved", StarXStatusTone.SUCCESS)
                        }
                        Text("Embedded Signup popup remains disabled (Config ID pending). 7-day HUMAN_AGENT tag requires separate Meta approval.", color = colors.textMuted, fontSize = 10.5.sp, fontFamily = fonts.mono)
                    }
                    else -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Default safety: Level 2 Supervised", color = colors.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        Text("Your AI Workforce drafts replies and handles bookings automatically, while bulk exports, refunds, and campaign changes always require live owner sign-off.", color = colors.textSecondary, fontSize = 12.sp, lineHeight = 17.sp)
                        Text("Offline outbox only queues safe edits — sensitive approvals never run offline.", color = colors.textMuted, fontSize = 11.sp, fontFamily = fonts.mono)
                    }
                }
                HorizontalDivider(color = colors.hairline.copy(alpha = 0.5f))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(if (step > 0) "Back" else "Skip preview", color = colors.textSecondary, fontSize = 12.sp, fontWeight = FontWeight.Medium, modifier = Modifier.clickable { if (step > 0) step-- else onDismiss() }.padding(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (step == 1) {
                            Text("Open Connect", color = colors.accentOnSurface, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).border(0.75.dp, colors.accent.copy(alpha = 0.6f), RoundedCornerShape(StarXRadii.capsule)).clickable(onClick = onOpenConnect).padding(horizontal = 14.dp, vertical = 8.dp))
                        }
                        Box(
                            modifier = Modifier.clip(RoundedCornerShape(StarXRadii.capsule)).background(colors.accent).clickable { if (step < 2) step++ else onDismiss() }.padding(horizontal = 18.dp, vertical = 8.dp)
                        ) {
                            Text(if (step < 2) "Next step" else "Finish setup", color = colors.onAccent, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}
