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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.TextButton
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.cancel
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.koin.compose.koinInject
import com.starxflow.mobile.ui.components.GlassSurface
import com.starxflow.mobile.ui.components.GlassTier
import com.starxflow.mobile.ui.components.StarXAvatar
import com.starxflow.mobile.ui.components.StarXCard
import com.starxflow.mobile.ui.components.StarXIconButton
import com.starxflow.mobile.ui.screens.AgentScreen
import com.starxflow.mobile.ui.screens.AnalyticsScreen
import com.starxflow.mobile.ui.screens.AuthScreen
import com.starxflow.mobile.ui.screens.CalendarScreen
import com.starxflow.mobile.ui.screens.CrmScreen
import com.starxflow.mobile.ui.screens.DashboardScreen
import com.starxflow.mobile.ui.screens.InboxScreen
import com.starxflow.mobile.ui.screens.WorkflowScreen
import com.starxflow.mobile.ui.theme.StarXBlack
import com.starxflow.mobile.ui.theme.StarXBorder
import com.starxflow.mobile.ui.theme.StarXBorderEmerald
import com.starxflow.mobile.ui.theme.StarXCharcoal
import com.starxflow.mobile.ui.theme.StarXDarkSurface
import com.starxflow.mobile.ui.theme.StarXElevatedSurface
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXSecondaryBg
import com.starxflow.mobile.ui.theme.StarXStatusActive
import com.starxflow.mobile.ui.theme.StarXTextMuted
import com.starxflow.mobile.ui.theme.StarXTextPrimary
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.mobile.ui.theme.StarXTheme
import com.starxflow.mobile.ui.viewmodel.AgentViewModel
import com.starxflow.mobile.ui.viewmodel.AuthViewModel
import com.starxflow.mobile.ui.viewmodel.CalendarViewModel
import com.starxflow.mobile.ui.viewmodel.CrmViewModel
import com.starxflow.mobile.ui.viewmodel.DashboardViewModel
import com.starxflow.mobile.ui.viewmodel.InboxViewModel
import com.starxflow.mobile.ui.viewmodel.WorkflowViewModel
import com.starxflow.shared.core.Constants
import com.starxflow.shared.data.notifications.MobileNotificationController
import com.starxflow.shared.data.sync.MutationStatus
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.repository.AgentRepository
import com.starxflow.shared.domain.repository.AuthRepository
import com.starxflow.shared.domain.repository.CalendarRepository
import com.starxflow.shared.domain.repository.CrmRepository
import com.starxflow.shared.domain.repository.DashboardRepository
import com.starxflow.shared.domain.repository.InboxRepository
import com.starxflow.shared.domain.repository.WorkflowRepository

enum class NavigationTab(val label: String, val icon: ImageVector) {
    DASHBOARD("Home", Icons.Default.Dashboard),
    INBOX("Inbox", Icons.Default.Chat),
    AGENTS("AI Fleet", Icons.Default.SmartToy),
    CALENDAR("Calendar", Icons.Default.CalendarToday),
    MORE("More", Icons.Default.MoreHoriz),
    // Sub-screens routed through More
    CRM("Leads", Icons.Default.Group),
    AUTOMATION("Flows", Icons.Default.Bolt),
    ANALYTICS("Analytics", Icons.Default.BarChart)
}

@Composable
fun App(initialRouteTab: String? = null, initialRouteWorkspace: String? = null) {
    StarXTheme {
        // Resolve Repositories and Services from Koin
        val authRepo: AuthRepository = koinInject()
        val dashboardRepo: DashboardRepository = koinInject()
        val inboxRepo: InboxRepository = koinInject()
        val crmRepo: CrmRepository = koinInject()
        val calendarRepo: CalendarRepository = koinInject()
        val agentRepo: AgentRepository = koinInject()
        val workflowRepo: WorkflowRepository = koinInject()
        val offlineSyncManager: OfflineSyncManager = koinInject()
        val notificationController: MobileNotificationController = koinInject()
        val appScope = rememberCoroutineScope()

        // Remember ViewModels with repository bindings
        val authViewModel = remember { AuthViewModel(authRepo) }
        val currentUser by authViewModel.currentUser.collectAsState()
        val syncStatus by offlineSyncManager.status.collectAsState()
        val notificationPrefs by notificationController.preferences.collectAsState()
        val registerDevice = rememberDevicePushRegistration(currentUser?.organizationId, notificationController)
        LaunchedEffect(authRepo) { authRepo.restoreSession() }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(StarXBlack)
                .statusBarsPadding()
        ) {
            if (currentUser == null) {
                AuthScreen(viewModel = authViewModel)
            } else {
                val dashboardViewModel = remember(currentUser?.id, currentUser?.organizationId) { DashboardViewModel(dashboardRepo) }
                val inboxViewModel = remember(currentUser?.id, currentUser?.organizationId) { InboxViewModel(inboxRepo) }
                val crmViewModel = remember(currentUser?.id, currentUser?.organizationId) { CrmViewModel(crmRepo) }
                val calendarViewModel = remember(currentUser?.id, currentUser?.organizationId) { CalendarViewModel(calendarRepo) }
                val agentViewModel = remember(currentUser?.id, currentUser?.organizationId) { AgentViewModel(agentRepo) }
                val workflowViewModel = remember(currentUser?.id, currentUser?.organizationId) { WorkflowViewModel(workflowRepo) }

                DisposableEffect(dashboardViewModel, inboxViewModel, crmViewModel, calendarViewModel, agentViewModel, workflowViewModel) {
                    onDispose {
                        listOf(dashboardViewModel, inboxViewModel, crmViewModel, calendarViewModel, agentViewModel, workflowViewModel)
                            .forEach { it.viewModelScope.cancel() }
                    }
                }

                val inboxState by inboxViewModel.uiState.collectAsState()
                val unreadTotal = inboxState.conversations.sumOf { it.unreadCount }

                var currentTab by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf(NavigationTab.DASHBOARD) }
                var showMoreSheet by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf(false) }
                var showNotificationsSheet by remember(currentUser?.id, currentUser?.organizationId) { mutableStateOf(false) }

                LaunchedEffect(currentUser?.id, currentUser?.organizationId) {
                    offlineSyncManager.refreshStatus()
                    offlineSyncManager.syncPending()
                    notificationController.loadPreferences()
                }

                LaunchedEffect(initialRouteTab, initialRouteWorkspace, currentUser?.id) {
                    if (initialRouteWorkspace != null && initialRouteWorkspace != currentUser?.organizationId) return@LaunchedEffect
                    when (initialRouteTab) {
                        "inbox" -> currentTab = NavigationTab.INBOX
                        "calendar" -> currentTab = NavigationTab.CALENDAR
                        "crm" -> currentTab = NavigationTab.CRM
                        "agents" -> currentTab = NavigationTab.AGENTS
                        "automation" -> currentTab = NavigationTab.AUTOMATION
                        "dashboard" -> currentTab = NavigationTab.DASHBOARD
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
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                StarXAvatar(
                                    name = currentUser?.businessName ?: "StarX",
                                    size = 36.dp
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Column {
                                    Text(
                                        text = currentUser?.businessName ?: "StarX Enterprise",
                                        color = StarXTextPrimary,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Box(
                                            modifier = Modifier
                                                .size(6.dp)
                                                .clip(CircleShape)
                                                .background(StarXGreen)
                                        )
                                        Spacer(modifier = Modifier.width(5.dp))
                                        Text(
                                            text = "${currentUser?.name ?: "Leader"} Ã¢â‚¬Â¢ ${currentUser?.role?.uppercase() ?: "OWNER"}",
                                            color = StarXTextSecondary,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            }

                            val alertBadgeCount = unreadTotal + syncStatus.pendingCount + syncStatus.failedCount + syncStatus.rejectedCount
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                StarXIconButton(
                                    icon = Icons.Default.Notifications,
                                    onClick = { showNotificationsSheet = true },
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

                    // Honest offline outbox banner: unconfirmed local mutations are never presented as server-saved
                    val queuedTotal = syncStatus.pendingCount + syncStatus.failedCount + syncStatus.rejectedCount
                    if (queuedTotal > 0) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    if (syncStatus.rejectedCount > 0) Color(0x2EF59E0B) else Color(0x1F10B981)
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
                                    onNavigateToAgents = { currentTab = NavigationTab.AGENTS }
                                )
                                NavigationTab.INBOX -> InboxScreen(viewModel = inboxViewModel)
                                NavigationTab.AGENTS -> AgentScreen(viewModel = agentViewModel)
                                NavigationTab.CALENDAR -> CalendarScreen(viewModel = calendarViewModel)
                                NavigationTab.CRM -> CrmScreen(viewModel = crmViewModel)
                                NavigationTab.AUTOMATION -> WorkflowScreen(viewModel = workflowViewModel)
                                NavigationTab.ANALYTICS -> AnalyticsScreen(viewModel = dashboardViewModel)
                                NavigationTab.MORE -> DashboardScreen(
                                    user = currentUser,
                                    viewModel = dashboardViewModel,
                                    onNavigateToInbox = { currentTab = NavigationTab.INBOX },
                                    onNavigateToCrm = { currentTab = NavigationTab.CRM },
                                    onNavigateToCalendar = { currentTab = NavigationTab.CALENDAR },
                                    onNavigateToAgents = { currentTab = NavigationTab.AGENTS }
                                )
                            }
                        }
                    }
                }

                // Floating Liquid Glass Navigation Capsule Dock (Apple Liquid Glass + Linear Style)
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(bottom = 14.dp, start = 20.dp, end = 20.dp)
                ) {
                    GlassSurface(
                        tier = GlassTier.FOCAL,
                        shape = RoundedCornerShape(30.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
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
                                        NavigationTab.AUTOMATION,
                                        NavigationTab.ANALYTICS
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
                                        .scale(scale)
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(if (isSelected) StarXGreen.copy(alpha = 0.16f) else Color.Transparent)
                                        .clickable {
                                            if (tab == NavigationTab.MORE) {
                                                showMoreSheet = !showMoreSheet
                                            } else {
                                                showMoreSheet = false
                                                currentTab = tab
                                            }
                                        }
                                        .padding(horizontal = 12.dp, vertical = 6.dp)
                                ) {
                                    Box {
                                        Icon(
                                            imageVector = tab.icon,
                                            contentDescription = tab.label,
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
                            .background(Color(0x8A060B08))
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
                                            text = "Business Operations Hub",
                                            color = StarXTextPrimary,
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            text = "Management & Operating System Modules",
                                            color = StarXTextMuted,
                                            fontSize = 12.sp
                                        )
                                    }
                                    StarXIconButton(
                                        icon = Icons.Default.Close,
                                        onClick = { showMoreSheet = false }
                                    )
                                }

                                Spacer(modifier = Modifier.height(20.dp))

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
                                        title = "Sign Out",
                                        subtitle = "Revoke alerts & end session",
                                        icon = Icons.Default.ExitToApp,
                                        onClick = {
                                            showMoreSheet = false
                                            notificationController.reset()
                                            authViewModel.logout()
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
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
                            .background(Color(0x8A060B08))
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
                                            text = "Alerts & Offline Sync",
                                            color = StarXTextPrimary,
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            text = "Privacy-safe push notifications and local mutation outbox",
                                            color = StarXTextMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                    StarXIconButton(
                                        icon = Icons.Default.Close,
                                        onClick = { showNotificationsSheet = false }
                                    )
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
                                                            color = if (item.status == MutationStatus.REJECTED.name) Color(0xFFF59E0B) else StarXTextPrimary,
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

                                // Privacy-Safe Push Notification Controls
                                StarXCard(tier = GlassTier.SUBTLE) {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text("Push Alerts Enabled", color = StarXTextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                                Text("Linked devices: ${notificationPrefs.activeDevicesCount}", color = StarXTextMuted, fontSize = 11.sp)
                                                if (registerDevice != null) {
                                                    TextButton(onClick = registerDevice) { Text("Link this device") }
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
                                                Text("Hide message & health intake details on lock screen", color = StarXTextMuted, fontSize = 10.sp)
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
                                            Text("Inbox & Human Handoff Alerts", color = StarXTextSecondary, fontSize = 12.sp)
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
                                            Text("Appointment Booking Alerts", color = StarXTextSecondary, fontSize = 12.sp)
                                            Switch(
                                                checked = notificationPrefs.notifyBookings,
                                                onCheckedChange = { v ->
                                                    appScope.launch { notificationController.updatePreferences(notifyBookings = v) }
                                                }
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
                    .background(Color(0x1F10B981)),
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
