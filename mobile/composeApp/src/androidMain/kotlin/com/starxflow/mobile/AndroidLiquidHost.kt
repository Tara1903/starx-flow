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
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXResult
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
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.koin.compose.koinInject

private fun openSystemBrowser(context: Context, url: String) {
    if (!isAllowedStarXExternalUrl(url)) return
    runCatching {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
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
    showShowcasePreview: Boolean = false,
    initialBusyPattern: Boolean = false,
    initialThemeOverride: String? = null,
    initialApprovalDetailId: String? = null,
    initialReducedMotionOverride: Boolean = false
) {
    val sessions: MobileSessionStore = koinInject()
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

    // Clear in-memory UI snapshot whenever session clears (forced 401/403 revocation, account switch, or logout!)
    LaunchedEffect(isSignedIn) {
        if (!isSignedIn && !showcaseEnabled) {
            snapshot = StarXWorkspaceSnapshot()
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
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.ORDERS -> coroutineScope {
                    val ordersDef = async(Dispatchers.IO) { ordersRepo.refreshOrders() }
                    val invDef = async(Dispatchers.IO) { verticalsClient.getInvoices() }
                    val r = ordersDef.await()
                    val inv = invDef.await()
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
                    agenticBridge.refreshStage25(dest)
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
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.SXIE -> {
                    val sx = withContext(Dispatchers.IO) { verticalsClient.getSxieOverview() }
                    snapshot = snapshot.copy(
                        sxieOverview = if (sx is StarXResult.Success) StarXViewState.Populated(sx.data) else StarXViewState.Error("Could not load SXIE overview.")
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.KNOWLEDGE -> {
                    val kb = withContext(Dispatchers.IO) { verticalsClient.getKnowledgeDocuments() }
                    snapshot = snapshot.copy(
                        knowledge = if (kb is StarXResult.Success) StarXViewState.Populated(kb.data) else StarXViewState.Error("Could not load knowledge base.")
                    )
                    agenticBridge.refreshStage25(dest)
                }
                StarXDestination.PLAYGROUND -> {
                    agenticBridge.refreshStage25(dest)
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
            override fun onOpenExternalBrowser(url: String) = openSystemBrowser(context, url)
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
                    when (val r = withContext(Dispatchers.IO) { inboxRepo.getMessages(conversationId).first() }) {
                        is StarXResult.Success -> snapshot = snapshot.copy(selectedConversationMessages = r.data)
                        is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                        StarXResult.Loading -> Unit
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
                            is StarXResult.Success -> {
                                val th = r.data.tokenHash
                                val uid = r.data.user?.id
                                if (!th.isNullOrBlank() && !uid.isNullOrBlank() && EnvironmentConfig.current.supabaseUrl.isNotBlank()) {
                                    when (val done = withContext(Dispatchers.IO) {
                                        apiClient.completeOtpSignIn(th, uid, r.data.user?.onboardingComplete == true)
                                    }) {
                                        is StarXResult.Success -> {
                                            authStatus = null
                                            refreshVertical(StarXDestination.DASHBOARD)
                                        }
                                        is StarXResult.Error -> authError = done.message
                                        StarXResult.Loading -> Unit
                                    }
                                } else {
                                    authStatus = "Verified! Complete session exchange via browser login."
                                }
                            }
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
