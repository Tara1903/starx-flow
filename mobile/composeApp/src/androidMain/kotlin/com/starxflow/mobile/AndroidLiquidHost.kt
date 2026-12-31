package com.starxflow.mobile

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.starxflow.appui.StarXAdaptiveBusinessOsShell
import com.starxflow.appui.StarXAgenticLiveBridge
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
import com.starxflow.shared.auth.PkceAuthFlowCoordinator
import com.starxflow.shared.auth.PkceCallbackResult
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.RegisterDeviceRequest
import com.starxflow.shared.data.network.StarXAgenticApiClient
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import com.starxflow.shared.data.network.isAllowedStarXExternalUrl
import com.starxflow.shared.data.preferences.StarXPreferencesStore
import com.starxflow.shared.data.room.StarXRoomDatabase
import com.starxflow.shared.data.room.clearAllOnLogout
import com.starxflow.shared.domain.model.TaskItem
import com.starxflow.shared.domain.repository.AgentRepository
import com.starxflow.shared.domain.repository.AuthRepository
import com.starxflow.shared.domain.repository.CalendarRepository
import com.starxflow.shared.domain.repository.CrmRepository
import com.starxflow.shared.domain.repository.DashboardRepository
import com.starxflow.shared.domain.repository.InboxRepository
import com.starxflow.shared.domain.repository.OrdersRepository
import com.starxflow.shared.domain.repository.TasksRepository
import com.starxflow.shared.domain.repository.WorkflowRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import org.koin.compose.koinInject

private const val KEY_PENDING_PKCE_TX = "pending_oauth_pkce_tx"
private const val ANDROID_AUTH_REDIRECT_URI = "https://starx-flow.runs-on.dev/auth/native/callback"
private val RETRY_SECONDS_REGEX = Regex("""(\d+)\s*s\b""")

private fun parseCooldownSeconds(statusCode: Int?, message: String): Int {
    if (statusCode != 429) return 0
    return RETRY_SECONDS_REGEX.find(message)?.groupValues?.getOrNull(1)?.toIntOrNull()?.coerceIn(1, 900) ?: 60
}

private fun formatLoadError(label: String, err: StarXResult.Error): String {
    val suffix = err.statusCode?.let { " (HTTP $it)" }.orEmpty()
    val detail = err.message.trim().takeIf { it.isNotEmpty() }
    return if (detail != null) "$label: $detail$suffix" else "$label$suffix"
}

private fun openSystemBrowser(context: Context, url: String): Boolean {
    val env = EnvironmentConfig.current
    val isDevLoopback = env.environment == com.starxflow.shared.core.StarXEnvironment.DEV &&
        (url.startsWith("http://127.0.0.1:", ignoreCase = true) || url.startsWith("http://localhost:", ignoreCase = true))
    if (!isAllowedStarXExternalUrl(url) && !isDevLoopback) return false
    return runCatching {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        true
    }.getOrDefault(false)
}

private fun mapInitialDestination(routeTab: String?, allowDesignLab: Boolean = false): StarXDestination = when (routeTab?.lowercase()) {
    "inbox" -> StarXDestination.INBOX
    "crm", "leads" -> StarXDestination.CRM
    "calendar" -> StarXDestination.CALENDAR
    "orders" -> StarXDestination.ORDERS
    "tasks" -> StarXDestination.TASKS
    "agents", "workforce" -> StarXDestination.WORKFORCE
    "autopilot" -> StarXDestination.AUTOPILOT
    "knowledge" -> StarXDestination.KNOWLEDGE
    "sxie" -> StarXDestination.SXIE
    "connect" -> StarXDestination.CONNECT
    "settings" -> StarXDestination.SETTINGS
    "analytics" -> StarXDestination.ANALYTICS
    "automation", "flows" -> StarXDestination.AUTOMATION
    "playground" -> StarXDestination.PLAYGROUND
    "design_lab" -> if (allowDesignLab) StarXDestination.DESIGN_LAB else StarXDestination.DASHBOARD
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
    initialRouteWorkspace: String? = null,
    initialRouteEntityId: String? = null,
    initialRouteEventType: String? = null,
    pendingAuthCallbackUri: String? = null,
    onAuthCallbackHandled: () -> Unit = {},
    showShowcasePreview: Boolean = false,
    initialBusyPattern: Boolean = false,
    initialThemeOverride: String? = null,
    initialApprovalDetailId: String? = null,
    initialReducedMotionOverride: Boolean = false
) {
    val sessions: MobileSessionStore = koinInject()
    val secureStorage: SecureStorage = koinInject()
    val authRepo: AuthRepository = koinInject()
    val apiClient: StarXApiClient = koinInject()
    val verticalsClient: StarXVerticalsApiClient = koinInject()
    val agenticClient: StarXAgenticApiClient = koinInject()
    val roomDb: StarXRoomDatabase = koinInject()
    val prefs: StarXPreferencesStore = koinInject()
    val dashboardRepo: DashboardRepository = koinInject()
    val inboxRepo: InboxRepository = koinInject()
    val crmRepo: CrmRepository = koinInject()
    val calendarRepo: CalendarRepository = koinInject()
    val ordersRepo: OrdersRepository = koinInject()
    val tasksRepo: TasksRepository = koinInject()
    val agentRepo: AgentRepository = koinInject()
    val workflowRepo: WorkflowRepository = koinInject()

    val dao = remember(roomDb) { roomDb.starXDao() }
    val scope = rememberCoroutineScope()

    var initialTheme by remember { mutableStateOf(StarXLiquidThemeMode.DARK) }
    var initialQuality by remember { mutableStateOf(StarXQualityTier.HIGH) }
    var initialRT by remember { mutableStateOf(false) }
    var initialRM by remember { mutableStateOf(false) }
    var prefsLoaded by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        val snap = prefs.snapshot.first()
        initialTheme = when ((initialThemeOverride ?: snap.themeMode).lowercase()) {
            "light" -> StarXLiquidThemeMode.LIGHT
            "dark" -> StarXLiquidThemeMode.DARK
            "oled" -> StarXLiquidThemeMode.OLED
            else -> StarXLiquidThemeMode.SYSTEM
        }
        initialQuality = StarXQualityTier.entries.firstOrNull {
            it.name.equals(snap.qualityTier, ignoreCase = true)
        } ?: StarXQualityTier.HIGH
        initialRT = snap.reducedTransparency
        initialRM = if (showShowcasePreview && EnvironmentConfig.current.allowDesignLab && initialReducedMotionOverride) true else snap.reducedMotion
        prefsLoaded = true
    }

    if (!prefsLoaded) return

    val isSignedIn by sessions.isLoggedIn.collectAsState()
    val pkceCoordinator = remember { PkceAuthFlowCoordinator() }
    var authStatus by remember { mutableStateOf<String?>(null) }
    var authError by remember { mutableStateOf<String?>(null) }
    var authBusy by remember { mutableStateOf(false) }
    var awaitingBrowser by remember { mutableStateOf(false) }
    var otpCodeSent by remember { mutableStateOf(false) }
    var otpCooldownSeconds by remember { mutableStateOf(0) }
    val showcaseEnabled = showShowcasePreview && EnvironmentConfig.current.allowDesignLab

    LaunchedEffect(otpCooldownSeconds) {
        if (otpCooldownSeconds > 0) {
            delay(1000L)
            otpCooldownSeconds -= 1
        }
    }

    var snapshot by remember {
        mutableStateOf(
            if (showcaseEnabled) StarXVisualFixture.sampleSnapshot()
            else StarXWorkspaceSnapshot()
        )
    }

    // Clear in-memory UI snapshot whenever session clears (forced 401/403 revocation, account switch, or logout!)
    LaunchedEffect(isSignedIn) {
        if (!isSignedIn && !showcaseEnabled) {
            snapshot = StarXWorkspaceSnapshot()
            otpCodeSent = false
        }
    }

    lateinit var agenticBridge: StarXAgenticLiveBridge
    fun refreshVertical(dest: StarXDestination) {
        if (!sessions.isLoggedIn.value) return
        scope.launch {
            when (dest) {
                StarXDestination.DASHBOARD -> {
                    val r = withContext(Dispatchers.IO) { dashboardRepo.refreshDashboard() }
                    snapshot = snapshot.copy(
                        dashboard = if (r is StarXResult.Success) StarXViewState.Populated(r.data) else StarXViewState.Error("Could not refresh dashboard.")
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.INBOX -> {
                    inboxRepo.getConversations().flowOn(Dispatchers.IO).collect { r ->
                        when (r) {
                            is StarXResult.Success -> snapshot = snapshot.copy(conversations = StarXViewState.Populated(r.data))
                            is StarXResult.Error -> {
                                // Preserve cached list if already populated; otherwise surface real error.
                                if (snapshot.conversations !is StarXViewState.Populated) {
                                    snapshot = snapshot.copy(conversations = StarXViewState.Error(formatLoadError("Could not load conversations", r)))
                                } else {
                                    snapshot = snapshot.copy(lastActionFeedback = formatLoadError("Inbox refresh failed", r))
                                }
                            }
                            StarXResult.Loading -> Unit
                        }
                    }
                }
                StarXDestination.CRM -> {
                    val r = withContext(Dispatchers.IO) { crmRepo.refreshLeads() }
                    snapshot = snapshot.copy(
                        leads = when (r) {
                            is StarXResult.Success -> StarXViewState.Populated(r.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load leads", r))
                            StarXResult.Loading -> StarXViewState.Error("Could not load leads.")
                        }
                    )
                }
                StarXDestination.CALENDAR -> {
                    val r = withContext(Dispatchers.IO) { calendarRepo.refreshAppointments() }
                    snapshot = snapshot.copy(
                        appointments = when (r) {
                            is StarXResult.Success -> StarXViewState.Populated(r.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load calendar", r))
                            StarXResult.Loading -> StarXViewState.Error("Could not load calendar.")
                        }
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.ORDERS -> coroutineScope {
                    val ordersDef = async(Dispatchers.IO) { ordersRepo.refreshOrders() }
                    val invDef = async(Dispatchers.IO) { verticalsClient.getInvoices() }
                    val r = ordersDef.await()
                    val inv = invDef.await()
                    snapshot = snapshot.copy(
                        orders = when (r) {
                            is StarXResult.Success -> StarXViewState.Populated(r.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load orders", r))
                            StarXResult.Loading -> StarXViewState.Error("Could not load orders.")
                        },
                        invoices = if (inv is StarXResult.Success) inv.data else snapshot.invoices
                    )
                }
                StarXDestination.TASKS -> {
                    val r = withContext(Dispatchers.IO) { tasksRepo.refreshTasks() }
                    snapshot = snapshot.copy(
                        tasks = when (r) {
                            is StarXResult.Success -> StarXViewState.Populated(r.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load tasks", r))
                            StarXResult.Loading -> StarXViewState.Error("Could not load tasks.")
                        }
                    )
                }
                StarXDestination.WORKFORCE -> {
                    val r = withContext(Dispatchers.IO) { agentRepo.refreshAgents() }
                    snapshot = snapshot.copy(
                        agents = when (r) {
                            is StarXResult.Success -> StarXViewState.Populated(r.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load AI workforce", r))
                            StarXResult.Loading -> StarXViewState.Error("Could not load AI workforce.")
                        }
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.AUTOMATION -> {
                    val r = withContext(Dispatchers.IO) { workflowRepo.refreshWorkflows() }
                    snapshot = snapshot.copy(
                        workflows = when (r) {
                            is StarXResult.Success -> StarXViewState.Populated(r.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load workflows", r))
                            StarXResult.Loading -> StarXViewState.Error("Could not load workflows.")
                        }
                    )
                }
                StarXDestination.AUTOPILOT -> {
                    val obj = withContext(Dispatchers.IO) { verticalsClient.getAutopilotObjectives() }
                    val ap = withContext(Dispatchers.IO) { verticalsClient.getAutopilotApprovals() }
                    snapshot = snapshot.copy(
                        autopilotObjectives = when (obj) {
                            is StarXResult.Success -> StarXViewState.Populated(obj.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load objectives", obj))
                            StarXResult.Loading -> StarXViewState.Error("Could not load objectives.")
                        },
                        autopilotApprovals = if (ap is StarXResult.Success) ap.data else snapshot.autopilotApprovals
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.SXIE -> {
                    val sx = withContext(Dispatchers.IO) { verticalsClient.getSxieOverview() }
                    snapshot = snapshot.copy(
                        sxieOverview = when (sx) {
                            is StarXResult.Success -> StarXViewState.Populated(sx.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load SXIE overview", sx))
                            StarXResult.Loading -> StarXViewState.Error("Could not load SXIE overview.")
                        }
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.KNOWLEDGE -> {
                    val kb = withContext(Dispatchers.IO) { verticalsClient.getKnowledgeDocuments() }
                    snapshot = snapshot.copy(
                        knowledge = when (kb) {
                            is StarXResult.Success -> StarXViewState.Populated(kb.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load knowledge base", kb))
                            StarXResult.Loading -> StarXViewState.Error("Could not load knowledge base.")
                        }
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.PLAYGROUND -> {
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.CONNECT -> {
                    val cg = withContext(Dispatchers.IO) { verticalsClient.getConnectGrants() }
                    snapshot = snapshot.copy(
                        connectGrants = when (cg) {
                            is StarXResult.Success -> StarXViewState.Populated(cg.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load StarX Connect grants", cg))
                            StarXResult.Loading -> StarXViewState.Error("Could not load StarX Connect grants.")
                        }
                    )
                }
                StarXDestination.NOTIFICATIONS -> {
                    val nf = withContext(Dispatchers.IO) { apiClient.getNotificationFeed() }
                    if (nf is StarXResult.Success) {
                        snapshot = snapshot.copy(
                            notificationFeed = nf.data.items,
                            unreadNotifications = nf.data.unreadCount
                        )
                    } else if (nf is StarXResult.Error) {
                        snapshot = snapshot.copy(lastActionFeedback = formatLoadError("Could not load notifications", nf))
                    }
                }
                StarXDestination.SETTINGS -> coroutineScope {
                    val tmDef = async(Dispatchers.IO) { verticalsClient.getTeamMembers() }
                    val dvDef = async(Dispatchers.IO) { apiClient.listDeviceSessions() }
                    val tm = tmDef.await()
                    val dv = dvDef.await()
                    snapshot = snapshot.copy(
                        teamMembers = when (tm) {
                            is StarXResult.Success -> StarXViewState.Populated(tm.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load team", tm))
                            StarXResult.Loading -> StarXViewState.Error("Could not load team.")
                        },
                        devices = when (dv) {
                            is StarXResult.Success -> StarXViewState.Populated(dv.data)
                            is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load devices", dv))
                            StarXResult.Loading -> StarXViewState.Error("Could not load devices.")
                        }
                    )
                }
                else -> Unit
            }
        }
    }

    fun refreshAllCore() {
        if (!sessions.isLoggedIn.value) return
        scope.launch {
            coroutineScope {
                val dashDef = async(Dispatchers.IO) { dashboardRepo.refreshDashboard() }
                val convDef = async(Dispatchers.IO) { apiClient.getConversations() }
                val leadsDef = async(Dispatchers.IO) { crmRepo.refreshLeads() }
                val apptsDef = async(Dispatchers.IO) { calendarRepo.refreshAppointments() }
                val ordersDef = async(Dispatchers.IO) { ordersRepo.refreshOrders() }
                val tasksDef = async(Dispatchers.IO) { tasksRepo.refreshTasks() }
                val agentsDef = async(Dispatchers.IO) { agentRepo.refreshAgents() }
                val wfDef = async(Dispatchers.IO) { workflowRepo.refreshWorkflows() }
                val notifDef = async(Dispatchers.IO) { apiClient.getNotificationFeed() }
                val wsDef = async(Dispatchers.IO) { apiClient.listWorkspaces() }

                val dash = dashDef.await()
                val convs = convDef.await()
                val leads = leadsDef.await()
                val appts = apptsDef.await()
                val orders = ordersDef.await()
                val tasks = tasksDef.await()
                val agents = agentsDef.await()
                val wf = wfDef.await()
                val nf = notifDef.await()
                val ws = wsDef.await()
                val u = sessions.currentUser.value

                snapshot = snapshot.copy(
                    userEmail = u?.email.orEmpty(),
                    activeOrgId = u?.organizationId.orEmpty(),
                    activeWorkspaceName = u?.businessName?.ifBlank { "Personal Workspace" } ?: snapshot.activeWorkspaceName,
                    userRole = u?.role.orEmpty().ifBlank { snapshot.userRole },
                    workspaces = if (ws is StarXResult.Success) ws.data else snapshot.workspaces,
                    dashboard = when (dash) {
                        is StarXResult.Success -> StarXViewState.Populated(dash.data)
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not refresh dashboard", dash))
                        StarXResult.Loading -> StarXViewState.Error("Could not refresh dashboard.")
                    },
                    conversations = when (convs) {
                        is StarXResult.Success -> StarXViewState.Populated(
                            convs.data.map { dto ->
                                com.starxflow.shared.domain.model.Conversation(
                                    id = dto.id,
                                    userId = dto.userId,
                                    organizationId = dto.organizationId,
                                    leadId = dto.leadId,
                                    customerName = dto.customerName,
                                    customerPhone = dto.customerPhone,
                                    customerEmail = dto.customerEmail,
                                    channel = dto.channel,
                                    status = dto.status,
                                    controlMode = dto.controlMode,
                                    handoffReason = dto.handoffReason,
                                    unreadCount = dto.unreadCount,
                                    assignedTo = dto.assignedTo,
                                    lastMessage = dto.lastMessage,
                                    lastMessageAt = dto.lastMessageAt
                                )
                            }
                        )
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load conversations", convs))
                        StarXResult.Loading -> StarXViewState.Error("Could not load conversations.")
                    },
                    leads = when (leads) {
                        is StarXResult.Success -> StarXViewState.Populated(leads.data)
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load leads", leads))
                        StarXResult.Loading -> StarXViewState.Error("Could not load leads.")
                    },
                    appointments = when (appts) {
                        is StarXResult.Success -> StarXViewState.Populated(appts.data)
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load calendar", appts))
                        StarXResult.Loading -> StarXViewState.Error("Could not load calendar.")
                    },
                    orders = when (orders) {
                        is StarXResult.Success -> StarXViewState.Populated(orders.data)
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load orders", orders))
                        StarXResult.Loading -> StarXViewState.Error("Could not load orders.")
                    },
                    tasks = when (tasks) {
                        is StarXResult.Success -> StarXViewState.Populated(tasks.data)
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load tasks", tasks))
                        StarXResult.Loading -> StarXViewState.Error("Could not load tasks.")
                    },
                    agents = when (agents) {
                        is StarXResult.Success -> StarXViewState.Populated(agents.data)
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load AI workforce", agents))
                        StarXResult.Loading -> StarXViewState.Error("Could not load AI workforce.")
                    },
                    workflows = when (wf) {
                        is StarXResult.Success -> StarXViewState.Populated(wf.data)
                        is StarXResult.Error -> StarXViewState.Error(formatLoadError("Could not load workflows", wf))
                        StarXResult.Loading -> StarXViewState.Error("Could not load workflows.")
                    },
                    notificationFeed = if (nf is StarXResult.Success) nf.data.items else snapshot.notificationFeed,
                    unreadNotifications = if (nf is StarXResult.Success) nf.data.unreadCount else snapshot.unreadNotifications
                )
            }
            agenticBridge.refreshStage25(StarXDestination.DASHBOARD)
        }
    }

    agenticBridge = remember {
        StarXAgenticLiveBridge(
            agenticClient = agenticClient,
            apiClient = apiClient,
            scope = scope,
            getSnapshot = { snapshot },
            updateSnapshot = { transform -> snapshot = transform(snapshot) },
            onAfterMutationRefresh = { dest -> refreshVertical(dest) }
        )
    }

    LaunchedEffect(initialRouteWorkspace, initialRouteEntityId, initialRouteEventType, isSignedIn) {
        if (!isSignedIn || initialRouteWorkspace.isNullOrBlank()) return@LaunchedEffect
        val currentOrg = sessions.currentUser.value?.organizationId
        if (!currentOrg.equals(initialRouteWorkspace, ignoreCase = true)) {
            val workspaces = withContext(Dispatchers.IO) { apiClient.listWorkspaces() }
            if (workspaces is StarXResult.Success) {
                val target = workspaces.data.firstOrNull { it.id.equals(initialRouteWorkspace, ignoreCase = true) }
                if (target != null) {
                    withContext(Dispatchers.IO) { apiClient.switchWorkspace(target) }
                }
            }
        }
        refreshVertical(mapInitialDestination(initialRouteTab))
    }

    val actions = remember {
        object : StarXShellActions {
            override fun onRefresh(destination: StarXDestination) = refreshVertical(destination)
            override fun onOpenExternalBrowser(url: String) { openSystemBrowser(context, url) }
            override fun onSelectWorkspace(orgId: String) {
                scope.launch {
                    val wsList = withContext(Dispatchers.IO) { apiClient.listWorkspaces() }
                    if (wsList is StarXResult.Success) {
                        val target = wsList.data.firstOrNull { it.id == orgId } ?: return@launch
                        when (val sw = withContext(Dispatchers.IO) { apiClient.switchWorkspace(target) }) {
                            is StarXResult.Success -> {
                                agenticBridge.cancelActiveStream()
                                // Clear previous workspace's in-memory slices immediately before refreshing the new workspace.
                                snapshot = StarXWorkspaceSnapshot(
                                    userEmail = sessions.currentUser.value?.email.orEmpty(),
                                    activeOrgId = target.id,
                                    activeWorkspaceName = target.name,
                                    userRole = target.role,
                                    lastActionFeedback = "Switched to ${target.name}"
                                )
                                refreshVertical(StarXDestination.DASHBOARD)
                            }
                            is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = sw.message)
                            StarXResult.Loading -> Unit
                        }
                    }
                }
            }
            override fun onSelectConversation(conversationId: String) {
                scope.launch {
                    inboxRepo.getMessages(conversationId).flowOn(Dispatchers.IO).collect { r ->
                        when (r) {
                            is StarXResult.Success -> snapshot = snapshot.copy(selectedConversationMessages = r.data)
                            is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = formatLoadError("Could not load messages", r))
                            StarXResult.Loading -> Unit
                        }
                    }
                }
            }
            override fun onSaveInboxDraft(conversationId: String, draft: String) {
                scope.launch(Dispatchers.IO) {
                    val u = sessions.currentUser.value ?: return@launch
                    dao.upsertMessage(
                        com.starxflow.shared.data.room.RoomMessageEntity(
                            id = "draft-${System.currentTimeMillis()}",
                            userId = u.id,
                            organizationId = u.organizationId.orEmpty(),
                            conversationId = conversationId,
                            direction = "outbound",
                            role = "human",
                            content = draft,
                            status = "draft",
                            isInternal = true,
                            isDraft = true,
                            createdAt = "Draft"
                        )
                    )
                    snapshot = snapshot.copy(lastActionFeedback = "Draft saved locally.")
                }
            }
            override fun onSendMessage(conversationId: String, content: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.postMessage(conversationId, content) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "Reply sent.")
                            onSelectConversation(conversationId)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onUpdateControlMode(conversationId: String, mode: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.updateConversation(conversationId, controlMode = mode) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "Control mode set to $mode.")
                            refreshVertical(StarXDestination.INBOX)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onCreateLead(name: String, email: String?, phone: String?) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) {
                        apiClient.createLead(com.starxflow.shared.data.network.CreateLeadRequest(name = name, email = email, phone = phone))
                    }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "Lead added: $name")
                            refreshVertical(StarXDestination.CRM)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onUpdateLeadStatus(leadId: String, status: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.updateLeadStatus(leadId, status) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "Lead moved to $status.")
                            refreshVertical(StarXDestination.CRM)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onCreateTask(title: String, priority: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) {
                        apiClient.createTask(com.starxflow.shared.data.network.CreateTaskRequest(title = title, description = null, priority = priority))
                    }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "Task created.")
                            refreshVertical(StarXDestination.TASKS)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onToggleTaskStatus(task: TaskItem) {
                val next = if (task.status == "completed") "todo" else "completed"
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { tasksRepo.updateTaskStatus(task.id, next) }) {
                        is StarXResult.Success -> refreshVertical(StarXDestination.TASKS)
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onToggleAgent(agent: com.starxflow.shared.domain.model.Agent) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.updateAgent(agent.id, !agent.isActive) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "${agent.name} ${if (!agent.isActive) "activated" else "paused"}.")
                            refreshVertical(StarXDestination.WORKFORCE)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onToggleWorkflow(workflow: com.starxflow.shared.domain.model.Workflow) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.updateWorkflow(workflow.id, !workflow.isActive) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "${workflow.name} updated.")
                            refreshVertical(StarXDestination.AUTOMATION)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onDecideAutopilotApproval(approvalId: String, decision: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { verticalsClient.decideAutopilotApproval(approvalId, decision) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "Approval $decision submitted.")
                            refreshVertical(StarXDestination.AUTOPILOT)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onRequestStepUpChallenge(approvalId: String, onResult: (ok: Boolean, message: String, retryAfterSeconds: Int) -> Unit) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { verticalsClient.requestStepUpChallenge(approvalId) }) {
                        is StarXResult.Success -> onResult(true, "8-character verification code sent to your email.", r.data.retryAfterSeconds ?: 30)
                        is StarXResult.Error -> onResult(false, r.message, 0)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onVerifyStepUpAndApprove(approvalId: String, code: String, onResult: (ok: Boolean, message: String) -> Unit) {
                scope.launch {
                    when (val step = withContext(Dispatchers.IO) { verticalsClient.verifyStepUpOtp(approvalId, code) }) {
                        is StarXResult.Success -> {
                            val receipt = step.data.stepUpReceipt
                            when (val dec = withContext(Dispatchers.IO) {
                                verticalsClient.decideAutopilotApproval(approvalId, "approve", stepUpReceipt = receipt)
                            }) {
                                is StarXResult.Success -> {
                                    snapshot = snapshot.copy(lastActionFeedback = "Step-up verified — approval granted.")
                                    refreshVertical(StarXDestination.AUTOPILOT)
                                    onResult(true, "Approved.")
                                }
                                is StarXResult.Error -> onResult(false, dec.message)
                                StarXResult.Loading -> Unit
                            }
                        }
                        is StarXResult.Error -> onResult(false, step.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onRevokeConnectGrant(grantId: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { verticalsClient.revokeConnectGrant(grantId) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "OAuth grant revoked.")
                            refreshVertical(StarXDestination.CONNECT)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onRunPlayground(prompt: String) {
                scope.launch {
                    snapshot = snapshot.copy(sandboxBusy = true)
                    when (val r = withContext(Dispatchers.IO) { apiClient.previewAgentReply(prompt) }) {
                        is StarXResult.Success -> snapshot = snapshot.copy(sandboxBusy = false, sandboxReply = r.data.reply)
                        is StarXResult.Error -> snapshot = snapshot.copy(sandboxBusy = false, lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onOpenCreemCheckout(planId: String, billingCycle: String) {
                scope.launch {
                    val req = com.starxflow.shared.data.network.BillingCheckoutRequest(planId = planId, billingCycle = billingCycle)
                    when (val r = withContext(Dispatchers.IO) { verticalsClient.createCreemCheckoutUrl(req) }) {
                        is StarXResult.Success -> openSystemBrowser(context, r.data)
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onOpenBillingPortal() {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { verticalsClient.createBillingPortalUrl() }) {
                        is StarXResult.Success -> openSystemBrowser(context, r.data)
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onSearchGlobal(query: String) {
                scope.launch {
                    val r = withContext(Dispatchers.IO) { verticalsClient.searchGlobal(query) }
                    if (r is StarXResult.Success) snapshot = snapshot.copy(searchResults = r.data)
                }
            }
            override fun onRevokeDevice(deviceId: String, revokeAuthSession: Boolean) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.revokeDeviceSession(deviceId = deviceId, revokeAuthSession = revokeAuthSession) }) {
                        is StarXResult.Success -> {
                            snapshot = snapshot.copy(lastActionFeedback = "Device $deviceId revoked.")
                            refreshVertical(StarXDestination.SETTINGS)
                        }
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onPreviewPairing(userCode: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.previewPairing(userCode) }) {
                        is StarXResult.Success -> snapshot = snapshot.copy(pairingPreview = r.data)
                        is StarXResult.Error -> snapshot = snapshot.copy(pairingPreview = null, lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onClearPairingPreview() {
                snapshot = snapshot.copy(pairingPreview = null)
            }
            override fun onApprovePairingCode(userCode: String) {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.approvePairing(userCode) }) {
                        is StarXResult.Success -> snapshot = snapshot.copy(lastActionFeedback = "Device paired successfully.")
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override val canScanPairingQr: Boolean = true
            override val pairingQrActionLabel: String = "Scan QR Code"
            override fun onScanPairingQr(onCodeScanned: (String) -> Unit, onError: (String) -> Unit) {
                runCatching {
                    val options = GmsBarcodeScannerOptions.Builder()
                        .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
                        .enableAutoZoom()
                        .build()
                    GmsBarcodeScanning.getClient(context, options)
                        .startScan()
                        .addOnSuccessListener { barcode ->
                            val raw = barcode.rawValue?.trim().orEmpty()
                            if (raw.isNotEmpty()) {
                                onCodeScanned(raw)
                            } else {
                                onError("No pairing code found in that QR code.")
                            }
                        }
                        .addOnFailureListener { err ->
                            onError(err.localizedMessage ?: "QR scanner unavailable. Enter the 8-character code instead.")
                        }
                }.onFailure { err ->
                    onError(err.localizedMessage ?: "QR scanner unavailable. Enter the 8-character code instead.")
                }
            }
            override fun onRequestGdprExport() {
                scope.launch {
                    when (val r = withContext(Dispatchers.IO) { apiClient.exportGdprData() }) {
                        is StarXResult.Success -> snapshot = snapshot.copy(lastActionFeedback = "GDPR archive ready (${r.data.leadsCount} leads, ${r.data.conversationsCount} chats).")
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
                    }
                }
            }
            override fun onSignOut() {
                agenticBridge.cancelActiveStream()
                scope.launch {
                    withContext(Dispatchers.IO) {
                        runCatching { authRepo.logout() }
                        runCatching { dao.clearAllOnLogout() }
                        runCatching { prefs.clearAllCursorsOnLogout() }
                    }
                    snapshot = StarXWorkspaceSnapshot()
                }
            }
            override fun onDismissFeedback() {
                snapshot = snapshot.copy(lastActionFeedback = null)
            }
            override fun onMarkNotificationsRead(notificationId: String?, markAll: Boolean) {
                scope.launch {
                    val res = withContext(Dispatchers.IO) {
                        apiClient.markNotificationsRead(notificationId = notificationId, markAll = markAll)
                    }
                    if (res is StarXResult.Success) {
                        val updated = snapshot.notificationFeed.map { item ->
                            if (markAll || item.id == notificationId) item.copy(readAt = item.readAt ?: "read")
                            else item
                        }
                        snapshot = snapshot.copy(
                            notificationFeed = updated,
                            unreadNotifications = updated.count { it.readAt == null },
                            lastActionFeedback = if (markAll) "All notifications marked read." else null
                        )
                    } else if (res is StarXResult.Error) {
                        snapshot = snapshot.copy(lastActionFeedback = formatLoadError("Could not update notifications", res))
                    }
                }
            }
            override fun onUpdateAgentConfig(agentId: String, model: String, autonomyLevel: Int, maxSteps: Int, requireApproval: Boolean, systemPrompt: String) =
                agenticBridge.onUpdateAgentConfig(agentId, model, autonomyLevel, maxSteps, requireApproval, systemPrompt)
            override fun onTransitionAgentLifecycle(agentId: String, action: String, versionId: String?, reason: String?) =
                agenticBridge.onTransitionAgentLifecycle(agentId, action, versionId, reason)
            override fun onControlWorkforceRun(graphId: String, action: String) =
                agenticBridge.onControlWorkforceRun(graphId, action)
            override fun onWriteWorkforceMemory(agentId: String, memoryKey: String, content: String, tier: String) =
                agenticBridge.onWriteWorkforceMemory(agentId, memoryKey, content, tier)
            override fun onDeleteWorkforceMemory(memoryId: String) =
                agenticBridge.onDeleteWorkforceMemory(memoryId)
            override fun onSaveAutopilotPolicy(maxAutonomyLevel: Int, emergencyPaused: Boolean, financialLimitCents: Long?, retryLimit: Int, explicitOptInConfirmed: Boolean) =
                agenticBridge.onSaveAutopilotPolicy(maxAutonomyLevel, emergencyPaused, financialLimitCents, retryLimit, explicitOptInConfirmed)
            override fun onRunStudioChat(prompt: String, mode: String, agentId: String?, conversationId: String?) =
                agenticBridge.onRunStudioChat(prompt, mode, agentId, conversationId)
            override fun onCancelStudioStream() = agenticBridge.cancelActiveStream()
            override fun onSelectStudioConversation(conversationId: String) =
                agenticBridge.onSelectStudioConversation(conversationId)
            override fun onArchiveStudioConversation(conversationId: String) =
                agenticBridge.onArchiveStudioConversation(conversationId)
            override fun onRetrieveKnowledge(query: String) = agenticBridge.onRetrieveKnowledge(query)
            override fun onResolveSxieConflict(conflictId: String, action: String, authoritativeValue: String?) =
                agenticBridge.onResolveSxieConflict(conflictId, action, authoritativeValue)
            override fun onRefreshAiActivity(mode: String) = agenticBridge.onRefreshAiActivity(mode)
            override fun onSuggestInboxReply(conversationId: String) = agenticBridge.onSuggestInboxReply(conversationId)
            override fun onCreateAppointment(customerName: String, serviceName: String, startTime: String, endTime: String) =
                agenticBridge.onCreateAppointment(customerName, serviceName, startTime, endTime)
            override fun onCreateWorkflow(name: String, trigger: String, action: String, channel: String) =
                agenticBridge.onCreateWorkflow(name, trigger, action, channel)
            override fun onUpdateOnboardingStep(action: String, stepId: String?) =
                agenticBridge.onUpdateOnboardingStep(action, stepId)
        }
    }

    var resolvedIsDark by remember { mutableStateOf(initialTheme != StarXLiquidThemeMode.LIGHT) }
    com.starxflow.mobile.ui.theme.ApplyPlatformSystemBars(isDark = resolvedIsDark)

    suspend fun registerCurrentDevice(): Pair<Boolean, String?> {
        val devId = secureStorage.getString("native_device_id") ?: return true to null
        val isTablet = context.resources.configuration.smallestScreenWidthDp >= 600
        val platform = if (isTablet) "android_tablet" else "android_phone"
        val label = "${Build.MANUFACTURER} ${Build.MODEL}".trim().take(80).ifBlank { "Android Device" }
        return when (val reg = withContext(Dispatchers.IO) {
            apiClient.registerDeviceSession(
                RegisterDeviceRequest(
                    deviceId = devId,
                    platform = platform,
                    deviceLabel = label,
                    appVersion = BuildConfig.VERSION_NAME,
                    scope = "full_os"
                )
            )
        }) {
            is StarXResult.Success -> true to null
            is StarXResult.Error -> when (reg.statusCode) {
                404 -> true to "Signed in. Device registry endpoint is not deployed on this server yet."
                403 -> {
                    withContext(Dispatchers.IO) { runCatching { authRepo.logout() } }
                    false to reg.message
                }
                else -> true to null
            }
            StarXResult.Loading -> true to null
        }
    }

    LaunchedEffect(Unit) {
        if (showcaseEnabled) return@LaunchedEffect
        val restored = withContext(Dispatchers.IO) { authRepo.restoreSession() }
        if (restored) {
            val (ok, note) = registerCurrentDevice()
            if (!ok) {
                authError = note
            } else {
                val u = sessions.currentUser.value
                snapshot = snapshot.copy(
                    userEmail = u?.email.orEmpty(),
                    activeOrgId = u?.organizationId.orEmpty(),
                    activeWorkspaceName = u?.businessName?.ifBlank { "Personal Workspace" } ?: "Personal Workspace",
                    userRole = u?.role.orEmpty().ifBlank { "owner" },
                    lastActionFeedback = note
                )
                refreshAllCore()
                val initialDest = mapInitialDestination(initialRouteTab, EnvironmentConfig.current.allowDesignLab)
                if (initialDest != StarXDestination.DASHBOARD) {
                    refreshVertical(initialDest)
                }
            }
        }
    }

    LaunchedEffect(pendingAuthCallbackUri) {
        val cbUri = pendingAuthCallbackUri ?: return@LaunchedEffect
        onAuthCallbackHandled()
        if (showcaseEnabled) return@LaunchedEffect
        // Launch on the composition scope so clearing `pendingAuthCallbackUri` does NOT cancel
        // the in-flight PKCE token exchange and device registration coroutine.
        scope.launch {
            authBusy = true
            awaitingBrowser = false
            authError = null
            authStatus = "Completing sign-in…"
            try {
                val savedTx = secureStorage.getString(KEY_PENDING_PKCE_TX)
                if (!savedTx.isNullOrBlank()) {
                    pkceCoordinator.restorePendingTx(savedTx)
                }
                when (val res = pkceCoordinator.validateAndConsumeCallback(cbUri)) {
                    is PkceCallbackResult.Verified -> {
                        secureStorage.remove(KEY_PENDING_PKCE_TX)
                        val done = withContext(Dispatchers.IO) {
                            if (res.clientId.isNotEmpty()) {
                                apiClient.completeFirstPartyBrowserSignIn(
                                    code = res.code,
                                    codeVerifier = res.codeVerifier,
                                    clientId = res.clientId,
                                    redirectUri = res.redirectUri
                                )
                            } else {
                                apiClient.completePkceSignIn(res.code, res.codeVerifier)
                            }
                        }
                        when (done) {
                            is StarXResult.Success -> {
                                val (ok, note) = registerCurrentDevice()
                                if (!ok) {
                                    authError = note
                                    authStatus = null
                                } else {
                                    authStatus = null
                                    otpCodeSent = false
                                    snapshot = snapshot.copy(
                                        userEmail = done.data.email,
                                        activeOrgId = done.data.organizationId.orEmpty(),
                                        activeWorkspaceName = done.data.businessName.ifBlank { "Personal Workspace" },
                                        userRole = done.data.role,
                                        lastActionFeedback = note
                                    )
                                    refreshAllCore()
                                }
                            }
                            is StarXResult.Error -> {
                                authError = done.message
                                authStatus = null
                            }
                            StarXResult.Loading -> Unit
                        }
                    }
                    is PkceCallbackResult.Rejected -> {
                        if (res.reason.startsWith("Authorization cancelled") || res.reason.startsWith("Authorization request expired")) {
                            secureStorage.remove(KEY_PENDING_PKCE_TX)
                        }
                        authError = res.reason
                        authStatus = null
                    }
                }
            } catch (ce: kotlinx.coroutines.CancellationException) {
                throw ce
            } catch (e: Exception) {
                authError = e.message ?: "Could not complete sign-in. Please try again."
                authStatus = null
            } finally {
                authBusy = false
            }
        }
    }

    if (isSignedIn || showcaseEnabled) {
        StarXAdaptiveBusinessOsShell(
            snapshot = snapshot,
            actions = actions,
            allowDesignLab = EnvironmentConfig.current.allowDesignLab,
            initialDestination = mapInitialDestination(initialRouteTab, EnvironmentConfig.current.allowDesignLab),
            initialThemeMode = initialTheme,
            initialQualityCap = initialQuality,
            initialReducedTransparency = initialRT,
            initialReducedMotion = initialRM,
            initialBusyPattern = showcaseEnabled && initialBusyPattern,
            initialShowApprovalDetailId = if (showcaseEnabled) initialApprovalDetailId else null,
            showKeyboardHints = false,
            onResolvedIsDarkChanged = { resolvedIsDark = it },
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
        fun launchFirstPartyAuth(provider: String) {
            val env = EnvironmentConfig.current
            val isTablet = context.resources.configuration.smallestScreenWidthDp >= 600
            val platform = if (isTablet) "android_tablet" else "android_phone"
            val label = "${Build.MANUFACTURER} ${Build.MODEL}".trim().take(80).ifBlank { "Android Device" }
            authError = null
            val tx = runCatching {
                pkceCoordinator.beginFirstPartyAuth(
                    apiBaseUrl = env.apiBaseUrl,
                    clientId = "starx-android",
                    redirectUri = ANDROID_AUTH_REDIRECT_URI,
                    provider = provider,
                    deviceId = secureStorage.getString("native_device_id"),
                    deviceLabel = label,
                    platform = platform,
                    appVersion = BuildConfig.VERSION_NAME,
                    allowLoopbackHttp = env.environment == com.starxflow.shared.core.StarXEnvironment.DEV
                )
            }.getOrElse {
                authError = it.message ?: "Could not start browser sign-in."
                return
            }
            pkceCoordinator.exportPendingTx(tx.state)?.let { encoded ->
                secureStorage.putString(KEY_PENDING_PKCE_TX, encoded)
            }
            val opened = openSystemBrowser(context, tx.authorizeUrl)
            if (opened) {
                awaitingBrowser = true
                authBusy = true
                authStatus = if (provider == "google") {
                    "Complete Google sign-in in your browser to return to StarX Flow…"
                } else {
                    "Complete sign-in in your browser (existing web session or 8-character email code)…"
                }
            } else {
                pkceCoordinator.cancelPending(tx.state)
                secureStorage.remove(KEY_PENDING_PKCE_TX)
                authError = "Could not open your system browser. Verify a browser is installed and retry."
            }
        }

        StarXLiquidTheme(themeMode = initialTheme) {
            StarXAuthScreen(
                statusMessage = authStatus,
                errorMessage = authError,
                cooldownSeconds = otpCooldownSeconds,
                busy = authBusy,
                awaitingBrowser = awaitingBrowser,
                codeSent = otpCodeSent,
                onChangeEmail = {
                    otpCodeSent = false
                    authError = null
                    authStatus = null
                },
                onCancelAuth = {
                    pkceCoordinator.cancelPending()
                    secureStorage.remove(KEY_PENDING_PKCE_TX)
                    awaitingBrowser = false
                    authBusy = false
                    authStatus = "Browser sign-in cancelled."
                },
                onSendOtp = { email ->
                    scope.launch {
                        authBusy = true; authError = null; authStatus = null
                        when (val r = withContext(Dispatchers.IO) { apiClient.sendOtp(email) }) {
                            is StarXResult.Success -> {
                                otpCodeSent = true
                                authStatus = "8-character verification code sent to $email."
                            }
                            is StarXResult.Error -> {
                                authError = r.message
                                val wait = parseCooldownSeconds(r.statusCode, r.message)
                                if (wait > 0) otpCooldownSeconds = wait
                            }
                            StarXResult.Loading -> Unit
                        }
                        authBusy = false
                    }
                },
                onVerifyOtp = { email, code ->
                    scope.launch {
                        authBusy = true; authError = null
                        val env = EnvironmentConfig.current
                        if (env.supabaseUrl.isBlank() || env.supabaseAnonKey.isBlank()) {
                            authError = "Direct OTP requires Supabase configuration. Use Continue with StarX Flow above."
                            authBusy = false
                            return@launch
                        }
                        when (val r = withContext(Dispatchers.IO) { apiClient.verifyOtp(email, code) }) {
                            is StarXResult.Success -> {
                                val th = r.data.tokenHash
                                val uid = r.data.user?.id
                                if (!th.isNullOrBlank() && !uid.isNullOrBlank()) {
                                    when (val done = withContext(Dispatchers.IO) {
                                        apiClient.completeOtpSignIn(th, uid, r.data.user?.onboardingComplete == true)
                                    }) {
                                        is StarXResult.Success -> {
                                            val (ok, note) = registerCurrentDevice()
                                            if (!ok) {
                                                authError = note
                                                authStatus = null
                                            } else {
                                                authStatus = null
                                                otpCodeSent = false
                                                snapshot = snapshot.copy(
                                                    userEmail = done.data.email,
                                                    activeOrgId = done.data.organizationId.orEmpty(),
                                                    activeWorkspaceName = done.data.businessName.ifBlank { "Personal Workspace" },
                                                    userRole = done.data.role,
                                                    lastActionFeedback = note
                                                )
                                                refreshAllCore()
                                            }
                                        }
                                        is StarXResult.Error -> authError = done.message
                                        StarXResult.Loading -> Unit
                                    }
                                } else {
                                    authError = "Verification did not return a valid session token. Request a new code and try again."
                                }
                            }
                            is StarXResult.Error -> authError = r.message
                            StarXResult.Loading -> Unit
                        }
                        authBusy = false
                    }
                },
                onStartBrowserPkce = { launchFirstPartyAuth("starx") },
                onStartGoogleAuth = { launchFirstPartyAuth("google") }
            )
        }
    }
}
