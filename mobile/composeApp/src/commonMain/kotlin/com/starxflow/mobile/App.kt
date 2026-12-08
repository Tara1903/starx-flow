package com.starxflow.mobile

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.TaskAlt
import androidx.compose.material.icons.filled.Science
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.TextButton
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.koin.compose.koinInject
import com.starxflow.mobile.ui.components.GlassSurface
import com.starxflow.mobile.ui.components.GlassTier
import com.starxflow.mobile.ui.components.StarXAvatar
import com.starxflow.mobile.ui.components.StarXButton
import com.starxflow.mobile.ui.components.StarXCard
import com.starxflow.mobile.ui.components.StarXIconButton
import com.starxflow.mobile.ui.screens.AgentScreen
import com.starxflow.mobile.ui.screens.AiPlaygroundScreen
import com.starxflow.mobile.ui.screens.AnalyticsScreen
import com.starxflow.mobile.ui.screens.AuthScreen
import com.starxflow.mobile.ui.screens.CalendarScreen
import com.starxflow.mobile.ui.screens.CrmScreen
import com.starxflow.mobile.ui.screens.DashboardScreen
import com.starxflow.mobile.ui.screens.InboxScreen
import com.starxflow.mobile.ui.screens.OrdersScreen
import com.starxflow.mobile.ui.screens.SettingsScreen
import com.starxflow.mobile.ui.screens.TasksScreen
import com.starxflow.mobile.ui.screens.WorkflowScreen
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.mobile.ui.theme.StarXStatusWarning
import com.starxflow.mobile.ui.theme.LiquidEmerald
import com.starxflow.mobile.ui.theme.StarXBlack
import com.starxflow.mobile.ui.theme.StarXBorder
import com.starxflow.mobile.ui.theme.StarXBorderEmerald
import com.starxflow.mobile.ui.theme.StarXCharcoal
import com.starxflow.mobile.ui.theme.StarXDarkSurface
import com.starxflow.mobile.ui.theme.StarXElevatedSurface
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXScrim
import com.starxflow.mobile.ui.theme.StarXSecondaryBg
import com.starxflow.mobile.ui.theme.StarXStatusActive
import com.starxflow.mobile.ui.theme.StarXTextMuted
import com.starxflow.mobile.ui.theme.StarXTextPrimary
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.mobile.ui.theme.StarXTheme
import com.starxflow.mobile.ui.theme.StarXThemeMode
import com.starxflow.mobile.ui.theme.LocalStarXColors
import com.starxflow.mobile.ui.theme.navigationReflection
import com.starxflow.mobile.ui.theme.rememberNavigationFeedback
import com.starxflow.mobile.ui.viewmodel.AgentViewModel
import com.starxflow.mobile.ui.viewmodel.AuthViewModel
import com.starxflow.mobile.ui.viewmodel.CalendarViewModel
import com.starxflow.mobile.ui.viewmodel.CrmViewModel
import com.starxflow.mobile.ui.viewmodel.DashboardViewModel
import com.starxflow.mobile.ui.viewmodel.InboxViewModel
import com.starxflow.mobile.ui.viewmodel.OrdersViewModel
import com.starxflow.mobile.ui.viewmodel.SettingsViewModel
import com.starxflow.mobile.ui.viewmodel.TasksViewModel
import com.starxflow.mobile.ui.viewmodel.WorkflowViewModel
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.Constants
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.notifications.MobileNotificationController
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.MutationStatus
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.repository.AgentRepository
import com.starxflow.shared.domain.repository.AuthRepository
import com.starxflow.shared.domain.repository.CalendarRepository
import com.starxflow.shared.domain.repository.CrmRepository
import com.starxflow.shared.domain.repository.DashboardRepository
import com.starxflow.shared.domain.repository.InboxRepository
import com.starxflow.shared.domain.repository.OrdersRepository
import com.starxflow.shared.domain.repository.TasksRepository
import com.starxflow.shared.domain.repository.WorkflowRepository
import com.starxflow.shared.telemetry.RemoteConfigProvider
import com.starxflow.shared.telemetry.StarXTelemetry
import com.starxflow.shared.telemetry.traceSuspend

enum class NavigationTab(val label: String, val icon: ImageVector) {
    DASHBOARD("Home", Icons.Default.Dashboard),
    INBOX("Inbox", Icons.Default.Chat),
    AGENTS("AI Fleet", Icons.Default.SmartToy),
    CALENDAR("Calendar", Icons.Default.CalendarToday),
    MORE("More", Icons.Default.MoreHoriz),
    // Sub-screens routed through More
    CRM("Leads", Icons.Default.Group),
    ORDERS("Orders", Icons.Default.ShoppingBag),
    TASKS("Tasks", Icons.Default.TaskAlt),
    AUTOMATION("Flows", Icons.Default.Bolt),
    ANALYTICS("Analytics", Icons.Default.BarChart),
    SETTINGS("Settings", Icons.Default.Settings),
    PLAYGROUND("AI Playground", Icons.Default.Science)
}

private val ForegroundOnlyNetworkEvents = flowOf(Unit)

@Composable
fun App(
    initialRouteTab: String? = null,
    initialRouteWorkspace: String? = null,
    initialRouteEntityId: String? = null,
    initialRouteEventType: String? = null,
    appVersionCode: Long = 1L,
    networkEvents: Flow<Unit> = ForegroundOnlyNetworkEvents
) {
    val secureStorage: SecureStorage = koinInject()
    var themeMode by remember {
        mutableStateOf(StarXThemeMode.fromStorage(secureStorage.getString("starx_theme_mode")))
    }

    StarXTheme(themeMode = themeMode) {
        // Resolve Repositories and Services from Koin
        val authRepo: AuthRepository = koinInject()
        val lifecycle = LocalLifecycleOwner.current.lifecycle
        val apiClient: StarXApiClient = koinInject()
        val dashboardRepo: DashboardRepository = koinInject()
        val inboxRepo: InboxRepository = koinInject()
        val crmRepo: CrmRepository = koinInject()
        val calendarRepo: CalendarRepository = koinInject()
        val agentRepo: AgentRepository = koinInject()
        val workflowRepo: WorkflowRepository = koinInject()
        val ordersRepo: OrdersRepository = koinInject()
        val tasksRepo: TasksRepository = koinInject()
        val offlineSyncManager: OfflineSyncManager = koinInject()
        val notificationController: MobileNotificationController = koinInject()
        val telemetry: StarXTelemetry = koinInject()
        val remoteConfigProvider: RemoteConfigProvider = koinInject()
        val appScope = rememberCoroutineScope()

        // Remember ViewModels with repository bindings
        val authViewModel = remember { AuthViewModel(authRepo, telemetry) }
        val currentUser by authViewModel.currentUser.collectAsState()
        var restoringSession by remember(authRepo) { mutableStateOf(true) }
        val syncStatus by offlineSyncManager.status.collectAsState()
        val notificationPrefs by notificationController.preferences.collectAsState()
        val notificationFeed by notificationController.feed.collectAsState()
        val remoteConfig by remoteConfigProvider.config.collectAsState()
        val telemetryConsent by telemetry.consentEnabled.collectAsState()
        val pushState = rememberDevicePushRegistration(currentUser?.organizationId, notificationController)
        var updateState by remember {
            mutableStateOf(
                AppUpdateUiState(
                    dismissedVersionCode = secureStorage.getString("starx_dismissed_update_vc")?.toIntOrNull()
                )
            )
        }
        var forceShowUpdateDialog by remember { mutableStateOf(false) }

        fun triggerUpdateCheck(manual: Boolean = false) {
            if (updateState.isChecking || updateState.isDownloading) return
            updateState = updateState.copy(isChecking = true, error = if (manual) null else updateState.error)
            appScope.launch {
                when (val res = authRepo.getLatestAppRelease()) {
                    is StarXResult.Success -> {
                        val release = res.data
                        val dismissed = if (release.versionCode > AppUpdatePlatform.currentVersionCode()) {
                            secureStorage.getString("starx_dismissed_update_vc")?.toIntOrNull()
                        } else null
                        updateState = updateState.copy(
                            latestRelease = release,
                            isChecking = false,
                            error = null,
                            dismissedVersionCode = dismissed
                        )
                        if (manual && release.approved && release.versionCode > updateState.installedVersionCode) {
                            forceShowUpdateDialog = true
                        }
                        telemetry.logEvent(
                            "app_update_checked",
                            mapOf(
                                "installed" to updateState.installedVersionCode.toString(),
                                "latest" to release.versionCode.toString(),
                                "has_update" to (release.approved && release.versionCode > updateState.installedVersionCode).toString()
                            )
                        )
                    }
                    is StarXResult.Error -> {
                        updateState = updateState.copy(
                            isChecking = false,
                            error = if (manual) res.message else updateState.error
                        )
                    }
                    StarXResult.Loading -> Unit
                }
            }
        }

        fun startInAppUpdate() {
            val manifest = updateState.latestRelease ?: return
            if (updateState.isDownloading) return
            updateState = updateState.copy(
                isDownloading = true,
                bytesDownloaded = 0L,
                totalBytes = manifest.bytes,
                downloadStage = "Connecting to StarX release server…",
                error = null
            )
            appScope.launch {
                val result = AppUpdatePlatform.downloadVerifyAndInstall(manifest) { downloaded, total, stage ->
                    updateState = updateState.copy(
                        bytesDownloaded = downloaded,
                        totalBytes = if (total > 0L) total else manifest.bytes,
                        downloadStage = stage
                    )
                }
                result.fold(
                    onSuccess = {
                        updateState = updateState.copy(
                            isDownloading = false,
                            downloadStage = "Installer launched — complete installation on device."
                        )
                        telemetry.logEvent(
                            "app_update_installer_launched",
                            mapOf("target" to manifest.versionCode.toString())
                        )
                    },
                    onFailure = { err ->
                        updateState = updateState.copy(
                            isDownloading = false,
                            downloadStage = null,
                            error = err.message ?: "Update installation failed."
                        )
                        telemetry.logEvent(
                            "app_update_failed",
                            mapOf("reason" to (err.message ?: "unknown").take(80))
                        )
                    }
                )
            }
        }

        LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
            triggerUpdateCheck(manual = false)
        }

        LaunchedEffect(authRepo) {
            triggerUpdateCheck(manual = false)
            try {
                authRepo.restoreSession()
            } finally {
                restoringSession = false
            }
            remoteConfigProvider.refresh()
        }
        LaunchedEffect(authRepo, networkEvents, restoringSession) {
            if (!restoringSession && authRepo.currentUser.value == null && authRepo.hasSavedSession()) {
                networkEvents.collect {
                    if (authRepo.currentUser.value == null && authRepo.hasSavedSession()) {
                        authRepo.restoreSession()
                    }
                }
            }
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(StarXBlack)
                .statusBarsPadding()
        ) {
            if (restoringSession && currentUser == null) {
                CircularProgressIndicator(
                    modifier = Modifier.align(Alignment.Center),
                    color = StarXGreen
                )
            } else if (currentUser == null) {
                AuthScreen(viewModel = authViewModel)
            } else {
                val dashboardViewModel = remember(currentUser?.id, currentUser?.organizationId) { DashboardViewModel(dashboardRepo) }
                val inboxViewModel = remember(currentUser?.id, currentUser?.organizationId) { InboxViewModel(inboxRepo) }
                val crmViewModel = remember(currentUser?.id, currentUser?.organizationId) { CrmViewModel(crmRepo) }
                val calendarViewModel = remember(currentUser?.id, currentUser?.organizationId) { CalendarViewModel(calendarRepo) }
                val agentViewModel = remember(currentUser?.id, currentUser?.organizationId) { AgentViewModel(agentRepo) }
                val workflowViewModel = remember(currentUser?.id, currentUser?.organizationId) { WorkflowViewModel(workflowRepo) }
                val ordersViewModel = remember(currentUser?.id, currentUser?.organizationId) { OrdersViewModel(ordersRepo) }
                val tasksViewModel = remember(currentUser?.id, currentUser?.organizationId) { TasksViewModel(tasksRepo) }
                val settingsViewModel = remember(currentUser?.id, currentUser?.organizationId) { SettingsViewModel(authRepo) }

                DisposableEffect(
                    dashboardViewModel,
                    inboxViewModel,
                    crmViewModel,
                    calendarViewModel,
                    agentViewModel,
                    workflowViewModel,
                    ordersViewModel,
                    tasksViewModel,
                    settingsViewModel
                ) {
                    onDispose {
                        listOf(
                            dashboardViewModel,
                            inboxViewModel,
                            crmViewModel,
                            calendarViewModel,
                            agentViewModel,
                            workflowViewModel,
                            ordersViewModel,
                            tasksViewModel,
                            settingsViewModel
                        ).forEach { it.viewModelScope.cancel() }
                    }
                }

                val inboxState by inboxViewModel.uiState.collectAsState()
                val settingsState by settingsViewModel.uiState.collectAsState()
                val unreadTotal = inboxState.conversations.sumOf { it.unreadCount }

                var currentTab by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf(NavigationTab.DASHBOARD) }
                var inboxAlertTarget by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf<String?>(null) }
                var showMoreSheet by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf(false) }
                val uriHandler = LocalUriHandler.current
                val navigationFeedback = rememberNavigationFeedback()
                var webLaunchFailed by remember(showMoreSheet) { mutableStateOf(false) }
                var showNotificationsSheet by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf(false) }
                var showWorkspaceSheet by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf(false) }

                PlatformBackHandler(
                    enabled = showWorkspaceSheet || showNotificationsSheet || showMoreSheet || currentTab != NavigationTab.DASHBOARD
                ) {
                    when {
                        showWorkspaceSheet -> showWorkspaceSheet = false
                        showNotificationsSheet -> showNotificationsSheet = false
                        showMoreSheet -> showMoreSheet = false
                        currentTab != NavigationTab.DASHBOARD -> currentTab = NavigationTab.DASHBOARD
                    }
                }

                LaunchedEffect(currentUser?.id, currentUser?.organizationId) {
                    telemetry.setWorkspaceContext(currentUser?.organizationId)
                    currentUser?.organizationId?.let {
                        telemetry.logEvent("workspace_selected")
                    }
                    offlineSyncManager.refreshStatus()
                    notificationController.loadPreferences()
                }

                LaunchedEffect(lifecycle, networkEvents, currentUser?.id, currentUser?.organizationId) {
                    lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                        networkEvents.collect {
                            val status = offlineSyncManager.status.value
                            if (status.pendingCount > 0 || status.failedCount > 0) {
                                val summary = telemetry.traceSuspend("offline_sync") {
                                    offlineSyncManager.syncPending(automatic = true)
                                }
                                if (!summary.skippedDueToSession && (summary.syncedCount > 0 || summary.failedCount > 0)) {
                                    telemetry.logEvent(
                                        "offline_sync_completed",
                                        mapOf("synced" to summary.syncedCount.toString(), "failed" to summary.failedCount.toString())
                                    )
                                }
                            }
                            notificationController.loadFeed()
                        }
                    }
                }

                LaunchedEffect(currentTab, currentUser?.id) {
                    val event = when (currentTab) {
                        NavigationTab.DASHBOARD -> "dashboard_opened"
                        NavigationTab.INBOX -> "inbox_opened"
                        NavigationTab.CRM -> "crm_opened"
                        NavigationTab.CALENDAR -> "calendar_opened"
                        NavigationTab.AGENTS -> "agents_opened"
                        NavigationTab.AUTOMATION -> "automation_opened"
                        NavigationTab.ANALYTICS -> "analytics_opened"
                        NavigationTab.ORDERS, NavigationTab.TASKS, NavigationTab.SETTINGS, NavigationTab.PLAYGROUND, NavigationTab.MORE -> null
                    }
                    if (event != null) telemetry.logEvent(event)
                }

                LaunchedEffect(initialRouteTab, initialRouteWorkspace, initialRouteEntityId, initialRouteEventType, currentUser?.id, currentUser?.organizationId) {
                    if (initialRouteWorkspace != null && initialRouteWorkspace != currentUser?.organizationId) return@LaunchedEffect
                    val targetTab = when (initialRouteTab) {
                        "inbox" -> NavigationTab.INBOX
                        "calendar" -> NavigationTab.CALENDAR
                        "crm" -> NavigationTab.CRM
                        "orders" -> NavigationTab.ORDERS
                        "tasks" -> NavigationTab.TASKS
                        "settings" -> NavigationTab.SETTINGS
                        "agents" -> NavigationTab.AGENTS
                        "automation" -> NavigationTab.AUTOMATION
                        "analytics" -> NavigationTab.ANALYTICS
                        "dashboard" -> NavigationTab.DASHBOARD
                        else -> null
                    }
                    if (targetTab != null) {
                        val navTrace = telemetry.startTrace("notification_navigation")
                        navTrace.putAttribute("target_tab", targetTab.name.lowercase())
                        currentTab = targetTab
                        if (targetTab == NavigationTab.INBOX) inboxAlertTarget = initialRouteEntityId
                        telemetry.logEvent(
                            "notification_opened",
                            mapOf(
                                "target_tab" to targetTab.name.lowercase(),
                                "event_type" to (initialRouteEventType ?: "push")
                            )
                        )
                        navTrace.stop()
                    }
                }

                LaunchedEffect(currentTab, inboxAlertTarget, inboxState.conversations) {
                    val target = inboxAlertTarget ?: return@LaunchedEffect
                    if (currentTab != NavigationTab.INBOX) {
                        inboxAlertTarget = null
                        return@LaunchedEffect
                    }
                    inboxState.conversations.firstOrNull { it.id == target }?.let {
                        inboxViewModel.selectConversation(it)
                        inboxAlertTarget = null
                    }
                }

                // Main Authenticated Command Center Shell
                Column(modifier = Modifier.fillMaxSize()) {
                    // Top App Header
                    GlassSurface(
                        tier = GlassTier.SUBTLE,
                        shape = RoundedCornerShape(bottomStart = 16.dp, bottomEnd = 16.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable {
                                        showWorkspaceSheet = true
                                        settingsViewModel.loadAll()
                                    }
                                    .padding(vertical = 2.dp, horizontal = 4.dp)
                            ) {
                                StarXAvatar(
                                    name = currentUser?.businessName ?: "StarX",
                                    size = 36.dp
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            text = currentUser?.businessName ?: "StarX Enterprise",
                                            color = StarXTextPrimary,
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Icon(
                                            imageVector = Icons.Default.SwapHoriz,
                                            contentDescription = "Switch workspace",
                                            tint = StarXGreen,
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Box(
                                            modifier = Modifier
                                                .size(6.dp)
                                                .clip(CircleShape)
                                                .background(StarXGreen)
                                        )
                                        Spacer(modifier = Modifier.width(5.dp))
                                        Text(
                                            text = "${currentUser?.name ?: "Leader"} • ${currentUser?.role?.uppercase() ?: "OWNER"}",
                                            color = StarXTextSecondary,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            }

                            val alertBadgeCount = unreadTotal + notificationFeed.unreadCount + syncStatus.pendingCount + syncStatus.failedCount + syncStatus.rejectedCount
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (updateState.hasUpdate) {
                                    val pillColor = if (updateState.isMandatory) StarXStatusWarning else StarXGreen
                                    Row(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(14.dp))
                                            .background(pillColor.copy(alpha = 0.18f))
                                            .border(1.dp, pillColor, RoundedCornerShape(14.dp))
                                            .clickable { forceShowUpdateDialog = true }
                                            .padding(horizontal = 9.dp, vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Download,
                                            contentDescription = "App update available",
                                            tint = pillColor,
                                            modifier = Modifier.size(14.dp)
                                        )
                                        Text(
                                            text = if (updateState.isDownloading) "Updating…" else "Update",
                                            color = pillColor,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(8.dp))
                                }
                                StarXIconButton(
                                    icon = Icons.Default.Notifications,
                                    onClick = {
                                        showNotificationsSheet = true
                                        appScope.launch { notificationController.loadFeed() }
                                    },
                                    contentDescription = "Notifications and Offline Sync",
                                    badgeCount = alertBadgeCount
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                StarXIconButton(
                                    icon = Icons.Default.ExitToApp,
                                    onClick = {
                                        notificationController.reset()
                                        authViewModel.logout()
                                    },
                                    contentDescription = "Sign Out",
                                    tint = StarXTextSecondary
                                )
                            }
                        }
                    }

                    // Remote Config maintenance or app update notice (non-intrusive Emerald Glass banner)
                    val requiresMinUpdate = appVersionCode < remoteConfig.minSupportedVersionCode
                    val hasRecommendedUpdate = remoteConfig.updateBannerEnabled && appVersionCode < remoteConfig.recommendedVersionCode
                    if ((remoteConfig.maintenanceActive && remoteConfig.maintenanceNotice.isNotBlank()) || requiresMinUpdate || hasRecommendedUpdate) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(if (requiresMinUpdate || remoteConfig.maintenanceActive) LiquidEmerald.Warning.copy(alpha = 0.18f) else StarXGreen.copy(alpha = 0.09f))
                                .padding(horizontal = 16.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = when {
                                        remoteConfig.maintenanceActive && remoteConfig.maintenanceNotice.isNotBlank() -> remoteConfig.maintenanceNotice
                                        requiresMinUpdate -> "Update required: Please install the latest StarX Flow build."
                                        else -> remoteConfig.updateMessage
                                    },
                                    color = StarXTextPrimary,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }
                    }

                    // Honest offline outbox banner: unconfirmed local mutations are never presented as server-saved
                    val queuedTotal = syncStatus.pendingCount + syncStatus.failedCount + syncStatus.rejectedCount
                    if (queuedTotal > 0) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    if (syncStatus.rejectedCount > 0) LiquidEmerald.Warning.copy(alpha = 0.18f) else StarXGreen.copy(alpha = 0.12f)
                                )
                                .clickable { showNotificationsSheet = true }
                                .padding(horizontal = 16.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (syncStatus.rejectedCount > 0) {
                                    "${syncStatus.rejectedCount} rejected, ${syncStatus.pendingCount + syncStatus.failedCount} queued offline"
                                } else {
                                    "${syncStatus.pendingCount + syncStatus.failedCount} offline change(s) pending server sync"
                                },
                                color = StarXTextPrimary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium
                            )
                            Text(
                                text = if (syncStatus.isSyncing) "Syncing..." else "Inspect",
                                color = StarXGreen,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    // Primary Screen Body with Crossfade
                    Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                        Crossfade(targetState = currentTab) { tab ->
                            when (tab) {
                                NavigationTab.DASHBOARD -> DashboardScreen(
                                    user = currentUser,
                                    viewModel = dashboardViewModel,
                                    onNavigateToInbox = { currentTab = NavigationTab.INBOX },
                                    onNavigateToCrm = { currentTab = NavigationTab.CRM },
                                    onNavigateToCalendar = { currentTab = NavigationTab.CALENDAR },
                                    onNavigateToAgents = { currentTab = NavigationTab.AGENTS },
                                    onNavigateToOrders = { currentTab = NavigationTab.ORDERS },
                                    onNavigateToTasks = { currentTab = NavigationTab.TASKS },
                                    onNavigateToAnalytics = { currentTab = NavigationTab.ANALYTICS },
                                    onNavigateToSettings = { currentTab = NavigationTab.SETTINGS }
                                )
                                NavigationTab.INBOX -> InboxScreen(viewModel = inboxViewModel)
                                NavigationTab.AGENTS -> AgentScreen(viewModel = agentViewModel)
                                NavigationTab.PLAYGROUND -> AiPlaygroundScreen(
                                    workspaceId = currentUser?.organizationId.orEmpty(),
                                    businessType = currentUser?.businessType.orEmpty(),
                                    previewAgentReply = apiClient::previewAgentReply
                                )
                                NavigationTab.CALENDAR -> CalendarScreen(viewModel = calendarViewModel)
                                NavigationTab.CRM -> CrmScreen(viewModel = crmViewModel)
                                NavigationTab.ORDERS -> OrdersScreen(viewModel = ordersViewModel)
                                NavigationTab.TASKS -> TasksScreen(viewModel = tasksViewModel)
                                NavigationTab.AUTOMATION -> WorkflowScreen(viewModel = workflowViewModel)
                                NavigationTab.ANALYTICS -> AnalyticsScreen(viewModel = dashboardViewModel)
                                NavigationTab.SETTINGS -> SettingsScreen(
                                    user = currentUser,
                                    viewModel = settingsViewModel,
                                    themeMode = themeMode,
                                    onChangeThemeMode = { next ->
                                        themeMode = next
                                        secureStorage.putString("starx_theme_mode", next.name.lowercase())
                                    },
                                    telemetryConsent = telemetryConsent,
                                    onChangeTelemetryConsent = { telemetry.setConsent(it) },
                                    onOpenNotificationsCenter = { showNotificationsSheet = true },
                                    onOpenWorkspacePicker = {
                                        showWorkspaceSheet = true
                                        settingsViewModel.loadAll()
                                    },
                                    onLogout = {
                                        notificationController.reset()
                                        authViewModel.logout()
                                    },
                                    updateState = updateState,
                                    onCheckForUpdates = { triggerUpdateCheck(manual = true) },
                                    onStartUpdate = { startInAppUpdate() }
                                )
                                NavigationTab.MORE -> DashboardScreen(
                                    user = currentUser,
                                    viewModel = dashboardViewModel,
                                    onNavigateToInbox = { currentTab = NavigationTab.INBOX },
                                    onNavigateToCrm = { currentTab = NavigationTab.CRM },
                                    onNavigateToCalendar = { currentTab = NavigationTab.CALENDAR },
                                    onNavigateToAgents = { currentTab = NavigationTab.AGENTS },
                                    onNavigateToOrders = { currentTab = NavigationTab.ORDERS },
                                    onNavigateToTasks = { currentTab = NavigationTab.TASKS },
                                    onNavigateToAnalytics = { currentTab = NavigationTab.ANALYTICS },
                                    onNavigateToSettings = { currentTab = NavigationTab.SETTINGS }
                                )
                            }
                        }
                    }
                }

                // Floating Liquid Glass Navigation Capsule Dock (Apple Liquid Glass + Linear Style)
                val hideBottomNav = currentTab == NavigationTab.INBOX &&
                    inboxState.selectedConversation != null &&
                    !showMoreSheet &&
                    !showNotificationsSheet &&
                    !showWorkspaceSheet
                if (!hideBottomNav) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .navigationBarsPadding()
                            .padding(bottom = 14.dp, start = 20.dp, end = 20.dp)
                    ) {
                    val navigationGlass = if (LocalStarXColors.current.isDark) {
                        Modifier.navigationReflection()
                    } else Modifier
                    GlassSurface(
                        tier = GlassTier.FOCAL,
                        shape = RoundedCornerShape(30.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .then(navigationGlass)
                                .selectableGroup()
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            horizontalArrangement = Arrangement.SpaceAround,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            listOf(
                                NavigationTab.DASHBOARD,
                                NavigationTab.INBOX,
                                NavigationTab.AGENTS,
                                NavigationTab.CALENDAR,
                                NavigationTab.MORE
                            ).forEach { tab ->
                                val isSelected = when (tab) {
                                    NavigationTab.MORE -> showMoreSheet || currentTab in listOf(
                                        NavigationTab.CRM,
                                        NavigationTab.ORDERS,
                                        NavigationTab.TASKS,
                                        NavigationTab.AUTOMATION,
                                        NavigationTab.ANALYTICS,
                                        NavigationTab.PLAYGROUND,
                                        NavigationTab.SETTINGS
                                    )
                                    else -> currentTab == tab && !showMoreSheet
                                }

                                val scale by animateFloatAsState(
                                    targetValue = if (isSelected) 1.05f else 1.0f,
                                    animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium)
                                )

                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp)
                                        .scale(scale)
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(if (isSelected) StarXGreen.copy(alpha = 0.16f) else Color.Transparent)
                                        .selectable(selected = isSelected, role = Role.Tab) {
                                            if (tab != currentTab) navigationFeedback()
                                            if (tab == NavigationTab.MORE) {
                                                showMoreSheet = !showMoreSheet
                                            } else {
                                                showMoreSheet = false
                                                currentTab = tab
                                            }
                                        }
                                        .padding(vertical = 6.dp)
                                ) {
                                    Box {
                                        Icon(
                                            imageVector = tab.icon,
                                            contentDescription = null,
                                            tint = if (isSelected) StarXGreen else StarXTextMuted,
                                            modifier = Modifier.size(21.dp)
                                        )
                                        if (tab == NavigationTab.INBOX && unreadTotal > 0) {
                                            Box(
                                                modifier = Modifier
                                                    .align(Alignment.TopEnd)
                                                    .size(8.dp)
                                                    .clip(CircleShape)
                                                    .background(StarXGreen)
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(
                                        text = tab.label,
                                        color = if (isSelected) StarXGreen else StarXTextMuted,
                                        fontSize = 10.sp,
                                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium
                                    )
                                }
                            }
                        }
                    }
                }
                }

                // "More" Liquid Glass Hub Sheet
                AnimatedVisibility(
                    visible = showMoreSheet,
                    enter = slideInVertically(initialOffsetY = { it }) + fadeIn(),
                    exit = slideOutVertically(targetOffsetY = { it }) + fadeOut(),
                    modifier = Modifier.align(Alignment.BottomCenter)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(StarXScrim)
                            .clickable { showMoreSheet = false },
                        contentAlignment = Alignment.BottomCenter
                    ) {
                        GlassSurface(
                            tier = GlassTier.FOCAL,
                            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = false) {}
                        ) {
                            Column(
                                modifier = Modifier
                                    .verticalScroll(rememberScrollState())
                                    .padding(24.dp)
                                    .navigationBarsPadding()
                                    .padding(bottom = 70.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(
                                            text = "Business tools",
                                            color = StarXTextPrimary,
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    StarXIconButton(
                                        icon = Icons.Default.Close,
                                        onClick = { showMoreSheet = false }
                                    )
                                }

                                Spacer(modifier = Modifier.height(16.dp))

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    MoreItemCard(
                                        title = "CRM & Leads",
                                        subtitle = "Customer database",
                                        icon = Icons.Default.Group,
                                        onClick = {
                                            currentTab = NavigationTab.CRM
                                            showMoreSheet = false
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
                                    MoreItemCard(
                                        title = "Orders",
                                        subtitle = "Sales & fulfillment",
                                        icon = Icons.Default.ShoppingBag,
                                        onClick = {
                                            currentTab = NavigationTab.ORDERS
                                            showMoreSheet = false
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    MoreItemCard(
                                        title = "Tasks",
                                        subtitle = "Staff action items",
                                        icon = Icons.Default.TaskAlt,
                                        onClick = {
                                            currentTab = NavigationTab.TASKS
                                            showMoreSheet = false
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
                                    MoreItemCard(
                                        title = "Automations",
                                        subtitle = "Operating flows",
                                        icon = Icons.Default.Bolt,
                                        onClick = {
                                            currentTab = NavigationTab.AUTOMATION
                                            showMoreSheet = false
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
                                }

                                Spacer(modifier = Modifier.height(12.dp))

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    MoreItemCard(
                                        title = "Analytics",
                                        subtitle = "Growth & Revenue",
                                        icon = Icons.Default.BarChart,
                                        onClick = {
                                            currentTab = NavigationTab.ANALYTICS
                                            showMoreSheet = false
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
                                    MoreItemCard(
                                        title = "Settings",
                                        subtitle = "Workspace & privacy",
                                        icon = Icons.Default.Settings,
                                        onClick = {
                                            currentTab = NavigationTab.SETTINGS
                                            showMoreSheet = false
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
                                }

                                Spacer(modifier = Modifier.height(16.dp))
                                MoreItemCard(
                                    title = "AI Playground",
                                    subtitle = "Preview a workspace AI reply without sending a customer message",
                                    icon = Icons.Default.Science,
                                    onClick = {
                                        currentTab = NavigationTab.PLAYGROUND
                                        showMoreSheet = false
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Spacer(modifier = Modifier.height(12.dp))
                                MoreItemCard(
                                    title = "Open web dashboard",
                                    subtitle = "Lead Finder, segments, sequences, calendar connections, waivers and recovery tools",
                                    icon = Icons.AutoMirrored.Filled.OpenInNew,
                                    onClick = {
                                        try {
                                            uriHandler.openUri("${Constants.DEFAULT_API_BASE_URL}/dashboard")
                                            showMoreSheet = false
                                        } catch (_: IllegalArgumentException) {
                                            webLaunchFailed = true
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Text(
                                    text = if (webLaunchFailed) {
                                        "A browser could not open. Visit the StarX Flow dashboard in your browser."
                                    } else {
                                        "Sign in and select the workspace in your browser. Access depends on your role and plan."
                                    },
                                    color = StarXTextMuted,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(top = 8.dp)
                                )
                            }
                        }
                    }
                }

                // Workspace Switcher Sheet
                AnimatedVisibility(
                    visible = showWorkspaceSheet,
                    enter = slideInVertically(initialOffsetY = { it }) + fadeIn(),
                    exit = slideOutVertically(targetOffsetY = { it }) + fadeOut(),
                    modifier = Modifier.align(Alignment.BottomCenter)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(StarXScrim)
                            .clickable { showWorkspaceSheet = false },
                        contentAlignment = Alignment.BottomCenter
                    ) {
                        GlassSurface(
                            tier = GlassTier.FOCAL,
                            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = false) {}
                        ) {
                            Column(
                                modifier = Modifier
                                    .verticalScroll(rememberScrollState())
                                    .padding(22.dp)
                                    .navigationBarsPadding()
                                    .padding(bottom = 70.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(
                                            text = "Switch Workspace",
                                            color = StarXTextPrimary,
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            text = "Data & alerts bind strictly to the active organization",
                                            color = StarXTextMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                    StarXIconButton(
                                        icon = Icons.Default.Close,
                                        onClick = { showWorkspaceSheet = false }
                                    )
                                }

                                if (settingsState.isLoading && settingsState.workspaces.isEmpty()) {
                                    Text("Loading workspaces...", color = StarXTextMuted, fontSize = 12.sp)
                                } else if (settingsState.workspaces.isEmpty()) {
                                    StarXCard(tier = GlassTier.SUBTLE) {
                                        Text(
                                            text = "${currentUser?.businessName ?: "Active Workspace"} (${currentUser?.role ?: "owner"})",
                                            color = StarXTextPrimary,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    }
                                } else {
                                    settingsState.workspaces.forEach { ws ->
                                        val isCurrent = ws.id == currentUser?.organizationId
                                        StarXCard(
                                            tier = if (isCurrent) GlassTier.PREMIUM else GlassTier.SUBTLE,
                                            onClick = {
                                                if (!isCurrent && !settingsState.isSwitchingWorkspace) {
                                                    settingsViewModel.switchWorkspace(ws) {
                                                        showWorkspaceSheet = false
                                                    }
                                                } else {
                                                    showWorkspaceSheet = false
                                                }
                                            }
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(
                                                        text = ws.name,
                                                        color = StarXTextPrimary,
                                                        fontSize = 14.sp,
                                                        fontWeight = FontWeight.SemiBold
                                                    )
                                                    Text(
                                                        text = "Role: ${ws.role.uppercase()}",
                                                        color = StarXTextSecondary,
                                                        fontSize = 11.sp
                                                    )
                                                }
                                                Text(
                                                    text = if (isCurrent) "Active" else if (settingsState.isSwitchingWorkspace) "..." else "Select",
                                                    color = StarXGreen,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Notifications & Offline Sync Drawer Sheet
                AnimatedVisibility(
                    visible = showNotificationsSheet,
                    enter = slideInVertically(initialOffsetY = { it }) + fadeIn(),
                    exit = slideOutVertically(targetOffsetY = { it }) + fadeOut(),
                    modifier = Modifier.align(Alignment.BottomCenter)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(StarXScrim)
                            .clickable { showNotificationsSheet = false },
                        contentAlignment = Alignment.BottomCenter
                    ) {
                        GlassSurface(
                            tier = GlassTier.FOCAL,
                            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = false) {}
                        ) {
                            Column(
                                modifier = Modifier
                                    .verticalScroll(rememberScrollState())
                                    .padding(22.dp)
                                    .navigationBarsPadding()
                                    .padding(bottom = 70.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(
                                            text = "Notification Center & Sync",
                                            color = StarXTextPrimary,
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            text = "Workspace alerts, delivery preferences, privacy & offline outbox",
                                            color = StarXTextMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                    StarXIconButton(
                                        icon = Icons.Default.Close,
                                        onClick = { showNotificationsSheet = false }
                                    )
                                }

                                // In-App Notification Feed
                                StarXCard(tier = GlassTier.PREMIUM) {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "Recent Alerts (${notificationFeed.unreadCount} unread)",
                                                color = StarXTextPrimary,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                            if (notificationFeed.unreadCount > 0) {
                                                Text(
                                                    text = "Mark all read",
                                                    color = StarXGreen,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    modifier = Modifier.clickable {
                                                        appScope.launch { notificationController.markFeedRead(markAll = true) }
                                                    }
                                                )
                                            }
                                        }
                                        if (notificationFeed.isLoading && notificationFeed.items.isEmpty()) {
                                            Text(
                                                text = "Loading recent workspace alerts...",
                                                color = StarXTextMuted,
                                                fontSize = 11.sp
                                            )
                                        } else if (notificationFeed.lastError != null && notificationFeed.items.isEmpty()) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "Could not load alert feed.",
                                                    color = StarXStatusWarning,
                                                    fontSize = 11.sp
                                                )
                                                Text(
                                                    text = "Retry",
                                                    color = StarXGreen,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    modifier = Modifier.clickable {
                                                        appScope.launch { notificationController.loadFeed() }
                                                    }
                                                )
                                            }
                                        } else if (notificationFeed.items.isEmpty()) {
                                            Text(
                                                text = "No recent alerts in this workspace yet.",
                                                color = StarXTextMuted,
                                                fontSize = 11.sp
                                            )
                                        } else {
                                            notificationFeed.items.take(5).forEach { alert ->
                                                val isUnread = alert.readAt == null
                                                Row(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .clip(RoundedCornerShape(10.dp))
                                                        .background(if (isUnread) StarXGreen.copy(alpha = 0.09f) else StarXDarkSurface)
                                                        .clickable {
                                                            appScope.launch { notificationController.markFeedRead(notificationId = alert.id) }
                                                            val routeHost = alert.deepLinkRoute
                                                                .removePrefix("starxflow://")
                                                                .substringBefore("/")
                                                                .lowercase()
                                                            currentTab = when (routeHost) {
                                                                "inbox" -> NavigationTab.INBOX
                                                                "calendar" -> NavigationTab.CALENDAR
                                                                "crm" -> NavigationTab.CRM
                                                                "orders" -> NavigationTab.ORDERS
                                                                "tasks" -> NavigationTab.TASKS
                                                                "settings" -> NavigationTab.SETTINGS
                                                                "agents" -> NavigationTab.AGENTS
                                                                "automation" -> NavigationTab.AUTOMATION
                                                                "analytics" -> NavigationTab.ANALYTICS
                                                                else -> NavigationTab.DASHBOARD
                                                            }
                                                            if (currentTab == NavigationTab.INBOX) {
                                                                inboxAlertTarget = alert.deepLinkRoute
                                                                    .removePrefix("starxflow://inbox/")
                                                                    .substringBefore('/')
                                                            }
                                                            telemetry.logEvent(
                                                                "notification_opened",
                                                                mapOf("source" to "in_app_feed", "event_type" to alert.eventType)
                                                            )
                                                            showNotificationsSheet = false
                                                        }
                                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text(
                                                            text = alert.title,
                                                            color = StarXTextPrimary,
                                                            fontSize = 12.sp,
                                                            fontWeight = if (isUnread) FontWeight.Bold else FontWeight.Medium
                                                        )
                                                        Text(
                                                            text = alert.body,
                                                            color = StarXTextSecondary,
                                                            fontSize = 10.sp
                                                        )
                                                    }
                                                    if (isUnread) {
                                                        Box(
                                                            modifier = Modifier
                                                                .padding(start = 8.dp)
                                                                .size(8.dp)
                                                                .clip(CircleShape)
                                                                .background(StarXGreen)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }

                                // Permission rationale / recovery banner if Android 13+ permission denied or Firebase not linked
                                if (!pushState.firebaseConfigured) {
                                    StarXCard(tier = GlassTier.SUBTLE) {
                                        Text(
                                            text = "Push transport status: Firebase google-services.json not present in this build. In-app feed remains active.",
                                            color = StarXTextMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                } else if (!pushState.permissionGranted) {
                                    StarXCard(tier = GlassTier.PREMIUM) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "Notifications Permission Needed",
                                                    color = StarXTextPrimary,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                                Text(
                                                    text = "Allow notifications for real-time WhatsApp/Instagram handoffs and booking alerts.",
                                                    color = StarXTextMuted,
                                                    fontSize = 10.sp
                                                )
                                            }
                                            pushState.requestOrSyncAction?.let { ask ->
                                                TextButton(onClick = ask) {
                                                    Text("Enable", color = StarXGreen, fontWeight = FontWeight.Bold)
                                                }
                                            }
                                        }
                                    }
                                }

                                // Offline Sync Queue Controls
                                StarXCard(tier = GlassTier.PREMIUM) {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "Offline Mutation Queue (${syncStatus.items.size})",
                                                color = StarXTextPrimary,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                            Text(
                                                text = if (syncStatus.isSyncing) "Syncing..." else "Sync Now",
                                                color = StarXGreen,
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.clickable(enabled = !syncStatus.isSyncing) {
                                                    appScope.launch { offlineSyncManager.syncPending() }
                                                }
                                            )
                                        }
                                        if (syncStatus.items.isEmpty()) {
                                            Text(
                                                text = "All workspace changes are synchronized with the server.",
                                                color = StarXTextMuted,
                                                fontSize = 11.sp
                                            )
                                        } else {
                                            syncStatus.items.take(4).forEach { item ->
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text(
                                                            text = "${item.entityType} (${item.status})",
                                                            color = if (item.status == MutationStatus.REJECTED.name) StarXStatusWarning else StarXTextPrimary,
                                                            fontSize = 11.sp,
                                                            fontWeight = FontWeight.Medium
                                                        )
                                                        val itemError = item.lastError
                                                        if (!itemError.isNullOrBlank()) {
                                                            Text(
                                                                text = itemError,
                                                                color = StarXTextMuted,
                                                                fontSize = 10.sp
                                                            )
                                                        }
                                                    }
                                                    if (item.status == MutationStatus.REJECTED.name || item.status == MutationStatus.FAILED.name) {
                                                        Text(
                                                            text = "Discard",
                                                            color = StarXTextSecondary,
                                                            fontSize = 11.sp,
                                                            modifier = Modifier
                                                                .padding(start = 8.dp)
                                                                .clickable {
                                                                    appScope.launch { offlineSyncManager.discardMutation(item.id) }
                                                                }
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }

                                // Privacy-Safe Push Notification & Category Preferences
                                StarXCard(tier = GlassTier.SUBTLE) {
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text("Push Alerts Enabled", color = StarXTextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                                Text("Linked devices: ${notificationPrefs.activeDevicesCount}", color = StarXTextMuted, fontSize = 11.sp)
                                                pushState.requestOrSyncAction?.let { registerDevice ->
                                                    TextButton(onClick = registerDevice) { Text("Sync this device") }
                                                }
                                            }
                                            Switch(
                                                checked = notificationPrefs.enabled,
                                                onCheckedChange = { checked ->
                                                    appScope.launch { notificationController.updatePreferences(enabled = checked) }
                                                }
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text("Privacy-Safe Previews", color = StarXTextPrimary, fontSize = 12.sp)
                                                Text("Mask customer details & health intake data on lock screen", color = StarXTextMuted, fontSize = 10.sp)
                                            }
                                            Switch(
                                                checked = notificationPrefs.previewMode == "privacy_safe",
                                                onCheckedChange = { safe ->
                                                    appScope.launch {
                                                        notificationController.updatePreferences(
                                                            previewMode = if (safe) "privacy_safe" else "standard"
                                                        )
                                                    }
                                                }
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Inbox & Human Handoffs", color = StarXTextSecondary, fontSize = 12.sp)
                                            Switch(
                                                checked = notificationPrefs.notifyInbox && notificationPrefs.notifyHandoffs,
                                                onCheckedChange = { v ->
                                                    appScope.launch {
                                                        notificationController.updatePreferences(notifyInbox = v, notifyHandoffs = v)
                                                    }
                                                }
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Appointments & Reminders", color = StarXTextSecondary, fontSize = 12.sp)
                                            Switch(
                                                checked = notificationPrefs.notifyBookings,
                                                onCheckedChange = { v ->
                                                    appScope.launch { notificationController.updatePreferences(notifyBookings = v) }
                                                }
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Leads, Tasks & Orders", color = StarXTextSecondary, fontSize = 12.sp)
                                            Switch(
                                                checked = notificationPrefs.notifyLeads && notificationPrefs.notifyTasks && notificationPrefs.notifyOrders,
                                                onCheckedChange = { v ->
                                                    appScope.launch {
                                                        notificationController.updatePreferences(
                                                            notifyLeads = v,
                                                            notifyTasks = v,
                                                            notifyOrders = v
                                                        )
                                                    }
                                                }
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Workflows & AI Workforce", color = StarXTextSecondary, fontSize = 12.sp)
                                            Switch(
                                                checked = notificationPrefs.notifyWorkflows && notificationPrefs.notifyAgents,
                                                onCheckedChange = { v ->
                                                    appScope.launch {
                                                        notificationController.updatePreferences(
                                                            notifyWorkflows = v,
                                                            notifyAgents = v
                                                        )
                                                    }
                                                }
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Account & Security Alerts", color = StarXTextSecondary, fontSize = 12.sp)
                                            Switch(
                                                checked = notificationPrefs.notifySecurity,
                                                onCheckedChange = { v ->
                                                    appScope.launch { notificationController.updatePreferences(notifySecurity = v) }
                                                }
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text("Diagnostics & Product Analytics", color = StarXTextPrimary, fontSize = 12.sp)
                                                Text("Crashlytics & anonymized performance metrics (zero PII)", color = StarXTextMuted, fontSize = 10.sp)
                                            }
                                            Switch(
                                                checked = telemetryConsent,
                                                onCheckedChange = { v -> telemetry.setConsent(v) }
                                            )
                                        }
                                    }
                                }

                                StarXCard(tier = GlassTier.SUBTLE) {
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text("Support & Help", color = StarXTextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                        Text(
                                            text = "Contact: ${Constants.SUPPORT_EMAIL}",
                                            color = StarXTextMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Native In-App Update Prompt & Progress Modal
            val manifestForDialog = updateState.latestRelease
            val showUpdateModal = manifestForDialog != null &&
                manifestForDialog.approved &&
                manifestForDialog.versionCode > updateState.installedVersionCode &&
                (updateState.shouldShowDialog || forceShowUpdateDialog || updateState.isDownloading)
            if (showUpdateModal && manifestForDialog != null) {
                val canDismiss = !updateState.isMandatory && !updateState.isDownloading
                val mbTenths = (manifestForDialog.bytes * 10L) / (1024L * 1024L)
                val sizeLabel = if (manifestForDialog.bytes > 0L) " • ${mbTenths / 10}.${mbTenths % 10} MB" else ""
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(StarXScrim)
                        .clickable {
                            if (canDismiss) {
                                forceShowUpdateDialog = false
                                secureStorage.putString("starx_dismissed_update_vc", manifestForDialog.versionCode.toString())
                                updateState = updateState.copy(dismissedVersionCode = manifestForDialog.versionCode)
                            }
                        }
                        .padding(20.dp),
                    contentAlignment = Alignment.Center
                ) {
                    GlassSurface(
                        tier = GlassTier.FOCAL,
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable(enabled = false) {}
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (updateState.isMandatory) "Required Update" else "StarX Flow Update Available",
                                    color = if (updateState.isMandatory) StarXStatusWarning else StarXTextPrimary,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                if (canDismiss) {
                                    StarXIconButton(
                                        icon = Icons.Default.Close,
                                        onClick = {
                                            forceShowUpdateDialog = false
                                            secureStorage.putString("starx_dismissed_update_vc", manifestForDialog.versionCode.toString())
                                            updateState = updateState.copy(dismissedVersionCode = manifestForDialog.versionCode)
                                        },
                                        contentDescription = "Dismiss update dialog"
                                    )
                                }
                            }

                            Text(
                                text = "Installed: v${updateState.installedVersionName} (build ${updateState.installedVersionCode}) → " +
                                    "New: v${manifestForDialog.versionName} (build ${manifestForDialog.versionCode})$sizeLabel",
                                color = StarXGreen,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )

                            if (manifestForDialog.releaseNotes.isNotEmpty()) {
                                StarXCard(tier = GlassTier.SUBTLE) {
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text("What's New", color = StarXTextPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                        manifestForDialog.releaseNotes.take(5).forEach { note ->
                                            Text(
                                                text = "• $note",
                                                color = StarXTextSecondary,
                                                fontSize = 11.sp,
                                                lineHeight = 16.sp
                                            )
                                        }
                                    }
                                }
                            }

                            if (updateState.isDownloading) {
                                if (updateState.totalBytes > 0L) {
                                    LinearProgressIndicator(
                                        progress = {
                                            (updateState.bytesDownloaded.toFloat() / updateState.totalBytes.toFloat()).coerceIn(0f, 1f)
                                        },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(6.dp)
                                            .clip(RoundedCornerShape(3.dp)),
                                        color = StarXGreen
                                    )
                                } else {
                                    LinearProgressIndicator(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(6.dp)
                                            .clip(RoundedCornerShape(3.dp)),
                                        color = StarXGreen
                                    )
                                }
                                Text(
                                    text = "${updateState.downloadStage ?: "Downloading…"} (${updateState.bytesDownloaded / 1024L} KB" +
                                        "${if (updateState.totalBytes > 0L) " / ${updateState.totalBytes / 1024L} KB" else ""})",
                                    color = StarXTextSecondary,
                                    fontSize = 11.sp
                                )
                            } else {
                                val modalErr = updateState.error
                                if (!modalErr.isNullOrBlank()) {
                                    Text(
                                        text = modalErr,
                                        color = StarXStatusError,
                                        fontSize = 11.sp,
                                        lineHeight = 15.sp
                                    )
                                }
                            }

                            StarXButton(
                                text = if (updateState.isDownloading) "Installing…" else "Download & Update",
                                onClick = { startInAppUpdate() },
                                enabled = !updateState.isDownloading,
                                isLoading = updateState.isDownloading,
                                leadingIcon = Icons.Default.Download,
                                modifier = Modifier.fillMaxWidth()
                            )

                            if (canDismiss) {
                                StarXButton(
                                    text = "Remind Me Later",
                                    onClick = {
                                        forceShowUpdateDialog = false
                                        secureStorage.putString("starx_dismissed_update_vc", manifestForDialog.versionCode.toString())
                                        updateState = updateState.copy(dismissedVersionCode = manifestForDialog.versionCode)
                                    },
                                    isSecondary = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MoreItemCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    StarXCard(
        modifier = modifier,
        tier = GlassTier.PREMIUM,
        onClick = onClick
    ) {
        Column {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(StarXGreen.copy(alpha = 0.12f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = StarXGreen,
                    modifier = Modifier.size(18.dp)
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = title,
                color = StarXTextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = subtitle,
                color = StarXTextMuted,
                fontSize = 11.sp
            )
        }
    }
}
