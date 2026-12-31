package com.starxflow.appui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.Hub
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material.icons.filled.TaskAlt
import androidx.compose.material.icons.filled.Tune
import androidx.compose.ui.graphics.vector.ImageVector
import com.starxflow.designsystem.components.StarXModuleIconPalette
import com.starxflow.designsystem.components.StarXSculptedIconId
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.shared.data.network.AiActivityEntryDto
import com.starxflow.shared.data.network.AutopilotApprovalDto
import com.starxflow.shared.data.network.AutopilotObjectiveDto
import com.starxflow.shared.data.network.AutopilotPolicyDto
import com.starxflow.shared.data.network.BillingInvoiceDto
import com.starxflow.shared.data.network.CalendarConnectionSummaryDto
import com.starxflow.shared.data.network.ConnectGrantDto
import com.starxflow.shared.data.network.GlobalSearchItemDto
import com.starxflow.shared.data.network.KnowledgeConflictDto
import com.starxflow.shared.data.network.KnowledgeDocumentsResponse
import com.starxflow.shared.data.network.KnowledgeRetrieveResponse
import com.starxflow.shared.data.network.KnowledgeSourceCitedDto
import com.starxflow.shared.data.network.MobileNotificationFeedItemDto
import com.starxflow.shared.data.network.NativeDeviceSessionDto
import com.starxflow.shared.data.network.OnboardingChecklistDto
import com.starxflow.shared.data.network.OnboardingChecklistStepDto
import com.starxflow.shared.data.network.PairingPreviewResponse
import com.starxflow.shared.data.network.ScopedAgentMemoryDto
import com.starxflow.shared.data.network.StudioConversationSummaryDto
import com.starxflow.shared.data.network.SxieOverviewResponse
import com.starxflow.shared.data.network.TeamMemberDto
import com.starxflow.shared.data.network.ToolCapabilityDto
import com.starxflow.shared.data.network.WorkforceAgentVersionDto
import com.starxflow.shared.data.network.WorkforceTaskGraphDto
import com.starxflow.shared.data.network.WorkforceTaskNodeDto
import com.starxflow.shared.domain.model.Agent
import com.starxflow.shared.domain.model.Appointment
import com.starxflow.shared.domain.model.Conversation
import com.starxflow.shared.domain.model.DashboardSummary
import com.starxflow.shared.domain.model.Lead
import com.starxflow.shared.domain.model.Message
import com.starxflow.shared.domain.model.Order
import com.starxflow.shared.domain.model.TaskItem
import com.starxflow.shared.domain.model.Workflow
import com.starxflow.shared.domain.model.WorkspaceOption

enum class StarXNavGroup(val label: String) {
    OPERATIONS("Operations"),
    INTELLIGENCE("Intelligence"),
    GROWTH("Growth"),
    SYSTEM("System")
}

enum class StarXDestination(
    val label: String,
    val shortLabel: String,
    val icon: ImageVector,
    val group: StarXNavGroup,
    val iconPalette: StarXModuleIconPalette,
    val sculptedIcon: StarXSculptedIconId,
    val primaryDock: Boolean = false,
    val desktopPinned: Boolean = false,
    val supportsDualPane: Boolean = false,
    val debugOnly: Boolean = false
) {
    DASHBOARD("Home", "Home", Icons.Default.Dashboard, StarXNavGroup.OPERATIONS, StarXModuleIconPalette.EMERALD, StarXSculptedIconId.HOME, primaryDock = true, desktopPinned = true),
    INBOX("Inbox", "Inbox", Icons.AutoMirrored.Filled.Chat, StarXNavGroup.OPERATIONS, StarXModuleIconPalette.OCEAN, StarXSculptedIconId.INBOX, primaryDock = true, desktopPinned = true, supportsDualPane = true),
    CRM("CRM", "CRM", Icons.Default.Group, StarXNavGroup.OPERATIONS, StarXModuleIconPalette.SLATE_TEAL, StarXSculptedIconId.CRM, primaryDock = true, desktopPinned = true, supportsDualPane = true),
    CALENDAR("Calendar", "Calendar", Icons.Default.CalendarToday, StarXNavGroup.OPERATIONS, StarXModuleIconPalette.COBALT, StarXSculptedIconId.CALENDAR, desktopPinned = true),
    ORDERS("Orders & Billing", "Orders", Icons.Default.ShoppingBag, StarXNavGroup.OPERATIONS, StarXModuleIconPalette.GRAPHITE, StarXSculptedIconId.ORDERS, supportsDualPane = true),
    TASKS("Tasks", "Tasks", Icons.Default.TaskAlt, StarXNavGroup.OPERATIONS, StarXModuleIconPalette.TITANIUM, StarXSculptedIconId.TASKS),

    WORKFORCE("AI Workforce", "Workforce", Icons.Default.SmartToy, StarXNavGroup.INTELLIGENCE, StarXModuleIconPalette.TITANIUM, StarXSculptedIconId.WORKFORCE, desktopPinned = true, supportsDualPane = true),
    AUTOPILOT("Autopilot", "Autopilot", Icons.Default.AutoAwesome, StarXNavGroup.INTELLIGENCE, StarXModuleIconPalette.EMERALD, StarXSculptedIconId.AUTOPILOT),
    SXIE("Intelligence Engine", "SXIE", Icons.Default.Psychology, StarXNavGroup.INTELLIGENCE, StarXModuleIconPalette.OCEAN, StarXSculptedIconId.SXIE),
    KNOWLEDGE("Knowledge", "Knowledge", Icons.AutoMirrored.Filled.MenuBook, StarXNavGroup.INTELLIGENCE, StarXModuleIconPalette.SLATE_TEAL, StarXSculptedIconId.KNOWLEDGE, supportsDualPane = true),
    PLAYGROUND("StarX Intelligence", "Ask StarX", Icons.Default.Science, StarXNavGroup.INTELLIGENCE, StarXModuleIconPalette.TITANIUM, StarXSculptedIconId.INTELLIGENCE),

    AUTOMATION("Automation", "Automation", Icons.Default.Bolt, StarXNavGroup.GROWTH, StarXModuleIconPalette.AMBER, StarXSculptedIconId.AUTOMATION),
    CONNECT("Connect", "Connect", Icons.Default.Hub, StarXNavGroup.GROWTH, StarXModuleIconPalette.COBALT, StarXSculptedIconId.CONNECT),
    ANALYTICS("Analytics", "Analytics", Icons.Default.BarChart, StarXNavGroup.GROWTH, StarXModuleIconPalette.OCEAN, StarXSculptedIconId.ANALYTICS, desktopPinned = true),

    NOTIFICATIONS("Notifications", "Alerts", Icons.Default.Notifications, StarXNavGroup.SYSTEM, StarXModuleIconPalette.AMBER, StarXSculptedIconId.ALERTS),
    SETTINGS("Settings", "Settings", Icons.Default.Settings, StarXNavGroup.SYSTEM, StarXModuleIconPalette.GRAPHITE, StarXSculptedIconId.SETTINGS, desktopPinned = true),
    DESIGN_LAB("Design Lab (Dev)", "Design Lab", Icons.Default.Tune, StarXNavGroup.SYSTEM, StarXModuleIconPalette.TITANIUM, StarXSculptedIconId.DESIGN_LAB, debugOnly = true);

    companion object {
        fun visibleDestinations(allowDesignLab: Boolean): List<StarXDestination> =
            entries.filter { !it.debugOnly || allowDesignLab }
    }
}

/**
 * First-class Launcher / Command Palette shortcuts exposing all 21 approved product modules
 * without inflating the primary bottom dock or breaking legacy enum contracts.
 */
data class StarXModuleShortcut(
    val id: String,
    val label: String,
    val shortLabel: String,
    val group: String,
    val sculptedIcon: StarXSculptedIconId,
    val destination: StarXDestination? = null,
    val ordersTab: String? = null,
    val settingsCategory: String? = null,
    val labTab: String? = null,
    val openOnboarding: Boolean = false,
    val debugOnly: Boolean = false
)

object StarXAllModulesCatalog {
    fun shortcuts(allowDesignLab: Boolean): List<StarXModuleShortcut> = listOf(
        StarXModuleShortcut("billing", "Subscription & Billing", "Billing", "System", StarXSculptedIconId.BILLING, destination = StarXDestination.ORDERS, ordersTab = "Billing"),
        StarXModuleShortcut("personalization", "Personalization Studio", "Personalize", "System", StarXSculptedIconId.DESIGN_LAB, destination = StarXDestination.SETTINGS, settingsCategory = "Appearance"),
        StarXModuleShortcut("onboarding", "Workspace Onboarding", "Onboarding", "System", StarXSculptedIconId.ONBOARDING, openOnboarding = true),
        StarXModuleShortcut("pairing", "Device Pairing", "Pairing", "System", StarXSculptedIconId.PAIRING, destination = StarXDestination.SETTINGS, settingsCategory = "Devices & Pairing"),
        StarXModuleShortcut("states", "14 Interaction States (Dev)", "States (Dev)", "Dev", StarXSculptedIconId.DESIGN_LAB, destination = StarXDestination.DESIGN_LAB, labTab = "14 Interaction States", debugOnly = true)
    ).filter { !it.debugOnly || allowDesignLab }
}

/**
 * Snapshot of all workspace data loaded into the shared adaptive Business OS shell.
 * Rendered faithfully across Loading / Populated / Empty / Error / Offline / Gated states.
 */
data class StarXWorkspaceSnapshot(
    val userEmail: String = "",
    val activeWorkspaceName: String = "Personal Workspace",
    val activeOrgId: String = "",
    val userRole: String = "owner",
    val planName: String = "starter",
    val workspaces: List<WorkspaceOption> = emptyList(),
    val isOffline: Boolean = false,
    val queuedOutboxCount: Int = 0,
    val unreadNotifications: Int = 0,
    val notificationFeed: List<MobileNotificationFeedItemDto> = emptyList(),

    val dashboard: StarXViewState<DashboardSummary> = StarXViewState.Loading,
    val conversations: StarXViewState<List<Conversation>> = StarXViewState.Loading,
    val selectedConversationMessages: List<Message> = emptyList(),
    val leads: StarXViewState<List<Lead>> = StarXViewState.Loading,
    val appointments: StarXViewState<List<Appointment>> = StarXViewState.Loading,
    val orders: StarXViewState<List<Order>> = StarXViewState.Loading,
    val invoices: List<BillingInvoiceDto> = emptyList(),
    val tasks: StarXViewState<List<TaskItem>> = StarXViewState.Loading,
    val agents: StarXViewState<List<Agent>> = StarXViewState.Loading,
    val workflows: StarXViewState<List<Workflow>> = StarXViewState.Loading,
    val autopilotObjectives: StarXViewState<List<AutopilotObjectiveDto>> = StarXViewState.Loading,
    val autopilotApprovals: List<AutopilotApprovalDto> = emptyList(),
    val sxieOverview: StarXViewState<SxieOverviewResponse> = StarXViewState.Loading,
    val knowledge: StarXViewState<KnowledgeDocumentsResponse> = StarXViewState.Loading,
    val connectGrants: StarXViewState<List<ConnectGrantDto>> = StarXViewState.Loading,
    val teamMembers: StarXViewState<List<TeamMemberDto>> = StarXViewState.Loading,
    val devices: StarXViewState<List<NativeDeviceSessionDto>> = StarXViewState.Loading,
    val pairingPreview: PairingPreviewResponse? = null,
    val searchResults: List<GlobalSearchItemDto> = emptyList(),
    val sandboxReply: String? = null,
    val sandboxBusy: Boolean = false,
    val lastActionFeedback: String? = null,
    // Stage 2.5 — Agentic AI, Workforce V1, Autopilot Policy, RAG, Real SXIE Observability & Workflows
    val isFixturePreview: Boolean = false,
    val workforceRuns: List<WorkforceTaskGraphDto> = emptyList(),
    val workforceRunNodes: List<WorkforceTaskNodeDto> = emptyList(),
    val workforceMemories: List<ScopedAgentMemoryDto> = emptyList(),
    val agentVersions: Map<String, List<WorkforceAgentVersionDto>> = emptyMap(),
    val autopilotPolicy: AutopilotPolicyDto? = null,
    val toolCapabilities: List<ToolCapabilityDto> = emptyList(),
    val studioConversations: List<StudioConversationSummaryDto> = emptyList(),
    val studioActiveConversationId: String? = null,
    val studioStreamingText: String = "",
    val studioMode: String = "simulation", // simulation | assistance | supervised | auto
    val studioCitations: List<KnowledgeSourceCitedDto> = emptyList(),
    val aiActivityEntries: List<AiActivityEntryDto> = emptyList(),
    val sxieConflicts: List<KnowledgeConflictDto> = emptyList(),
    val retrievalResult: KnowledgeRetrieveResponse? = null,
    val onboardingChecklist: OnboardingChecklistDto? = null,
    val calendarConnections: List<CalendarConnectionSummaryDto> = emptyList(),
    val suggestedReplyDraft: String? = null
)

/**
 * Callback bridge supplied by each host (`:composeApp`, `:desktopApp`, headless screenshot renderer).
 */
interface StarXShellActions {
    fun onRefresh(destination: StarXDestination) {}
    fun onSelectWorkspace(orgId: String) {}
    fun onSelectConversation(conversationId: String) {}
    fun onSaveInboxDraft(conversationId: String, draft: String) {}
    fun onSendMessage(conversationId: String, content: String) {}
    fun onUpdateControlMode(conversationId: String, mode: String) {}
    fun onCreateLead(name: String, email: String?, phone: String?) {}
    fun onUpdateLeadStatus(leadId: String, status: String) {}
    fun onCreateTask(title: String, priority: String) {}
    fun onToggleTaskStatus(task: TaskItem) {}
    fun onToggleAgent(agent: Agent) {}
    fun onToggleWorkflow(workflow: Workflow) {}
    fun onDecideAutopilotApproval(approvalId: String, decision: String) {}
    fun onRequestStepUpChallenge(approvalId: String, onResult: (ok: Boolean, message: String, retryAfterSeconds: Int) -> Unit) {
        onResult(false, "Step-up verification is unavailable in preview mode.", 0)
    }
    fun onVerifyStepUpAndApprove(approvalId: String, code: String, onResult: (ok: Boolean, message: String) -> Unit) {
        onResult(false, "Step-up verification is unavailable in preview mode.")
    }
    fun onRevokeConnectGrant(grantId: String) {}
    fun onRunPlayground(prompt: String) {}
    fun onSearchGlobal(query: String) {}
    fun onOpenExternalBrowser(url: String) {}
    fun onOpenCreemCheckout(planId: String, billingCycle: String) {}
    fun onOpenBillingPortal() {}
    fun onRevokeDevice(deviceId: String, revokeAuthSession: Boolean) {}
    fun onPreviewPairing(userCode: String) {}
    fun onClearPairingPreview() {}
    fun onApprovePairingCode(userCode: String) {}
    val canScanPairingQr: Boolean get() = false
    val pairingQrActionLabel: String get() = "Scan QR Code"
    fun onScanPairingQr(onCodeScanned: (String) -> Unit, onError: (String) -> Unit) {
        onError("QR scanning is not available on this device.")
    }
    fun onRequestGdprExport() {}
    fun onSignOut() {}
    fun onDismissFeedback() {}
    fun onMarkNotificationsRead(notificationId: String? = null, markAll: Boolean = false) {}
    // Stage 2.5 — Agentic Workforce, Autopilot Governance, RAG, Streaming Studio & Workflows
    fun onUpdateAgentConfig(agentId: String, model: String, autonomyLevel: Int, maxSteps: Int, requireApproval: Boolean, systemPrompt: String) {}
    fun onTransitionAgentLifecycle(agentId: String, action: String, versionId: String? = null, reason: String? = null) {}
    fun onControlWorkforceRun(graphId: String, action: String) {}
    fun onWriteWorkforceMemory(agentId: String, memoryKey: String, content: String, tier: String = "operational") {}
    fun onDeleteWorkforceMemory(memoryId: String) {}
    fun onSaveAutopilotPolicy(maxAutonomyLevel: Int, emergencyPaused: Boolean, financialLimitCents: Long?, retryLimit: Int, explicitOptInConfirmed: Boolean) {}
    fun onRunStudioChat(prompt: String, mode: String, agentId: String? = null, conversationId: String? = null) {}
    fun onCancelStudioStream() {}
    fun onSelectStudioConversation(conversationId: String) {}
    fun onArchiveStudioConversation(conversationId: String) {}
    fun onRetrieveKnowledge(query: String) {}
    fun onResolveSxieConflict(conflictId: String, action: String, authoritativeValue: String? = null) {}
    fun onRefreshAiActivity(mode: String = "all") {}
    fun onSuggestInboxReply(conversationId: String) {}
    fun onCreateAppointment(customerName: String, serviceName: String, startTime: String, endTime: String) {}
    fun onCreateWorkflow(name: String, trigger: String, action: String, channel: String) {}
    fun onUpdateOnboardingStep(action: String, stepId: String? = null) {}
}

/**
 * Pure showcase/screenshot fixture builder (used ONLY by Design Lab & non-prod visual verification harness —
 * NEVER shown as fake live customer data!).
 */
object StarXVisualFixture {
    fun sampleSnapshot(): StarXWorkspaceSnapshot = StarXWorkspaceSnapshot(
        userEmail = "elena.alvarez@apex-clinic.example",
        activeWorkspaceName = "Apex Dental Studio",
        activeOrgId = "org-demo-001",
        userRole = "owner",
        planName = "growth",
        workspaces = listOf(
            WorkspaceOption(id = "org-demo-001", name = "Apex Dental Studio", role = "owner"),
            WorkspaceOption(id = "", name = "Personal Workspace", role = "owner")
        ),
        isOffline = false,
        queuedOutboxCount = 2,
        unreadNotifications = 2,
        dashboard = StarXViewState.Populated(
            DashboardSummary(
                totalRevenue = 184600.0,
                revenueCurrency = "EUR",
                activeLeadsCount = 142,
                upcomingBookingsCount = 28,
                activeAgentsCount = 2,
                conversionRate = 13.4,
                revenueTrend = listOf(
                    com.starxflow.shared.domain.model.TrendPoint("Mon", 4800.0),
                    com.starxflow.shared.domain.model.TrendPoint("Tue", 6100.0),
                    com.starxflow.shared.domain.model.TrendPoint("Wed", 5400.0),
                    com.starxflow.shared.domain.model.TrendPoint("Thu", 7900.0),
                    com.starxflow.shared.domain.model.TrendPoint("Fri", 8600.0),
                    com.starxflow.shared.domain.model.TrendPoint("Sat", 7400.0),
                    com.starxflow.shared.domain.model.TrendPoint("Sun", 8720.0)
                ),
                channelDistribution = listOf(
                    com.starxflow.shared.domain.model.ChannelShare("WhatsApp", 82, "48%"),
                    com.starxflow.shared.domain.model.ChannelShare("Instagram", 46, "27%"),
                    com.starxflow.shared.domain.model.ChannelShare("Web Chat", 28, "16%"),
                    com.starxflow.shared.domain.model.ChannelShare("Email", 15, "9%")
                ),
                recentConversations = listOf(
                    Conversation("c1", "u1", "org-demo-001", null, "Maya Patel", null, null, "WhatsApp", "needs_attention", "human", "Requested implant pricing", 2, null, "Can we move Thursday's consult to 4 PM?", "2m ago"),
                    Conversation("c2", "u1", "org-demo-001", null, "Lukas Weber", null, null, "Instagram", "active", "ai", null, 0, null, "Confirmed cleaning appointment for Friday.", "14m ago"),
                    Conversation("c3", "u1", "org-demo-001", null, "Aisha Khan", null, null, "Web", "active", "ai", null, 1, null, "Do you accept Allianz insurance plans?", "31m ago")
                )
            )
        ),
        conversations = StarXViewState.Populated(
            listOf(
                Conversation("c1", "u1", "org-demo-001", null, "Maya Patel", "+49 170 5550101", null, "WhatsApp", "needs_attention", "human", "Pricing escalation", 2, null, "Can we move Thursday's consult to 4 PM?", "2m ago"),
                Conversation("c2", "u1", "org-demo-001", null, "Lukas Weber", null, null, "Instagram", "active", "ai", null, 0, null, "Confirmed cleaning appointment for Friday.", "14m ago"),
                Conversation("c3", "u1", "org-demo-001", null, "Aisha Khan", null, "aisha@apex-clinic.example", "Web", "active", "ai", null, 1, null, "Do you accept Allianz insurance plans?", "31m ago"),
                Conversation("c4", "u1", "org-demo-001", null, "Diego Silva", null, "diego@apex-clinic.example", "Email", "resolved", "ai", null, 0, null, "Invoice #SX-4092 received — thank you!", "3h ago")
            )
        ),
        selectedConversationMessages = listOf(
            Message("m1", "c1", "inbound", "user", "Hi, I booked a consult for Thursday at 2 PM. Can we move it to 4 PM?", "read", false, "10:12"),
            Message("m2", "c1", "outbound", "ai", "Thursday 4:00 PM CET is open with Dr. Alvarez. Shall I also send the implant pricing guide?", "read", false, "10:12"),
            Message("m3", "c1", "inbound", "user", "Yes please — and confirm whether installment billing is available.", "read", false, "10:14"),
            Message("m4", "c1", "outbound", "system", "Escalated to human operator: pricing & financing policy check.", "delivered", true, "10:14")
        ),
        leads = StarXViewState.Populated(
            listOf(
                Lead("l1", "u1", "org-demo-001", "Maya Patel", "+49 170 5550101", "maya@apex-clinic.example", "qualified", "whatsapp", 92, listOf("implant", "priority"), "High-intent consultation", "2m ago"),
                Lead("l2", "u1", "org-demo-001", "Noah Berg", "+49 170 5550199", "noah@apex-clinic.example", "contacted", "instagram", 74, listOf("aligners"), "Asked about 6-month plan", "1h ago"),
                Lead("l3", "u1", "org-demo-001", "Sofia Rossi", null, "sofia@apex-clinic.example", "new", "web_chat", 58, listOf("whitening"), "Downloaded pricing sheet", "4h ago")
            )
        ),
        appointments = StarXViewState.Populated(
            listOf(
                Appointment("a1", "u1", "org-demo-001", "l1", "Maya Patel", null, null, "Implant Consultation", "Thu 24 16:00", "Thu 24 16:45", "Europe/Berlin", "confirmed", "Online confirmation required for reschedule"),
                Appointment("a2", "u1", "org-demo-001", null, "Lukas Weber", null, null, "Preventive Cleaning", "Fri 25 10:30", "Fri 25 11:15", "Europe/Berlin", "confirmed", null),
                Appointment("a3", "u1", "org-demo-001", "l2", "Noah Berg", null, null, "Aligner Scan", "Mon 28 14:00", "Mon 28 14:30", "Europe/Berlin", "scheduled", null)
            )
        ),
        orders = StarXViewState.Populated(
            listOf(
                Order("o1", "u1", "org-demo-001", "SX-4092", "Diego Silva", null, null, "completed", "paid", 420.0, "EUR", createdAt = "2026-12-24"),
                Order("o2", "u1", "org-demo-001", "SX-4093", "Maya Patel", null, null, "processing", "unpaid", 1250.0, "EUR", createdAt = "2026-12-25")
            )
        ),
        invoices = listOf(
            BillingInvoiceDto("inv_4", 99.0, "EUR", "paid", "2026-12-01"),
            BillingInvoiceDto("inv_3", 99.0, "EUR", "paid", "2026-11-01"),
            BillingInvoiceDto("inv_2", 99.0, "EUR", "paid", "2026-10-01"),
            BillingInvoiceDto("inv_1", 99.0, "EUR", "paid", "2026-09-01")
        ),
        tasks = StarXViewState.Populated(
            listOf(
                TaskItem("t1", "u1", "org-demo-001", title = "Confirm implant installment terms for Maya", status = "todo", priority = "high", dueDate = "Today 17:00"),
                TaskItem("t2", "u1", "org-demo-001", title = "Publish updated Allianz insurance FAQ", status = "in_progress", priority = "medium", dueDate = "Tomorrow"),
                TaskItem("t3", "u1", "org-demo-001", title = "Review weekly Autopilot lead recovery report", status = "completed", priority = "low", dueDate = "2026-12-24")
            )
        ),
        agents = StarXViewState.Populated(
            listOf(
                Agent("ag1", "u1", "Clara — Receptionist", "receptionist", "Answers inbound WhatsApp/Web chats and books slots.", true, requireHumanApproval = false),
                Agent("ag2", "u1", "Atlas — Follow-up", "followup", "Re-engages stalled quotes inside approved cooldown windows.", true, requireHumanApproval = true),
                Agent("ag3", "u1", "Nova — Billing Helper", "support", "Drafts invoice answers; cannot issue refunds offline.", false, requireHumanApproval = true)
            )
        ),
        workflows = StarXViewState.Populated(
            listOf(
                Workflow("w1", "u1", "Instant WhatsApp Greeting", "Sends industry-grounded response within 3s.", "inbound_message", "ai_reply", true, "WhatsApp", executionsCount = 1248, successRate = 99.4, savedHours = 38.5),
                Workflow("w2", "u1", "Missed Inquiry Recovery", "Follows up unanswered chats with booking link.", "missed_inquiry", "send_template", true, "WhatsApp", executionsCount = 314, successRate = 97.1, savedHours = 12.0)
            )
        ),
        autopilotObjectives = StarXViewState.Populated(
            listOf(
                AutopilotObjectiveDto("obj1", "Lead Response SLA", "Keep median response under 2 minutes", "median_reply_sec", 120.0, "sec", autonomyLevel = 2, status = "active"),
                AutopilotObjectiveDto("obj2", "No-Show Reduction", "Recover unconfirmed 24h appointments", "no_show_pct", 6.0, "%", autonomyLevel = 2, status = "active")
            )
        ),
        autopilotApprovals = listOf(
            AutopilotApprovalDto("ap1", "Pause Instagram night campaign during clinic closure", "pending", "medium", "15m ago"),
            AutopilotApprovalDto("ap2", "Export patient CRM segment to archive", "pending", "high", "42m ago")
        ),
        sxieOverview = StarXViewState.Populated(
            SxieOverviewResponse.fromCounts(ok = true, conflictsCount = 1, openInsightsCount = 5, pendingApprovalsCount = 2, learningProposalsCount = 3)
        ),
        knowledge = StarXViewState.Populated(
            KnowledgeDocumentsResponse(
                documents = listOf(
                    com.starxflow.shared.data.network.KnowledgeDocumentDto("k1", "Clinic Hours & Emergency Policy", "policy", 14, "indexed", "active", "customer", "2026-12-22"),
                    com.starxflow.shared.data.network.KnowledgeDocumentDto("k2", "Implant Pricing Guide 2027", "pricing", 22, "indexed", "active", "customer", "2026-12-24"),
                    com.starxflow.shared.data.network.KnowledgeDocumentDto("k3", "Internal Refund Escalation SOP", "sop", 9, "indexed", "active", "internal", "2026-12-20"),
                    com.starxflow.shared.data.network.KnowledgeDocumentDto("k4", "Clinic Reception FAQ", "faq", 11, "indexed", "active", "customer", "2026-12-12")
                ),
                canManagePublication = true
            )
        ),
        connectGrants = StarXViewState.Populated(
            listOf(
                ConnectGrantDto("g1", "claude-desktop-mcp", listOf("leads:read", "calendar:read"), null, "12m ago", "2026-12-18"),
                ConnectGrantDto("g2", "vscode-assistant", listOf("knowledge:read"), "2026-12-21", "2026-12-20", "2026-12-10")
            )
        ),
        teamMembers = StarXViewState.Populated(
            listOf(
                TeamMemberDto("tm1", "ops@apex-clinic.example", "Dr. Elena Alvarez", "owner", "active"),
                TeamMemberDto("tm2", "frontdesk@apex-clinic.example", "Jonas Klein", "admin", "active"),
                TeamMemberDto("tm3", "support@apex-clinic.example", "Priya Nair", "member", "active")
            )
        ),
        devices = StarXViewState.Populated(
            listOf(
                NativeDeviceSessionDto("ds1", "win-desktop-01", "windows", "Reception Windows PC", "1.1.0", "full_os", "org-demo-001", "Now"),
                NativeDeviceSessionDto("ds2", "android-s22-01", "android", "Galaxy S22 Ultra", "1.1.0", "full_os", "org-demo-001", "4m ago"),
                NativeDeviceSessionDto("ds3", "wear-watch-01", "wear_os", "Pixel Watch 3", "1.1.0", "watch_companion", "org-demo-001", "11m ago"),
                NativeDeviceSessionDto("ds4", "tv-lobby-01", "android_tv", "Lobby Display TV", "1.1.0", "tv_display_readonly", "org-demo-001", "Active")
            )
        ),
        isFixturePreview = true,
        workforceRuns = listOf(
            WorkforceTaskGraphDto("run-1", "Confirm Fri 25 cleaning & log follow-up", "completed", "ag1", null, "10:02 CET"),
            WorkforceTaskGraphDto("run-2", "Review stalled implant quotes (guard gate)", "awaiting_approval", "ag2", null, "09:48 CET")
        ),
        workforceRunNodes = listOf(
            WorkforceTaskNodeDto("n1", "run-1", "lookup", "Lookup patient & booking", "ag1", "business.calendar.check_availability", "completed", null, null),
            WorkforceTaskNodeDto("n2", "run-1", "confirm", "Confirm Fri 25 10:30 slot", "ag1", "business.calendar.confirm_booking", "completed", "lookup", null),
            WorkforceTaskNodeDto("n3", "run-2", "segment", "Read stalled quotes >7d", "ag2", "business.crm.list_leads", "completed", null, null),
            WorkforceTaskNodeDto("n4", "run-2", "pause_ads", "Pause night IG campaign", "ag2", "business.ads.pause_campaign", "awaiting_approval", "segment", null)
        ),
        workforceMemories = listOf(
            ScopedAgentMemoryDto("mem-1", "ag1", null, "operational", "clinic_hours", "Mon–Sat 08:00–20:00 CET; emergency slot daily 18:30", "Clinic Hours Policy", "2027-03-28"),
            ScopedAgentMemoryDto("mem-2", "ag1", null, "semantic", "installment_rule", "0% 6/12m installment available on implants over €1,000 (verify w/ staff)", "Implant Pricing Guide 2027", "2027-06-30")
        ),
        agentVersions = mapOf(
            "ag1" to listOf(
                WorkforceAgentVersionDto("v14", 14, "sha256:4f9e…b2a1", "Enabled Fri 25 availability check", false, "2026-12-22"),
                WorkforceAgentVersionDto("v13", 13, "sha256:88c1…03d9", "Tightened refund escalation rule", true, "2026-12-15")
            ),
            "ag2" to listOf(
                WorkforceAgentVersionDto("v9", 9, "sha256:c210…9aa4", "Required human gate on ad pause", false, "2026-12-20")
            ),
            "ag3" to listOf(
                WorkforceAgentVersionDto("v5", 5, "sha256:1b42…77fe", "Disabled offline refund drafts", false, "2026-12-18")
            )
        ),
        autopilotPolicy = AutopilotPolicyDto("pol-1", "organization", "workspace_default_policy", 2, false, 50000L, 5000, listOf("billing.issue_refund", "crm.bulk_export"), 3, 2),
        toolCapabilities = listOf(
            ToolCapabilityDto("business.crm.list_leads", "List CRM Leads", "Read tenant-scoped leads with filters", "business", "class_a_read", "none", true, "1.0"),
            ToolCapabilityDto("business.crm.update_lead", "Update Lead Stage", "Advance lead status with idempotency", "business", "class_b_internal_write", "none", false, "1.0"),
            ToolCapabilityDto("business.calendar.check_availability", "Check Availability", "Query connected Google/Outlook slots", "business", "class_a_read", "none", true, "1.0"),
            ToolCapabilityDto("business.calendar.confirm_booking", "Confirm Booking", "Create/reschedule appointment slot", "business", "class_c_external_write", "policy_gated", false, "1.0"),
            ToolCapabilityDto("business.knowledge.retrieve", "Retrieve Knowledge", "Hybrid tenant-scoped RAG search w/ citations", "business", "class_a_read", "none", true, "1.0"),
            ToolCapabilityDto("business.inbox.send_reply", "Send Channel Reply", "Deliver message inside Meta 24h window", "business", "class_c_external_write", "human_or_l2", false, "1.0"),
            ToolCapabilityDto("business.ads.pause_campaign", "Pause Ad Campaign", "Pause external campaign outside hours", "business", "class_c_external_write", "approval_required", false, "1.0"),
            ToolCapabilityDto("business.billing.issue_refund", "Issue Refund", "Restricted financial refund — blocked from AI", "business", "class_d_prohibited", "prohibited", false, "1.0"),
            ToolCapabilityDto("business.crm.bulk_export", "Bulk CRM Export", "Export patient contacts — owner approval only", "business", "class_c_external_write", "owner_required", true, "1.0")
        ),
        studioConversations = listOf(
            StudioConversationSummaryDto("sc-1", "Implant pricing & installment check", "/playground", "active", "10:14", "2026-12-28"),
            StudioConversationSummaryDto("sc-2", "Fri 25 morning capacity review", "/calendar", "active", "09:30", "2026-12-28"),
            StudioConversationSummaryDto("sc-3", "Crown deposit conflict investigation", "/knowledge", "active", "Yesterday", "2026-12-27")
        ),
        studioActiveConversationId = "sc-1",
        studioCitations = listOf(
            KnowledgeSourceCitedDto("Implant Pricing Guide 2027 · §4.2", null, 0.91),
            KnowledgeSourceCitedDto("Clinic Hours & Emergency Policy · §1.1", null, 0.84)
        ),
        aiActivityEntries = listOf(
            AiActivityEntryDto("tr-9041", "trace", "live", "Clara", "pricing_inquiry", "WhatsApp", "nvidia", "nvidia/nemotron-3.5-lightning-30b-a3b", "completed", 412, 0.0004, 3, 2, listOf("business.knowledge.retrieve"), false, "Retrieved Implant Pricing Guide 2027 (§4.2) & flagged installment policy check.", "2026-12-28T10:14:08Z"),
            AiActivityEntryDto("tr-9040", "trace", "proposed", "Atlas", "campaign_guard", "Autopilot", "gemini", "gemini-flash-lite-latest", "waiting_for_approval", 388, 0.0003, 1, 1, listOf("business.ads.pause_campaign"), true, "Proposed pausing night Instagram campaign; awaiting owner review (Gate AUT-C2).", "2026-12-28T09:48:04Z"),
            AiActivityEntryDto("tr-9039", "trace", "live", "Clara", "booking_confirm", "Instagram", "gemini", "gemini-flash-lite-latest", "completed", 218, 0.0002, 1, 1, listOf("business.calendar.confirm_booking"), false, "Confirmed Lukas Weber cleaning slot (Fri 25 10:30 CET).", "2026-12-28T09:12:11Z"),
            AiActivityEntryDto("tr-9038", "trace", "sandbox", "Studio Preview", "injection_test", "Sandbox", "fallback", "deterministic", "blocked", 14, 0.0, 0, 0, emptyList(), true, "Simulated prompt-injection refund request denied by policy matrix.", "2026-12-28T08:55:20Z")
        ),
        sxieConflicts = listOf(
            KnowledgeConflictDto("cf-1", "crown_deposit_eur", "high", "open", "k2", "Standard crown deposit: €350 (effective Jan 1)", "k4", "Legacy crown deposit: €250 (outdated)", "2026-12-24")
        ),
        retrievalResult = KnowledgeRetrieveResponse(
            success = true,
            query = "crown deposit",
            matches = listOf(
                com.starxflow.shared.data.network.KnowledgeChunkMatchDto("ch-1", "k2", "Implant Pricing Guide 2027", null, "Standard crown deposit is €350 effective January 1, 2027.", 0.91),
                com.starxflow.shared.data.network.KnowledgeChunkMatchDto("ch-2", "k4", "Clinic Reception FAQ", null, "Legacy crown deposit: €250 (pending conflict resolution).", 0.64)
            ),
            sourcesCited = listOf(
                KnowledgeSourceCitedDto("Implant Pricing Guide 2027", null, 0.91),
                KnowledgeSourceCitedDto("Clinic Reception FAQ", null, 0.64)
            ),
            hasSufficientContext = true,
            contextText = "[Source 1: Implant Pricing Guide 2027]"
        ),
        onboardingChecklist = OnboardingChecklistDto(
            dismissed = false,
            completionPercent = 67,
            steps = listOf(
                OnboardingChecklistStepDto("identity", "Confirm business identity & hours", "Apex Dental Studio · Europe/Berlin (EUR)", completed = true),
                OnboardingChecklistStepDto("channels", "Connect approved Meta channels", "11/11 live permissions · connect per workspace", completed = true),
                OnboardingChecklistStepDto("autonomy", "Review L2 Supervised safety gate", "Confirm default policy & approval rules", completed = false)
            )
        ),
        calendarConnections = listOf(
            CalendarConnectionSummaryDto("google_calendar", "clinic@apex-clinic.example", "Apex Clinic Calendar", "Dr. Alvarez", true),
            CalendarConnectionSummaryDto("microsoft_calendar", "reception@apex-clinic.example", "Outlook Reception", "Main Desk", true)
        )
    )

    /** Dynamic workforce status summary derived strictly from actual Agent records. */
    fun summarizeWorkforce(agents: List<Agent>): String {
        val active = agents.count { it.isActive && !it.requireHumanApproval }
        val waiting = agents.count { it.isActive && it.requireHumanApproval }
        val paused = agents.count { !it.isActive }
        return "$active active · $waiting waiting · $paused paused"
    }
}
