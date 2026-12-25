package com.starxflow.mobile

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.starxflow.appui.StarXAdaptiveBusinessOsShell
import com.starxflow.appui.StarXDestination
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXVisualFixture
import com.starxflow.appui.StarXWorkspaceSnapshot
import com.starxflow.appui.screens.StarXAuthScreen
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import com.starxflow.shared.data.preferences.StarXPreferencesStore
import com.starxflow.shared.data.preferences.createAndroidPreferencesDataStore
import com.starxflow.shared.data.room.AndroidRoomDatabaseFactory
import com.starxflow.shared.data.room.clearAllOnLogout
import com.starxflow.shared.domain.model.TaskItem
import com.starxflow.shared.domain.repository.AgentRepository
import com.starxflow.shared.domain.repository.CalendarRepository
import com.starxflow.shared.domain.repository.CrmRepository
import com.starxflow.shared.domain.repository.DashboardRepository
import com.starxflow.shared.domain.repository.InboxRepository
import com.starxflow.shared.domain.repository.OrdersRepository
import com.starxflow.shared.domain.repository.TasksRepository
import com.starxflow.shared.domain.repository.WorkflowRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.koin.compose.koinInject

private fun openSystemBrowser(context: Context, url: String) {
    if (!url.startsWith("https://")) return
    runCatching {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
}

private fun mapInitialDestination(routeTab: String?): StarXDestination = when (routeTab?.lowercase()) {
    "inbox" -> StarXDestination.INBOX
    "crm", "leads" -> StarXDestination.CRM
    "calendar" -> StarXDestination.CALENDAR
    "orders" -> StarXDestination.ORDERS
    "tasks" -> StarXDestination.TASKS
    "agents", "workforce" -> StarXDestination.WORKFORCE
    "autopilot" -> StarXDestination.AUTOPILOT
    "settings" -> StarXDestination.SETTINGS
    "analytics" -> StarXDestination.ANALYTICS
    "automation", "flows" -> StarXDestination.AUTOMATION
    "playground" -> StarXDestination.PLAYGROUND
    else -> StarXDestination.DASHBOARD
}

/**
 * Redesigned StarX Liquid adaptive Android host (`COMPACT` phone, `MEDIUM` foldable,
 * `DUAL_PANE` tablet, `EXPANDED` Chromebook).
 * Preserves Firebase, AppCheck, Keystore, Room KMP, DataStore, and system-browser Creem billing!
 */
@Composable
fun StarXAndroidLiquidApp(
    context: Context,
    initialRouteTab: String? = null,
    showShowcasePreview: Boolean = false
) {
    val sessions: MobileSessionStore = koinInject()
    val apiClient: StarXApiClient = koinInject()
    val dashboardRepo: DashboardRepository = koinInject()
    val inboxRepo: InboxRepository = koinInject()
    val crmRepo: CrmRepository = koinInject()
    val calendarRepo: CalendarRepository = koinInject()
    val ordersRepo: OrdersRepository = koinInject()
    val tasksRepo: TasksRepository = koinInject()
    val agentRepo: AgentRepository = koinInject()
    val workflowRepo: WorkflowRepository = koinInject()

    val verticalsClient = remember { StarXVerticalsApiClient(sessions = sessions) }
    val roomDb = remember { AndroidRoomDatabaseFactory.build(context) }
    val dao = remember(roomDb) { roomDb.starXDao() }
    val prefs = remember { StarXPreferencesStore(createAndroidPreferencesDataStore(context)) }
    val scope = rememberCoroutineScope()

    var initialTheme by remember { mutableStateOf(StarXLiquidThemeMode.DARK) }
    var initialQuality by remember { mutableStateOf(StarXQualityTier.HIGH) }
    var initialRT by remember { mutableStateOf(false) }
    var initialRM by remember { mutableStateOf(false) }
    var prefsLoaded by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        initialTheme = when (prefs.themeMode.first().lowercase()) {
            "light" -> StarXLiquidThemeMode.LIGHT
            "dark" -> StarXLiquidThemeMode.DARK
            else -> StarXLiquidThemeMode.SYSTEM
        }
        initialQuality = StarXQualityTier.entries.firstOrNull {
            it.name.equals(prefs.qualityTier.first(), ignoreCase = true)
        } ?: StarXQualityTier.HIGH
        initialRT = prefs.reducedTransparency.first()
        initialRM = prefs.reducedMotion.first()
        prefsLoaded = true
    }

    if (!prefsLoaded) return

    val isSignedIn by sessions.isLoggedIn.collectAsState()
    var authStatus by remember { mutableStateOf<String?>(null) }
    var authError by remember { mutableStateOf<String?>(null) }
    var authBusy by remember { mutableStateOf(false) }
    val showcaseEnabled = showShowcasePreview && EnvironmentConfig.current.allowDesignLab

    var snapshot by remember {
        mutableStateOf(
            if (showcaseEnabled) StarXVisualFixture.sampleSnapshot()
            else StarXWorkspaceSnapshot()
        )
    }

    fun refreshVertical(dest: StarXDestination) {
        if (!sessions.isLoggedIn.value) return
        scope.launch {
            when (dest) {
                StarXDestination.DASHBOARD -> {
                    val r = withContext(Dispatchers.IO) { dashboardRepo.refreshDashboard() }
                    snapshot = snapshot.copy(
                        dashboard = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not refresh dashboard.")
                    )
                }
                StarXDestination.INBOX -> {
                    val r = withContext(Dispatchers.IO) { inboxRepo.getConversations().first() }
                    snapshot = snapshot.copy(
                        conversations = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not load conversations.")
                    )
                }
                StarXDestination.CRM -> {
                    val r = withContext(Dispatchers.IO) { crmRepo.refreshLeads() }
                    snapshot = snapshot.copy(
                        leads = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not load leads.")
                    )
                }
                StarXDestination.CALENDAR -> {
                    val r = withContext(Dispatchers.IO) { calendarRepo.refreshAppointments() }
                    snapshot = snapshot.copy(
                        appointments = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not load calendar.")
                    )
                }
                StarXDestination.ORDERS -> {
                    val r = withContext(Dispatchers.IO) { ordersRepo.refreshOrders() }
                    val inv = withContext(Dispatchers.IO) { verticalsClient.getInvoices() }
                    snapshot = snapshot.copy(
                        orders = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not load orders."),
                        invoices = if (inv is StarXResult.Success) inv.data else emptyList()
                    )
                }
                StarXDestination.TASKS -> {
                    val r = withContext(Dispatchers.IO) { tasksRepo.refreshTasks() }
                    snapshot = snapshot.copy(
                        tasks = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not load tasks.")
                    )
                }
                StarXDestination.WORKFORCE -> {
                    val r = withContext(Dispatchers.IO) { agentRepo.refreshAgents() }
                    snapshot = snapshot.copy(
                        agents = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not load AI workforce.")
                    )
                }
                StarXDestination.AUTOMATION -> {
                    val r = withContext(Dispatchers.IO) { workflowRepo.refreshWorkflows() }
                    snapshot = snapshot.copy(
                        workflows = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not load workflows.")
                    )
                }
                StarXDestination.AUTOPILOT -> {
                    val obj = withContext(Dispatchers.IO) { verticalsClient.getAutopilotObjectives() }
                    val ap = withContext(Dispatchers.IO) { verticalsClient.getAutopilotApprovals() }
                    snapshot = snapshot.copy(
                        autopilotObjectives = if (obj is StarXResult.Success) StarXViewState.Populated(obj.data) else StarXViewState.Error("Could not load objectives."),
                        autopilotApprovals = if (ap is StarXResult.Success) ap.data else emptyList()
                    )
                }
                StarXDestination.SXIE -> {
                    val sx = withContext(Dispatchers.IO) { verticalsClient.getSxieOverview() }
                    snapshot = snapshot.copy(
                        sxieOverview = if (sx is StarXResult.Success) StarXViewState.Populated(sx.data) else StarXViewState.Error("Could not load SXIE overview.")
                    )
                }
                StarXDestination.KNOWLEDGE -> {
                    val kb = withContext(Dispatchers.IO) { verticalsClient.getKnowledgeDocuments() }
                    snapshot = snapshot.copy(
                        knowledge = if (kb is StarXResult.Success) StarXViewState.Populated(kb.data) else StarXViewState.Error("Could not load knowledge base.")
                    )
                }
                StarXDestination.CONNECT -> {
                    val cg = withContext(Dispatchers.IO) { verticalsClient.getConnectGrants() }
                    snapshot = snapshot.copy(
                        connectGrants = if (cg is StarXResult.Success) StarXViewState.Populated(cg.data) else StarXViewState.Error("Could not load StarX Connect grants.")
                    )
                }
                StarXDestination.SETTINGS -> {
                    val tm = withContext(Dispatchers.IO) { verticalsClient.getTeamMembers() }
                    val dv = withContext(Dispatchers.IO) { apiClient.listDeviceSessions() }
                    snapshot = snapshot.copy(
                        teamMembers = if (tm is StarXResult.Success) StarXViewState.Populated(tm.data) else StarXViewState.Error("Could not load team."),
                        devices = if (dv is StarXResult.Success) StarXViewState.Populated(dv.data) else StarXViewState.Error("Could not load devices.")
                    )
                }
                else -> Unit
            }
        }
    }

    val actions = remember {
        object : StarXShellActions {
            override fun onRefresh(destination: StarXDestination) = refreshVertical(destination)
            override fun onOpenExternalBrowser(url: String) = openSystemBrowser(context, url)
            override fun onOpenBillingPortal() {
                scope.launch {
                    val r = withContext(Dispatchers.IO) { verticalsClient.createBillingPortalUrl() }
                    if (r is StarXResult.Success) openSystemBrowser(context, r.data)
                }
            }
            override fun onSearchGlobal(query: String) {
                scope.launch {
                    val r = withContext(Dispatchers.IO) { verticalsClient.searchGlobal(query) }
                    if (r is StarXResult.Success) snapshot = snapshot.copy(searchResults = r.data)
                }
            }
            override fun onToggleTaskStatus(task: TaskItem) {
                val next = if (task.status == "completed") "todo" else "completed"
                scope.launch {
                    withContext(Dispatchers.IO) { tasksRepo.updateTaskStatus(task.id, next) }
                    refreshVertical(StarXDestination.TASKS)
                }
            }
            override fun onApprovePairingCode(userCode: String) {
                scope.launch {
                    withContext(Dispatchers.IO) { apiClient.approvePairing(userCode) }
                }
            }
            override fun onSignOut() {
                scope.launch {
                    sessions.signOutSerialized()
                    withContext(Dispatchers.IO) { dao.clearAllOnLogout() }
                    snapshot = StarXWorkspaceSnapshot()
                }
            }
        }
    }

    if (isSignedIn || showcaseEnabled) {
        StarXAdaptiveBusinessOsShell(
            snapshot = snapshot,
            actions = actions,
            allowDesignLab = EnvironmentConfig.current.allowDesignLab,
            initialDestination = mapInitialDestination(initialRouteTab),
            initialThemeMode = initialTheme,
            initialQualityCap = initialQuality,
            initialReducedTransparency = initialRT,
            initialReducedMotion = initialRM,
            onPersistPreferences = { t, q, rt, rm ->
                scope.launch(Dispatchers.IO) {
                    prefs.setThemeMode(t.name.lowercase())
                    prefs.setQualityTier(q.name.lowercase())
                    prefs.setReducedTransparency(rt)
                    prefs.setReducedMotion(rm)
                }
            }
        )
    } else {
        StarXLiquidTheme(themeMode = initialTheme) {
            StarXAuthScreen(
                statusMessage = authStatus,
                errorMessage = authError,
                busy = authBusy,
                onSendOtp = { email ->
                    scope.launch {
                        authBusy = true; authError = null
                        when (val r = withContext(Dispatchers.IO) { apiClient.sendOtp(email) }) {
                            is StarXResult.Success -> authStatus = "8-character verification code sent."
                            is StarXResult.Error -> authError = r.message
                            StarXResult.Loading -> Unit
                        }
                        authBusy = false
                    }
                },
                onVerifyOtp = { email, code ->
                    scope.launch {
                        authBusy = true; authError = null
                        when (val r = withContext(Dispatchers.IO) { apiClient.verifyOtp(email, code) }) {
                            is StarXResult.Success -> authStatus = "Verified! Complete session exchange via browser login."
                            is StarXResult.Error -> authError = r.message
                            StarXResult.Loading -> Unit
                        }
                        authBusy = false
                    }
                },
                onStartBrowserPkce = {
                    openSystemBrowser(context, "${EnvironmentConfig.current.apiBaseUrl}/login")
                }
            )
        }
    }
}
